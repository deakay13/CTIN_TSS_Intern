/**
 * INT-EMAIL-02 – Stable domain contracts for inbound email classification.
 *
 * Rules:
 * - `idempotencyKey` is the primary deduplication key; `contentHash` is secondary.
 * - `ExistingTicketReply` requires `ticketId` + `threadKey`; the guard
 *   `assertClassificationResult` enforces this invariant at the boundary.
 * - Classification is a pure deterministic decision; no I/O here.
 * - Never store email body, attachment bytes, or auth tokens in the
 *   classification result. Recipient metadata stays in the envelope because a
 *   later, separately-authorized reply feature needs it.
 */

// ---------------------------------------------------------------------------
// Address snapshot (display name kept for presentation only, never for logic)
// ---------------------------------------------------------------------------
export interface IEmailAddressSnapshot {
  readonly address: string;
  readonly displayName?: string;
}

// ---------------------------------------------------------------------------
// Attachment metadata – no binary content
// ---------------------------------------------------------------------------
export interface IIntakeEmailAttachmentMetadata {
  readonly sourceAttachmentId: string;
  readonly fileName: string;
  readonly contentType?: string;
  readonly size: number;
  readonly isInline: boolean;
}

// ---------------------------------------------------------------------------
// Inbound email envelope – the normalised view of one inbound message
// ---------------------------------------------------------------------------
export interface IIntakeEmailEnvelope {
  readonly mailboxAddress: string;               // e.g. "flow.erp@ctin.vn"
  readonly internetMessageId: string;            // RFC-5322 Message-ID (primary identity)
  readonly graphImmutableId?: string;            // Provider locator (not a business key)
  readonly currentProviderMessageId?: string;    // Updated after mailbox move
  readonly conversationId?: string;              // Signal only – never sufficient for ExistingTicketReply alone
  readonly conversationIndex?: string;           // Provider metadata
  readonly inReplyTo?: string;                   // Internet Message-ID of parent
  readonly references: readonly string[];        // Normalised RFC-5322 References chain
  readonly from: IEmailAddressSnapshot;
  readonly to: readonly IEmailAddressSnapshot[];
  readonly cc: readonly IEmailAddressSnapshot[];
  readonly replyTo: readonly IEmailAddressSnapshot[];
  readonly subject: string;
  readonly receivedAt: string;                   // ISO 8601 UTC
  readonly sourceFolder: string;
  readonly messageWebUrl?: string;
  readonly attachments: readonly IIntakeEmailAttachmentMetadata[];
  readonly contentHash: string;
  readonly correlationId: string;
  readonly idempotencyKey: string;               // `email:<mailbox>:<internetMessageId>`
}

// ---------------------------------------------------------------------------
// Classification outcome union
// ---------------------------------------------------------------------------
export type IntakeEmailClassification =
  | "NewCase"
  | "ExistingTicketReply"
  | "NeedsReview"
  | "Duplicate"
  | "LoopSuppressed";

export type IntakeEmailClassificationStatus =
  | "Pending"
  | "Processed"
  | "Failed";

export type IntakeMailboxMoveStatus =
  | "NotRequired"
  | "Pending"
  | "Succeeded"
  | "Failed";

export type IntakeEmailReviewDisposition =
  | "CreateNewTicket"
  | "LinkExistingTicket"
  | "Duplicate"
  | "RejectSpam";

// ---------------------------------------------------------------------------
// Stable reason codes (safe for external Flow and Intake queue display)
// These identify the classification trigger without exposing message content.
// ---------------------------------------------------------------------------
export const INTAKE_EMAIL_REASON_CODES = {
  /** Row 1: policy execution error or missing required identity */
  IDENTITY_MISSING: "INT_EMAIL_IDENTITY_MISSING",
  POLICY_FAILED: "INT_EMAIL_CLASSIFICATION_FAILED",

  /** Row 2: known system loop */
  LOOP_DETECTED: "INT_EMAIL_LOOP_DETECTED",

  /** Row 3: idempotency key already present */
  DUPLICATE: "INT_EMAIL_DUPLICATE",

  /** Row 4: durable message reference matched */
  DURABLE_MESSAGE_REFERENCE: "INT_EMAIL_DURABLE_MESSAGE_REFERENCE",

  /** Row 4: validated ticket token in headers */
  VALIDATED_TICKET_TOKEN: "INT_EMAIL_VALIDATED_TICKET_TOKEN",

  /** Row 5: resolver not yet deployed */
  THREAD_RESOLVER_UNAVAILABLE: "INT_EMAIL_THREAD_UNAVAILABLE",

  /** Row 5: reply-like signals present but no durable match */
  REPLY_SIGNAL_NO_DURABLE_MATCH: "INT_EMAIL_REPLY_SIGNAL_NO_MATCH",

  /** Row 5: header conflict prevents safe linking */
  CONFLICTING_REPLY_HEADERS: "INT_EMAIL_CONFLICTING_HEADERS",

  /** Row 5: recovered by reconciliation with incomplete metadata */
  RECONCILIATION_RECOVERED: "INT_EMAIL_RECONCILIATION_RECOVERED",

  /** Row 6: no reply signal, creating a new case */
  NEW_CASE: "INT_EMAIL_NEW_CASE",
} as const;

