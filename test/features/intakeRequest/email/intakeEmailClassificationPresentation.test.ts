import { getIntakeEmailClassificationReasonLabel } from "../../../../src/features/intakeRequest/email/presentation/intakeEmailClassificationPresentation";

describe("getIntakeEmailClassificationReasonLabel", () => {
  it("turns the persisted safe reason code into an employee-readable Vietnamese label", () => {
    expect(getIntakeEmailClassificationReasonLabel("INT_EMAIL_REPLY_SIGNAL_NO_MATCH"))
      .toBe("Có tín hiệu phản hồi nhưng chưa tìm thấy liên kết Ticket đáng tin cậy.");
  });

  it("does not expose an unknown raw reason code to the Intake UI", () => {
    expect(getIntakeEmailClassificationReasonLabel("UNTRUSTED_REASON"))
      .toBe("Yêu cầu cần được nhân viên xem xét thủ công.");
  });
});
