/**
 * INT-EMAIL-02 – Pure deterministic email classification policy.
 *
 * Implements the six-row ordered decision table from Spec §8.
 * This module has no I/O, no React state and no SharePoint dependency;
 * it is independently unit-testable.
 *
 * Invariants enforced here (NOT allowed to be relaxed by callers):
 * - Never classify as ExistingTicketReply from subject text, "RE:" prefix,
 *   ConversationId, sender history, or a ticket-looking token alone.
 * - ExistingTicketReply requires a verified durable outbound-message/thread
 *   mapping (resolver match) OR a validated ticket token correlated with
 *   InReplyTo/References AND no conflicting signals.
 * - An email that reuses an old conversation but clears its body → NewCase
 *   when no reliable reply evidence exists.
 * - Resolver unavailable → NeedsReview (never downgrade to NewCase).
 */

import type {
  IIntakeEmailEnvelope,
  IIntakeEmailClassificationResult,
  IExistingTicketReplyMatch,
  IntakeEmailClassification,
} from "../contracts/IntakeEmailContracts";
import { INTAKE_EMAIL_REASON_CODES } from "../contracts/IntakeEmailContracts";

// ---------------------------------------------------------------------------
// Known system/loop sender patterns (RFC-2822 auto-reply indicators and
// internal mailbox addresses that must never create a new case).
// This list is additive; tenants may extend via configuration in the Flow.
// ---------------------------------------------------------------------------
const KNOWN_LOOP_PATTERNS: readonly RegExp[] = [
  /^mailer-daemon@/i,
  /^postmaster@/i,
  /^no-reply@/i,
  /^noreply@/i,
  /^do-not-reply@/i,
  /^donotreply@/i,
  /^bounce@/i,
  /^auto-reply@/i,
  /^autoreply@/i,
  /flow\.erp@ctin\.vn$/i,
];

// ---------------------------------------------------------------------------
// Ticket token pattern: a string like "TK-2026-001" or similar codes that
// appear as the ONLY evidence for linking. These alone are NOT sufficient;
// they must be correlated with InReplyTo/References headers.
// ---------------------------------------------------------------------------
const TICKET_TOKEN_PATTERN = /\bTK-\d{4}-\d{3,}\b/i;

// ---------------------------------------------------------------------------
// Reply-like signals (weak evidence only – drive NeedsReview, not ExistingTicketReply)
// ---------------------------------------------------------------------------

/** A subject prefix that suggests a reply (RE:/AW:/REF:) */
function hasReplySubjectPrefix(subject: string): boolean {
  return /^(re|aw|ref|sv|vs|回复|回覆)\s*:/i.test(subject.trimStart());
}

/** InReplyTo or References headers are populated */
function hasReplyHeaders(envelope: IIntakeEmailEnvelope): boolean {
  return (
    Boolean(envelope.inReplyTo?.trim()) ||
    (Array.isArray(envelope.references) && envelope.references.length > 0)
  );
}

/** ConversationId suggests this is in an existing thread (weak signal only) */
function hasConversationIdSignal(envelope: IIntakeEmailEnvelope): boolean {
  return Boolean(envelope.conversationId?.trim());
}

// ---------------------------------------------------------------------------
// Classification policy input
// ---------------------------------------------------------------------------
export interface IEmailClassificationInput {
  readonly envelope: IIntakeEmailEnvelope;
  /**
   * True when the idempotency key already exists in the ledger.
   * Caller must check this before calling classifyEmail.
   */
  readonly isExistingIdempotencyKey: boolean;
  /**
   * Result from the TKT thread resolver, or undefined when resolver is
   * unavailable or returned no match.
   */
  readonly resolverMatch?: IExistingTicketReplyMatch;
  /**
   * True when the TKT thread resolver is currently unavailable (not deployed,
   * timeout, or service error). Distinct from "no match".
   */
  readonly resolverUnavailable?: boolean;
  /**
   * True when the resolver detected contradictory durable evidence. A
   * conflicting match is never safe to route automatically.
   */
  readonly hasConflictingReplySignals?: boolean;
}

// ---------------------------------------------------------------------------
// Row 4 helper: validate that a resolver match is consistent with headers
// ---------------------------------------------------------------------------
function isReliableResolverMatch(
  match: IExistingTicketReplyMatch,
  envelope: IIntakeEmailEnvelope,
): boolean {
  if (!Number.isSafeInteger(match.ticketId) || match.ticketId <= 0 || !match.threadKey.trim()) {
    return false;
  }

  // DurableMessageReference: always reliable – the resolver matched a stored
  // outbound message reference against InReplyTo or References.
  if (match.matchedBy === "DurableMessageReference") {
    return true;
  }

  // ValidatedTicketToken: the match relied on a ticket-looking token in the
  // subject or body. This is only acceptable when InReplyTo/References headers
  // are present (i.e., the email is genuinely a reply at the protocol level)
  // and there are no conflicting signals.
  if (match.matchedBy === "ValidatedTicketToken") {
    const replyHeaders = hasReplyHeaders(envelope);
    // A subject prefix is only a hint. It does not prove that this message
    // belongs to the Ticket, so the protocol-level headers are mandatory.
    return replyHeaders;
  }

  return false;
}

// ---------------------------------------------------------------------------
// Main classification function – implements the ordered decision table
// ---------------------------------------------------------------------------