export type IntakeEmailReasonCode =
  typeof INTAKE_EMAIL_REASON_CODES[keyof typeof INTAKE_EMAIL_REASON_CODES];

// ---------------------------------------------------------------------------
// Classification result – produced by the policy, persisted by the Flow/repo
// ---------------------------------------------------------------------------
export interface IIntakeEmailClassificationResult {
  readonly classification: IntakeEmailClassification;
  readonly status: IntakeEmailClassificationStatus;
  readonly reasonCode: IntakeEmailReasonCode | string;
  /**
   * Human-readable reason for NeedsReview queue (safe – no body/token/header
   * values that could leak PII or routing details).
   */
  readonly safeReason?: string;
  /** Set only when classification === "ExistingTicketReply" */
  readonly ticketId?: number;
  /** Set only when classification === "ExistingTicketReply" */
  readonly threadKey?: string;
}

/**
 * Invariant guard: an ExistingTicketReply result MUST carry both ticketId and
 * threadKey, otherwise the result is corrupted and must not be persisted.
 *
 * @throws {Error} with message containing "INT_EMAIL_THREAD_MATCH_REQUIRED"
 */
export function assertClassificationResult(
  result: IIntakeEmailClassificationResult,
): void {
  if (result.classification === "ExistingTicketReply") {
    if (
      result.ticketId === undefined ||
      result.ticketId === null ||
      result.threadKey === undefined ||
      !result.threadKey.trim()
    ) {
      throw new Error(
        "INT_EMAIL_THREAD_MATCH_REQUIRED: ExistingTicketReply must include both ticketId and threadKey",
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Existing thread resolver port
// TKT Communication provides the implementation; until it does,
// UnavailableIntakeThreadResolver returns undefined and the policy routes NeedsReview.
// ---------------------------------------------------------------------------
export interface IExistingTicketReplyMatch {
  readonly ticketId: number;
  readonly threadKey: string;
  readonly matchedBy: "DurableMessageReference" | "ValidatedTicketToken";
}

export interface IIntakeExistingThreadResolver {
  resolve(
    envelope: IIntakeEmailEnvelope,
  ): Promise<IExistingTicketReplyMatch | undefined>;
}

// ---------------------------------------------------------------------------
// Intake-level reply match port
//
// Distinct from IIntakeExistingThreadResolver above: that port only matches
// replies against an already-converted Ticket. This port matches a reply
// against an Intake that has NOT been converted yet, so the reply can be
// appended to TSS_IntakeMessages under the existing Intake instead of
// spawning a new TSS_IntakeRequests row. Runs BEFORE classifyEmail; when it
// finds a match, classifyEmail is not invoked at all for that email.
// ---------------------------------------------------------------------------
export interface IIntakeReplyMatch {
  readonly intakeId: number;
  readonly matchedBy: "InReplyTo" | "References";
  /** InternetMessageId of the stored TSS_IntakeMessages row this email replied to. */
  readonly matchedMessageInternetId: string;
}

export interface IIntakeReplyResolver {
  resolve(envelope: IIntakeEmailEnvelope): Promise<IIntakeReplyMatch | undefined>;
}

// ---------------------------------------------------------------------------
// Idempotency key helpers
// ---------------------------------------------------------------------------

/**
 * Build the canonical idempotency key for an email message.
 * Both arguments are trimmed and lowercased before joining so that
 * equivalent values from different providers produce the same key.
 *
 * Format: `email:<mailbox>:<internetMessageId>`
 *
 * @example
 *   createIntakeEmailIdempotencyKey(" FLOW.ERP@CTIN.VN ", " <ABC@EXAMPLE.COM> ")
 *   // => "email:flow.erp@ctin.vn:<abc@example.com>"
 */
export function createIntakeEmailIdempotencyKey(
  mailboxAddress: string,
  internetMessageId: string,
): string {
  const mailbox = mailboxAddress.trim().toLowerCase();
  const msgId = internetMessageId.trim().toLowerCase();
  return `email:${mailbox}:${msgId}`;
}

/**
 * Fallback key when InternetMessageId is unavailable.
 * Results in an obligatory NeedsReview route.
 */
export function createIntakeEmailFallbackKey(
  mailboxAddress: string,
  contentHash: string,
): string {
  const mailbox = mailboxAddress.trim().toLowerCase();
  return `email-fallback:${mailbox}:${contentHash}`;
}

/**
 * Normalise an RFC-5322 address string (trim + lowercase).
 * Display name is kept for presentation but never used in logic.
 */
export function normalizeEmailAddress(raw: string): string {
  return raw.trim().toLowerCase();
}
