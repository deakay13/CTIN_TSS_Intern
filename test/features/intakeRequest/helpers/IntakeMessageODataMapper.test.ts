import { IntakeMessageODataMapper } from "../../../../src/features/intakeRequest/helpers/IntakeMessageODataMapper";

describe("IntakeMessageODataMapper", () => {
  it("maps a raw SharePoint TSS_IntakeMessages row with expanded IntakeId lookup", () => {
    const rawSpItem = {
      Id: 501,
      IntakeId: { Id: 152 },
      InternetMessageId: "<msg-001@example.com>",
      IdempotencyKey: "email:c_htkt@ctin.vn:<msg-001@example.com>",
      InReplyTo: "<parent-000@example.com>",
      ReferencesJson: JSON.stringify(["<parent-000@example.com>", "<older-999@example.com>"]),
      SequenceNo: 2,
      IsPrimary: false,
      Subject: "RE: Yêu cầu hỗ trợ",
      SenderEmail: "customer@example.com",
      SenderName: "Khách hàng",
      CcRecipientsJson: JSON.stringify(["cc1@example.com", "cc2@example.com"]),
      BodyOriginal: "<p>Nội dung phản hồi</p>",
      MailboxAddress: "c_htkt@ctin.vn",
      GraphImmutableId: "graph-abc",
      CurrentProviderMessageId: "provider-abc",
      ReceivedAt: "2026-09-16T04:00:00Z",
      CorrelationId: "corr-501",
    };

    const [result] = IntakeMessageODataMapper.mapODataToIntakeMessages([rawSpItem]);

    expect(result.id).toBe(501);
    expect(result.intakeId).toBe(152);
    expect(result.internetMessageId).toBe("<msg-001@example.com>");
    expect(result.idempotencyKey).toBe("email:c_htkt@ctin.vn:<msg-001@example.com>");
    expect(result.inReplyTo).toBe("<parent-000@example.com>");
    expect(result.references).toEqual(["<parent-000@example.com>", "<older-999@example.com>"]);
    expect(result.sequenceNo).toBe(2);
    expect(result.isPrimary).toBe(false);
    expect(result.subject).toBe("RE: Yêu cầu hỗ trợ");
    expect(result.senderEmail).toBe("customer@example.com");
    expect(result.senderName).toBe("Khách hàng");
    expect(result.emailCcRecipients).toEqual(["cc1@example.com", "cc2@example.com"]);
    expect(result.bodyOriginal).toBe("<p>Nội dung phản hồi</p>");
    expect(result.mailboxAddress).toBe("c_htkt@ctin.vn");
    expect(result.receivedAt).toBe("2026-09-16T04:00:00Z");
    expect(result.correlationId).toBe("corr-501");
  });

  it("defaults SequenceNo to 1 and IsPrimary to false when absent", () => {
    const [result] = IntakeMessageODataMapper.mapODataToIntakeMessages([{
      Id: 502,
      IntakeId: { Id: 153 },
      Subject: "Yêu cầu mới",
      SenderEmail: "a@example.com",
      BodyOriginal: "Nội dung",
      ReceivedAt: "2026-09-16T05:00:00Z",
    }]);
    expect(result.sequenceNo).toBe(1);
    expect(result.isPrimary).toBe(false);
  });

  it("tolerates malformed ReferencesJson/CcRecipientsJson without throwing", () => {
    const [result] = IntakeMessageODataMapper.mapODataToIntakeMessages([{
      Id: 503,
      IntakeId: { Id: 154 },
      Subject: "Yêu cầu",
      SenderEmail: "a@example.com",
      BodyOriginal: "Nội dung",
      ReceivedAt: "2026-09-16T06:00:00Z",
      ReferencesJson: "{not valid json",
      CcRecipientsJson: "{not valid json",
    }]);
    expect(result.references).toBeUndefined();
    expect(result.emailCcRecipients).toBeUndefined();
  });
});
