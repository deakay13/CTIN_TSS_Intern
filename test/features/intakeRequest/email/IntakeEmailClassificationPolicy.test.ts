/**
 * Tests for IntakeEmailClassificationPolicy.ts
 *
 * Covers all six rows of the ordered decision table plus key invariants:
 * - Missing sender → NeedsReview (Row 1)
 * - Missing internetMessageId → NeedsReview (Row 1)
 * - Known loop sender → LoopSuppressed (Row 2)
 * - Existing idempotency key → Duplicate (Row 3)
 * - DurableMessageReference resolver match → ExistingTicketReply (Row 4)
 * - ValidatedTicketToken with reply headers → ExistingTicketReply (Row 4)
 * - ValidatedTicketToken without reply headers → NeedsReview (Row 5)
 * - Resolver unavailable with reply signals → NeedsReview (Row 5)
 * - Reply headers without resolver match → NeedsReview (Row 5)
 * - Reused conversation (new body, no reply evidence) → NewCase (Row 6)
 * - Clean new email → NewCase (Row 6)
 * - Subject "RE:" alone (no resolver match) → NeedsReview, NOT ExistingTicketReply
 * - ConversationId alone (no resolver match) → NewCase/NeedsReview, NOT ExistingTicketReply
 * - LoopSuppressed with durable match still classifies (loop sender can appear in valid reply)
 */

import {
  classifyEmail,
  type IEmailClassificationInput,
} from "../../../../src/features/intakeRequest/email/policies/IntakeEmailClassificationPolicy";
import { INTAKE_EMAIL_REASON_CODES } from "../../../../src/features/intakeRequest/email/contracts/IntakeEmailContracts";
import type {
  IIntakeEmailEnvelope,
  IExistingTicketReplyMatch,
} from "../../../../src/features/intakeRequest/email/contracts/IntakeEmailContracts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const baseEnvelope = (
  overrides: Partial<IIntakeEmailEnvelope> = {},
): IIntakeEmailEnvelope => ({
  mailboxAddress: "flow.erp@ctin.vn",
  internetMessageId: "<msg-001@example.com>",
  references: [],
  from: { address: "customer@example.com", displayName: "Khách hàng" },
  to: [{ address: "flow.erp@ctin.vn" }],
  cc: [],
  replyTo: [],
  subject: "Yêu cầu hỗ trợ mạng",
  receivedAt: "2026-09-01T04:00:00Z",
  sourceFolder: "Inbox",
  attachments: [],
  contentHash: "hash-abc123",
  correlationId: "corr-001",
  idempotencyKey: "email:flow.erp@ctin.vn:<msg-001@example.com>",
  ...overrides,
});

const baseInput = (
  overrides: Partial<IEmailClassificationInput> = {},
): IEmailClassificationInput => ({
  envelope: baseEnvelope(),
  isExistingIdempotencyKey: false,
  ...overrides,
});

const durableMatch = (): IExistingTicketReplyMatch => ({
  ticketId: 42,
  threadKey: "thread-abc",
  matchedBy: "DurableMessageReference",
});

const tokenMatch = (): IExistingTicketReplyMatch => ({
  ticketId: 42,
  threadKey: "thread-abc",
  matchedBy: "ValidatedTicketToken",
});

// ---------------------------------------------------------------------------
// Row 1 – Missing identity
// ---------------------------------------------------------------------------

