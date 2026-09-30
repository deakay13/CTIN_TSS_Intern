import {
  resolveIntakeEmailReplyRecipients,
} from "@features/intakeRequest/email/policies/IntakeEmailReplyRecipientPolicy";

describe("IntakeEmailReplyRecipientPolicy", () => {
  it("carries forward the original To and CC and always adds the system mailbox", () => {
    expect(resolveIntakeEmailReplyRecipients(
      "customer@example.com",
      ["support@example.com"],
      ["copied@example.com"],
      [],
      ["flow.erp@ctin.vn"],
    )).toEqual({
      to: ["customer@example.com"],
      cc: ["support@example.com", "copied@example.com", "flow.erp@ctin.vn"],
    });
  });

  it("normalizes addresses and removes duplicates from To and CC", () => {
    expect(resolveIntakeEmailReplyRecipients(
      "CUSTOMER@example.com; second@example.com",
      ["customer@example.com", "SUPPORT@example.com"],
      ["support@example.com", "SECOND@example.com"],
      [],
      ["flow.erp@ctin.vn"],
    )).toEqual({
      to: ["customer@example.com", "second@example.com"],
      cc: ["support@example.com", "flow.erp@ctin.vn"],
    });
  });

  it("adds manual CC after the original and required system recipients", () => {
    expect(resolveIntakeEmailReplyRecipients(
      "customer@example.com",
      [],
      ["support@example.com"],
      ["COPIED@example.com", "support@example.com"],
      ["flow.erp@ctin.vn"],
    )).toEqual({
      to: ["customer@example.com"],
      cc: ["support@example.com", "flow.erp@ctin.vn", "copied@example.com"],
    });
  });

  it("splits grouped source values before removing duplicates", () => {
    expect(resolveIntakeEmailReplyRecipients(
      "customer@example.com",
      ["FIRST@example.com; second@example.com"],
      ["second@example.com, third@example.com"],
      [],
      ["flow.erp@ctin.vn"],
    ).cc).toEqual([
      "first@example.com",
      "second@example.com",
      "third@example.com",
      "flow.erp@ctin.vn",
    ]);
  });
});