/**
 * Classify an inbound email using the six-row ordered decision table.
 *
 * Row 1 – Missing identity / policy failure → NeedsReview (Failed)
 * Row 2 – Known system/loop sender + no durable reply → LoopSuppressed
 * Row 3 – Idempotency key already exists → Duplicate
 * Row 4 – Reliable resolver match with no conflicting signals → ExistingTicketReply
 * Row 5 – Reply signals but no durable match, or resolver unavailable → NeedsReview
 * Row 6 – No reliable reply evidence → NewCase
 */
export function classifyEmail(
  input: IEmailClassificationInput,
): IIntakeEmailClassificationResult {
  const {
    envelope,
    isExistingIdempotencyKey,
    resolverMatch,
    resolverUnavailable,
    hasConflictingReplySignals,
  } = input;

  // -------------------------------------------------------------------------
  // Row 1: Missing required identity
  // -------------------------------------------------------------------------
  const hasSender =
    Boolean(envelope.from?.address?.trim()) &&
    envelope.from.address.includes("@");
  const hasIdentity =
    Boolean(envelope.internetMessageId?.trim()) ||
    Boolean(envelope.idempotencyKey?.trim());

  if (!hasSender || !hasIdentity) {
    return {
      classification: "NeedsReview",
      status: "Failed",
      reasonCode: INTAKE_EMAIL_REASON_CODES.IDENTITY_MISSING,
      safeReason: "Thiếu thông tin định danh người gửi hoặc ID thư (internetMessageId).",
    };
  }

  // -------------------------------------------------------------------------
  // Row 2: Known system/loop sender with no durable reply match
  // -------------------------------------------------------------------------
  const senderAddr = envelope.from.address.trim();
  const isKnownLoop = KNOWN_LOOP_PATTERNS.some((pattern) =>
    pattern.test(senderAddr),
  );
  if (isKnownLoop && !resolverMatch) {
    return {
      classification: "LoopSuppressed",
      status: "Processed",
      reasonCode: INTAKE_EMAIL_REASON_CODES.LOOP_DETECTED,
    };
  }

  // -------------------------------------------------------------------------
  // Row 3: Idempotency key already in ledger
  // -------------------------------------------------------------------------
  if (isExistingIdempotencyKey) {
    return {
      classification: "Duplicate",
      status: "Processed",
      reasonCode: INTAKE_EMAIL_REASON_CODES.DUPLICATE,
    };
  }

  // -------------------------------------------------------------------------
  // Row 4: Reliable resolver match with no conflicting signals
  // -------------------------------------------------------------------------
  if (
    resolverMatch &&
    !hasConflictingReplySignals &&
    isReliableResolverMatch(resolverMatch, envelope)
  ) {
    return {
      classification: "ExistingTicketReply",
      status: "Processed",
      reasonCode:
        resolverMatch.matchedBy === "DurableMessageReference"
          ? INTAKE_EMAIL_REASON_CODES.DURABLE_MESSAGE_REFERENCE
          : INTAKE_EMAIL_REASON_CODES.VALIDATED_TICKET_TOKEN,
      ticketId: resolverMatch.ticketId,
      threadKey: resolverMatch.threadKey,
    };
  }

  // -------------------------------------------------------------------------
  // Row 5: Any unavailable resolver, conflict, or weak reply signal keeps the
  // message in the review queue. This fails closed rather than inventing a
  // Ticket link.
  // -------------------------------------------------------------------------
  const replyHeaders = hasReplyHeaders(envelope);
  const subjectSuggestsReply = hasReplySubjectPrefix(envelope.subject);
  const conversationSignal = hasConversationIdSignal(envelope);

  const hasAnyReplySignal = replyHeaders || subjectSuggestsReply || conversationSignal;
  const hasTicketToken = TICKET_TOKEN_PATTERN.test(envelope.subject);

  if (resolverUnavailable) {
    return {
      classification: "NeedsReview",
      status: "Processed",
      reasonCode: INTAKE_EMAIL_REASON_CODES.THREAD_RESOLVER_UNAVAILABLE,
      safeReason:
        "Không thể xác minh thread hiện hữu: dịch vụ phân giải TKT không khả dụng. Cần xem xét thủ công.",
    };
  }

  if (hasConflictingReplySignals) {
    return {
      classification: "NeedsReview",
      status: "Processed",
      reasonCode: INTAKE_EMAIL_REASON_CODES.CONFLICTING_REPLY_HEADERS,
      safeReason:
        "Có tín hiệu thread mâu thuẫn nên không thể liên kết Ticket tự động. Cần xem xét thủ công.",
    };
  }

  if (resolverMatch || hasAnyReplySignal || hasTicketToken) {
    return {
      classification: "NeedsReview",
      status: "Processed",
      reasonCode: INTAKE_EMAIL_REASON_CODES.REPLY_SIGNAL_NO_DURABLE_MATCH,
      safeReason:
        "Có tín hiệu phản hồi nhưng không có bằng chứng thread bền vững để liên kết Ticket. Cần xem xét thủ công.",
    };
  }

  // -------------------------------------------------------------------------
  // Row 6: No reliable reply evidence → NewCase
  // -------------------------------------------------------------------------
  return {
    classification: "NewCase",
    status: "Processed",
    reasonCode: INTAKE_EMAIL_REASON_CODES.NEW_CASE,
  };
}