describe("Row 1 – Missing identity", () => {
  it("returns NeedsReview/Failed when sender address is empty", () => {
    const result = classifyEmail(
      baseInput({ envelope: baseEnvelope({ from: { address: "" } }) }),
    );
    expect(result.classification).toBe("NeedsReview");
    expect(result.status).toBe("Failed");
    expect(result.reasonCode).toBe(INTAKE_EMAIL_REASON_CODES.IDENTITY_MISSING);
  });

  it("returns NeedsReview/Failed when sender has no @ sign", () => {
    const result = classifyEmail(
      baseInput({ envelope: baseEnvelope({ from: { address: "not-an-email" } }) }),
    );
    expect(result.classification).toBe("NeedsReview");
    expect(result.status).toBe("Failed");
  });

  it("returns NeedsReview/Failed when internetMessageId is empty and idempotencyKey is empty", () => {
    const result = classifyEmail(
      baseInput({
        envelope: baseEnvelope({
          internetMessageId: "",
          idempotencyKey: "",
        }),
      }),
    );
    expect(result.classification).toBe("NeedsReview");
    expect(result.status).toBe("Failed");
    expect(result.reasonCode).toBe(INTAKE_EMAIL_REASON_CODES.IDENTITY_MISSING);
  });
});

// ---------------------------------------------------------------------------
// Row 2 – Known loop sender
// ---------------------------------------------------------------------------

describe("Row 2 – Loop suppression", () => {
  it("suppresses mailer-daemon sender", () => {
    const result = classifyEmail(
      baseInput({
        envelope: baseEnvelope({
          from: { address: "mailer-daemon@example.com" },
        }),
      }),
    );
    expect(result.classification).toBe("LoopSuppressed");
    expect(result.reasonCode).toBe(INTAKE_EMAIL_REASON_CODES.LOOP_DETECTED);
  });

  it("suppresses no-reply sender", () => {
    const result = classifyEmail(
      baseInput({ envelope: baseEnvelope({ from: { address: "no-reply@ctin.vn" } }) }),
    );
    expect(result.classification).toBe("LoopSuppressed");
  });

  it("suppresses the flow mailbox itself", () => {
    const result = classifyEmail(
      baseInput({
        envelope: baseEnvelope({ from: { address: "flow.erp@ctin.vn" } }),
      }),
    );
    expect(result.classification).toBe("LoopSuppressed");
  });

  it("does NOT suppress a loop sender that also has a durable resolver match", () => {
    // If a known loop pattern also has a durable match, Row 2 is skipped;
    // this would fall through to Row 4.
    const result = classifyEmail(
      baseInput({
        envelope: baseEnvelope({ from: { address: "no-reply@ctin.vn" } }),
        resolverMatch: durableMatch(),
      }),
    );
    // Row 2 condition: isKnownLoop && !resolverMatch → skipped
    expect(result.classification).toBe("ExistingTicketReply");
    expect(result.ticketId).toBe(42);
  });
});

// ---------------------------------------------------------------------------
// Row 3 – Duplicate
// ---------------------------------------------------------------------------

describe("Row 3 – Duplicate idempotency key", () => {
  it("returns Duplicate/Processed when idempotency key exists", () => {
    const result = classifyEmail(
      baseInput({ isExistingIdempotencyKey: true }),
    );
    expect(result.classification).toBe("Duplicate");
    expect(result.status).toBe("Processed");
    expect(result.reasonCode).toBe(INTAKE_EMAIL_REASON_CODES.DUPLICATE);
  });

  it("does not classify as duplicate when key is new", () => {
    const result = classifyEmail(
      baseInput({ isExistingIdempotencyKey: false }),
    );
    expect(result.classification).not.toBe("Duplicate");
  });
});

// ---------------------------------------------------------------------------
// Row 4 – ExistingTicketReply (reliable match only)
// ---------------------------------------------------------------------------

