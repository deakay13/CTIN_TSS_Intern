/**
 * Tests for IntakeEmailContracts.ts
 *
 * Covers:
 * - createIntakeEmailIdempotencyKey normalisation (trim + lowercase)
 * - assertClassificationResult: ExistingTicketReply without ticketId/threadKey throws
 * - assertClassificationResult: valid results do not throw
 * - All five classification values exist in the type
 * - Fallback key shape
 */

import {
  assertClassificationResult,
  createIntakeEmailFallbackKey,
  createIntakeEmailIdempotencyKey,
  INTAKE_EMAIL_REASON_CODES,
  normalizeEmailAddress,
} from "../../../../src/features/intakeRequest/email/contracts/IntakeEmailContracts";
import type {
  IIntakeEmailClassificationResult,
  IntakeEmailClassification,
} from "../../../../src/features/intakeRequest/email/contracts/IntakeEmailContracts";

describe("createIntakeEmailIdempotencyKey", () => {
  it("trims whitespace and lowercases both arguments", () => {
    expect(
      createIntakeEmailIdempotencyKey(
        " FLOW.ERP@CTIN.VN ",
        " <ABC@EXAMPLE.COM> ",
      ),
    ).toBe("email:flow.erp@ctin.vn:<abc@example.com>");
  });

  it("produces the same key for equivalent values with different case", () => {
    const a = createIntakeEmailIdempotencyKey(
      "flow.erp@ctin.vn",
      "<msg-001@example.com>",
    );
    const b = createIntakeEmailIdempotencyKey(
      "FLOW.ERP@CTIN.VN",
      "<MSG-001@EXAMPLE.COM>",
    );
    expect(a).toBe(b);
  });

  it("prefix is always 'email:'", () => {
    const key = createIntakeEmailIdempotencyKey(
      "box@ctin.vn",
      "<xyz@mail.com>",
    );
    expect(key.startsWith("email:")).toBe(true);
  });
});

describe("createIntakeEmailFallbackKey", () => {
  it("starts with 'email-fallback:' to distinguish from primary key", () => {
    const key = createIntakeEmailFallbackKey(
      "flow.erp@ctin.vn",
      "abc123hash",
    );
    expect(key.startsWith("email-fallback:")).toBe(true);
    expect(key).toBe("email-fallback:flow.erp@ctin.vn:abc123hash");
  });
});

describe("normalizeEmailAddress", () => {
  it("lowercases and trims", () => {
    expect(normalizeEmailAddress(" User@Example.COM ")).toBe("user@example.com");
  });
});

describe("assertClassificationResult", () => {
  it("throws INT_EMAIL_THREAD_MATCH_REQUIRED when ExistingTicketReply has no ticketId", () => {
    const result: IIntakeEmailClassificationResult = {
      classification: "ExistingTicketReply",
      status: "Processed",
      reasonCode: INTAKE_EMAIL_REASON_CODES.DURABLE_MESSAGE_REFERENCE,
    };
    expect(() => assertClassificationResult(result)).toThrow(
      "INT_EMAIL_THREAD_MATCH_REQUIRED",
    );
  });

  it("throws INT_EMAIL_THREAD_MATCH_REQUIRED when ExistingTicketReply has no threadKey", () => {
    const result: IIntakeEmailClassificationResult = {
      classification: "ExistingTicketReply",
      status: "Processed",
      reasonCode: INTAKE_EMAIL_REASON_CODES.DURABLE_MESSAGE_REFERENCE,
      ticketId: 42,
    };
    expect(() => assertClassificationResult(result)).toThrow(
      "INT_EMAIL_THREAD_MATCH_REQUIRED",
    );
  });

  it("throws when threadKey is empty string", () => {
    const result: IIntakeEmailClassificationResult = {
      classification: "ExistingTicketReply",
      status: "Processed",
      reasonCode: INTAKE_EMAIL_REASON_CODES.DURABLE_MESSAGE_REFERENCE,
      ticketId: 42,
      threadKey: "   ",
    };
    expect(() => assertClassificationResult(result)).toThrow(
      "INT_EMAIL_THREAD_MATCH_REQUIRED",
    );
  });

  it("does not throw when ExistingTicketReply has both ticketId and threadKey", () => {
    const result: IIntakeEmailClassificationResult = {
      classification: "ExistingTicketReply",
      status: "Processed",
      reasonCode: INTAKE_EMAIL_REASON_CODES.DURABLE_MESSAGE_REFERENCE,
      ticketId: 42,
      threadKey: "thread-key-abc",
    };
    expect(() => assertClassificationResult(result)).not.toThrow();
  });

  it("does not throw for NewCase, NeedsReview, Duplicate, LoopSuppressed", () => {
    const others: Array<IntakeEmailClassification> = [
      "NewCase",
      "NeedsReview",
      "Duplicate",
      "LoopSuppressed",
    ];
    for (const classification of others) {
      const result: IIntakeEmailClassificationResult = {
        classification,
        status: "Processed",
        reasonCode: INTAKE_EMAIL_REASON_CODES.NEW_CASE,
      };
      expect(() => assertClassificationResult(result)).not.toThrow();
    }
  });
});

describe("INTAKE_EMAIL_REASON_CODES", () => {
  it("exports stable string codes without spaces", () => {
    for (const code of Object.values(INTAKE_EMAIL_REASON_CODES)) {
      expect(code).toMatch(/^INT_EMAIL_[A-Z_]+$/);
    }
  });
});
