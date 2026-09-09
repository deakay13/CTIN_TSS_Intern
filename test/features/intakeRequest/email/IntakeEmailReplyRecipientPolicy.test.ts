import {
  resolveIntakeEmailReplyRecipients,
} from "@features/intakeRequest/email/policies/IntakeEmailReplyRecipientPolicy";

describe("IntakeEmailReplyRecipientPolicy", () => {
  it("carries forward the original CC and always adds the system mailbox", () => {
    expect(resolveIntakeEmailReplyRecipients(
      "customer@example.com",
      ["support@example.com"],
    )).toEqual({
      to: ["customer@example.com"],
      cc: ["support@example.com", "flow.erp@ctin.vn"],
    });
  });

  it("normalizes addresses and removes duplicates from To and CC", () => {
    expect(resolveIntakeEmailReplyRecipients(
      "CUSTOMER@example.com; second@example.com",
      ["customer@example.com", "SUPPORT@example.com", "support@example.com"],
    )).toEqual({
      to: ["customer@example.com", "second@example.com"],
      cc: ["support@example.com", "flow.erp@ctin.vn"],
    });
  });

  it("adds manual CC after the original and required system recipients", () => {
    expect(resolveIntakeEmailReplyRecipients(
      "customer@example.com",
      ["support@example.com"],
      ["COPIED@example.com", "support@example.com"],
    )).toEqual({
      to: ["customer@example.com"],
      cc: ["support@example.com", "flow.erp@ctin.vn", "copied@example.com"],
    });
  });
});