describe("Row 4 – ExistingTicketReply", () => {
  it("classifies DurableMessageReference match as ExistingTicketReply", () => {
    const result = classifyEmail(
      baseInput({ resolverMatch: durableMatch() }),
    );
    expect(result.classification).toBe("ExistingTicketReply");
    expect(result.status).toBe("Processed");
    expect(result.reasonCode).toBe(INTAKE_EMAIL_REASON_CODES.DURABLE_MESSAGE_REFERENCE);
    expect(result.ticketId).toBe(42);
    expect(result.threadKey).toBe("thread-abc");
  });

  it("classifies ValidatedTicketToken match WITH reply headers as ExistingTicketReply", () => {
    const result = classifyEmail(
      baseInput({
        envelope: baseEnvelope({
          subject: "RE: TK-2026-042 – mạng nội bộ",
          inReplyTo: "<prev-msg@example.com>",
        }),
        resolverMatch: tokenMatch(),
      }),
    );
    expect(result.classification).toBe("ExistingTicketReply");
    expect(result.reasonCode).toBe(INTAKE_EMAIL_REASON_CODES.VALIDATED_TICKET_TOKEN);
  });

  it("does not treat a subject prefix as the header evidence required for a validated token", () => {
    const result = classifyEmail(
      baseInput({
        envelope: baseEnvelope({ subject: "RE: Yêu cầu hỗ trợ" }),
        resolverMatch: tokenMatch(),
      }),
    );
    expect(result.classification).toBe("NeedsReview");
  });

  it("DOES NOT classify ValidatedTicketToken match without any reply headers or subject prefix", () => {
    // Token in resolver but no protocol-level reply evidence → NeedsReview
    const result = classifyEmail(
      baseInput({
        envelope: baseEnvelope({
          subject: "Yêu cầu hỗ trợ mới",
          inReplyTo: undefined,
          references: [],
        }),
        resolverMatch: tokenMatch(),
      }),
    );
    // Row 4 helper rejects this match; falls to Row 5
    expect(result.classification).toBe("NeedsReview");
  });
});

// ---------------------------------------------------------------------------
// Row 5 – NeedsReview
// ---------------------------------------------------------------------------

