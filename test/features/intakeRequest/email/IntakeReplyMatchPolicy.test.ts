/**
 * Tests for IntakeReplyMatchPolicy.ts
 *
 * Covers:
 * - Match via InReplyTo
 * - Match via References fallback (when InReplyTo has no match)
 * - InReplyTo takes precedence over References when both could match
 * - No candidates → no match
 * - No InReplyTo/References overlap → no match
 * - Ambiguous match across more than one distinct Intake → no match (fail closed)
 */

import {
  matchIntakeReply,
  type IIntakeReplyMatchCandidate,
  type IIntakeReplyMatchInput,
} from "../../../../src/features/intakeRequest/email/policies/IntakeReplyMatchPolicy";
import type { IIntakeEmailEnvelope } from "../../../../src/features/intakeRequest/email/contracts/IntakeEmailContracts";

const baseEnvelope = (overrides: Partial<IIntakeEmailEnvelope> = {}): IIntakeEmailEnvelope => ({
  mailboxAddress: "c_htkt@ctin.vn",
  internetMessageId: "<reply-001@example.com>",
  references: [],
  from: { address: "customer@example.com", displayName: "Khách hàng" },
  to: [{ address: "c_htkt@ctin.vn" }],
  cc: [],
  replyTo: [],
  subject: "RE: Yêu cầu hỗ trợ mạng",
  receivedAt: "2026-09-16T04:00:00Z",
  sourceFolder: "Inbox",
  attachments: [],
  contentHash: "hash-reply-001",
  correlationId: "corr-reply-001",
  idempotencyKey: "email:c_htkt@ctin.vn:<reply-001@example.com>",
  ...overrides,
});

const candidate = (intakeId: number, internetMessageId: string): IIntakeReplyMatchCandidate => ({
  intakeId,
  internetMessageId,
});

const input = (overrides: Partial<IIntakeReplyMatchInput> = {}): IIntakeReplyMatchInput => ({
  envelope: baseEnvelope(),
  candidateMessages: [],
  ...overrides,
});

describe("matchIntakeReply", () => {
  it("returns undefined when there are no candidates", () => {
    expect(matchIntakeReply(input({ candidateMessages: [] }))).toBeUndefined();
  });

  it("matches via InReplyTo", () => {
    const result = matchIntakeReply(input({
      envelope: baseEnvelope({ inReplyTo: "<parent-001@example.com>" }),
      candidateMessages: [candidate(101, "<parent-001@example.com>")],
    }));
    expect(result).toEqual({
      intakeId: 101,
      matchedBy: "InReplyTo",
      matchedMessageInternetId: "<parent-001@example.com>",
    });
  });

  it("falls back to References when InReplyTo has no match", () => {
    const result = matchIntakeReply(input({
      envelope: baseEnvelope({
        inReplyTo: "<unrelated@example.com>",
        references: ["<older-001@example.com>", "<parent-002@example.com>"],
      }),
      candidateMessages: [candidate(202, "<parent-002@example.com>")],
    }));
    expect(result).toEqual({
      intakeId: 202,
      matchedBy: "References",
      matchedMessageInternetId: "<parent-002@example.com>",
    });
  });

  it("prefers InReplyTo over References when both could match", () => {
    const result = matchIntakeReply(input({
      envelope: baseEnvelope({
        inReplyTo: "<parent-inreplyto@example.com>",
        references: ["<parent-references@example.com>"],
      }),
      candidateMessages: [
        candidate(301, "<parent-inreplyto@example.com>"),
        candidate(302, "<parent-references@example.com>"),
      ],
    }));
    expect(result?.intakeId).toBe(301);
    expect(result?.matchedBy).toBe("InReplyTo");
  });

  it("returns undefined when neither InReplyTo nor References overlap any candidate", () => {
    const result = matchIntakeReply(input({
      envelope: baseEnvelope({
        inReplyTo: "<no-match@example.com>",
        references: ["<also-no-match@example.com>"],
      }),
      candidateMessages: [candidate(401, "<parent-999@example.com>")],
    }));
    expect(result).toBeUndefined();
  });

  it("fails closed (no match) when candidates for the same identity span more than one Intake", () => {
    const result = matchIntakeReply(input({
      envelope: baseEnvelope({ inReplyTo: "<ambiguous@example.com>" }),
      candidateMessages: [
        candidate(501, "<ambiguous@example.com>"),
        candidate(502, "<ambiguous@example.com>"),
      ],
    }));
    expect(result).toBeUndefined();
  });

  it("does not use subject text as matching evidence", () => {
    const result = matchIntakeReply(input({
      envelope: baseEnvelope({ subject: "RE: unrelated to any candidate", inReplyTo: undefined, references: [] }),
      candidateMessages: [candidate(601, "<some-other-message@example.com>")],
    }));
    expect(result).toBeUndefined();
  });
});