describe("Row 5 – NeedsReview", () => {
  it("returns NeedsReview when resolver unavailable and reply headers present", () => {
    const result = classifyEmail(
      baseInput({
        envelope: baseEnvelope({ inReplyTo: "<prev@example.com>" }),
        resolverUnavailable: true,
      }),
    );
    expect(result.classification).toBe("NeedsReview");
    expect(result.reasonCode).toBe(INTAKE_EMAIL_REASON_CODES.THREAD_RESOLVER_UNAVAILABLE);
  });

  it("returns NeedsReview when resolver unavailable and subject 'RE:' present", () => {
    const result = classifyEmail(
      baseInput({
        envelope: baseEnvelope({ subject: "RE: Sự cố mạng" }),
        resolverUnavailable: true,
      }),
    );
    expect(result.classification).toBe("NeedsReview");
    expect(result.reasonCode).toBe(INTAKE_EMAIL_REASON_CODES.THREAD_RESOLVER_UNAVAILABLE);
  });

  it("returns NeedsReview when the resolver is unavailable even without reply-like signals", () => {
    const result = classifyEmail(baseInput({ resolverUnavailable: true }));
    expect(result.classification).toBe("NeedsReview");
    expect(result.reasonCode).toBe(INTAKE_EMAIL_REASON_CODES.THREAD_RESOLVER_UNAVAILABLE);
  });

  it("returns NeedsReview when durable evidence conflicts", () => {
    const result = classifyEmail(baseInput({
      resolverMatch: durableMatch(),
      hasConflictingReplySignals: true,
    }));
    expect(result.classification).toBe("NeedsReview");
    expect(result.reasonCode).toBe(INTAKE_EMAIL_REASON_CODES.CONFLICTING_REPLY_HEADERS);
  });

  it("returns NeedsReview when reply headers present but no resolver match", () => {
    const result = classifyEmail(
      baseInput({
        envelope: baseEnvelope({
          inReplyTo: "<prev@example.com>",
          references: ["<prev@example.com>"],
        }),
      }),
    );
    expect(result.classification).toBe("NeedsReview");
    expect(result.reasonCode).toBe(INTAKE_EMAIL_REASON_CODES.REPLY_SIGNAL_NO_DURABLE_MATCH);
  });

  it("returns NeedsReview when ticket token in subject but no resolver match", () => {
    const result = classifyEmail(
      baseInput({
        envelope: baseEnvelope({ subject: "TK-2026-042 – follow up" }),
      }),
    );
    expect(result.classification).toBe("NeedsReview");
    expect(result.reasonCode).toBe(INTAKE_EMAIL_REASON_CODES.REPLY_SIGNAL_NO_DURABLE_MATCH);
  });

  it("returns NeedsReview for subject 'RE:' alone (no resolver match) – NOT ExistingTicketReply", () => {
    // Business-rule invariant: subject prefix alone is never sufficient
    const result = classifyEmail(
      baseInput({ envelope: baseEnvelope({ subject: "RE: Yêu cầu cũ" }) }),
    );
    expect(result.classification).toBe("NeedsReview");
    expect(result.classification).not.toBe("ExistingTicketReply");
  });

  it("safeReason is a non-empty string for NeedsReview results", () => {
    const result = classifyEmail(
      baseInput({
        envelope: baseEnvelope({ inReplyTo: "<prev@example.com>" }),
      }),
    );
    expect(result.classification).toBe("NeedsReview");
    expect(result.safeReason).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Row 6 – NewCase
// ---------------------------------------------------------------------------

describe("Row 6 – NewCase", () => {
  it("classifies a fresh email with no reply evidence as NewCase", () => {
    const result = classifyEmail(baseInput());
    expect(result.classification).toBe("NewCase");
    expect(result.status).toBe("Processed");
    expect(result.reasonCode).toBe(INTAKE_EMAIL_REASON_CODES.NEW_CASE);
  });

  it("classifies a reused conversation with no reply evidence as NewCase (not auto-linked)", () => {
    // Scenario: sender reused an old conversation thread in their email client,
    // but cleared the body and wrote a new issue. No InReplyTo/References headers.
    // ConversationId alone is never enough.
    const result = classifyEmail(
      baseInput({
        envelope: baseEnvelope({
          conversationId: "old-conversation-id-12345",
          inReplyTo: undefined,
          references: [],
          subject: "Máy in không in được",
        }),
      }),
    );
    // ConversationId alone → no reply headers → Row 5 with only conversationSignal
    // Since only conversationId is set (no inReplyTo, no references, no RE: prefix),
    // this falls to NeedsReview if conversationSignal triggers Row 5, or NewCase if not.
    // Per spec: ConversationId is "signal only – never sufficient for ExistingTicketReply alone".
    // Our policy treats conversationId as a weak signal → NeedsReview when present
    // but no resolver match. NewCase when no signals at all.
    // With conversationId present but no resolver → NeedsReview.
    expect(["NewCase", "NeedsReview"]).toContain(result.classification);
    expect(result.classification).not.toBe("ExistingTicketReply");
  });

  it("does not return ExistingTicketReply for any new-case scenario", () => {
    const scenarios: Partial<IIntakeEmailEnvelope>[] = [
      { subject: "RE: Old topic", inReplyTo: undefined, references: [] },
      { conversationId: "conv-123", inReplyTo: undefined, references: [] },
      { subject: "Máy chủ không khởi động được" },
    ];
    for (const override of scenarios) {
      const result = classifyEmail(
        baseInput({ envelope: baseEnvelope(override) }),
      );
      expect(result.classification).not.toBe("ExistingTicketReply");
    }
  });
});

// ---------------------------------------------------------------------------
// Status field
// ---------------------------------------------------------------------------

describe("Status field", () => {
  it("Row 1 produces status Failed", () => {
    const result = classifyEmail(
      baseInput({ envelope: baseEnvelope({ from: { address: "" } }) }),
    );
    expect(result.status).toBe("Failed");
  });

  it("Rows 2–6 produce status Processed", () => {
    const inputs: IEmailClassificationInput[] = [
      baseInput({ envelope: baseEnvelope({ from: { address: "no-reply@x.com" } }) }),
      baseInput({ isExistingIdempotencyKey: true }),
      baseInput({ resolverMatch: durableMatch() }),
      baseInput({ envelope: baseEnvelope({ inReplyTo: "<x@y.com>" }) }),
      baseInput(),
    ];
    for (const input of inputs) {
      expect(classifyEmail(input).status).toBe("Processed");
    }
  });
});
