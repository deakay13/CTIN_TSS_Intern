import { IntakeODataMapper } from "../../../../src/features/intakeRequest/helpers/IntakeODataMapper";

describe("IntakeODataMapper", () => {
  it("maps raw SharePoint item with expanded lookup fields correctly", () => {
    const rawSpItem = {
      Id: 101,
      Title: "Sự cố đường truyền",
      SourceType: "Hotline",
      Status: "New",
      SenderName: "Nguyen Van B",
      SenderEmail: "b@ctin.vn",
      ToRecipientsJson: JSON.stringify(["flow.erp@ctin.vn", "support@ctin.vn"]),
      CcRecipientsJson: JSON.stringify(["copy@ctin.vn"]),
      SenderPhone: "0901234567",
      BodyOriginal: "Dear CTIN,&#160;Hiện đang lỗi&#58; card<br/>Best Regards",
      Severity: { Level: "Critical" },
      Created: "2026-08-12T10:00:00Z",
      SuggestedCustomerId: { Id: 15, Title: "Tập đoàn EVN", CustomerCode: "CUST-EVN", CustomerName: "Tập đoàn EVN" },
      SuggestedCustomerIdId: 15,
      SuggestedProjectId: { Id: 20, Title: "Dự án Hỗ trợ CNTT EVN", ProjectCode: "PROJ-EVN", ProjectName: "Dự án Hỗ trợ CNTT EVN" },
      SuggestedProjectIdId: 20,
      SuggestedDeviceId: { Id: 30, Title: "Cisco Router 8300" },
      SuggestedDeviceIdId: 30,
      SuggestedSerial: { Id: 40, Title: "SN-99887766" },
      SuggestedSerialId: 40,
      IsReply: true,
      ConfirmedTicketId: "TK-2026-101",
      DuplicateOfIntakeId: 99,
      DuplicateOfIntake: { Id: 99, IntakeCode: "INT-2026-099" },
    };

    const result = IntakeODataMapper.mapODataToIntakeRequests([rawSpItem], {})[0];

    expect(result.id).toBe(101);
    expect(result.subject).toBe("Sự cố đường truyền");
    expect(result.source).toBe("Hotline");
    expect(result.status).toBe("Confirmed");
    expect(result.senderName).toBe("Nguyen Van B");
    expect(result.senderEmail).toBe("b@ctin.vn");
    expect(result.emailToRecipients).toEqual(["flow.erp@ctin.vn", "support@ctin.vn"]);
    expect(result.emailCcRecipients).toEqual(["copy@ctin.vn"]);
    expect(result.senderPhone).toBe("0901234567");
    expect(result.bodyOriginal).toBe("Dear CTIN,&#160;Hiện đang lỗi&#58; card<br/>Best Regards");
    expect(result.content).toBe("Dear CTIN, Hiện đang lỗi: card\nBest Regards");
    expect(result.level).toBe("Critical");
    expect(result.suggestedCustomerId).toBe("CUST-EVN - Tập đoàn EVN");
    expect(result.suggestedCustomerRawId).toBe(15);
    expect(result.suggestedCustomerCode).toBe("CUST-EVN");
    expect(result.suggestedProjectId).toBe("PROJ-EVN - Dự án Hỗ trợ CNTT EVN");
    expect(result.suggestedProjectRawId).toBe(20);
    expect(result.suggestedProjectCode).toBe("PROJ-EVN");
    expect(result.suggestedSerial).toBe("SN-99887766");
    expect(result.suggestedSerialRawId).toBe(40);
    expect(result.isReplied).toBe(true);
    expect(result.duplicateOfIntakeId).toBe(99);
    expect(result.duplicateOfIntakeCode).toBe("INT-2026-099");
  });

  it("handles fallback to email prefix before @ when senderName is empty or matches email", () => {
    const rawSpItem = {
      Id: 102,
      Title: "Hỏi thông tin hỗ trợ",
      Source: "Email",
      Status: "InReview",
      SenderEmail: "support.engineer@ctin.vn",
      Created: "2026-08-12T10:00:00Z",
    };

    const result = IntakeODataMapper.mapODataToIntakeRequests([rawSpItem], {})[0];

    expect(result.id).toBe(102);
    expect(result.status).toBe("Confirmed");
    expect(result.senderEmail).toBe("support.engineer@ctin.vn");
  });

  it("does not repeat a lookup code when the project name is the same", () => {
    const result = IntakeODataMapper.mapODataToIntakeRequests([{
      Id: 104,
      SourceType: "Email",
      SuggestedProjectId: {
        Id: 20,
        ProjectCode: "TOGVCT521315",
        ProjectName: "TOGVCT521315",
      },
    }], {})[0];

    expect(result.suggestedProjectId).toBe("TOGVCT521315");
  });

  it("does not expose a serial lookup ID when the display serial is unavailable", () => {
    const result = IntakeODataMapper.mapODataToIntakeRequests([{
      Id: 103,
      Title: "Thiếu serial hiển thị",
      SuggestedSerial: { Id: 43083, Title: "43083" },
      SuggestedSerialId: 43083,
    }], {})[0];

    expect(result.suggestedSerial).toBeUndefined();
    expect(result.suggestedSerialRawId).toBe(43083);
  });

  // Tests mapper isolation only: given two independent TSS_IntakeRequests rows
  // (however they came to exist), each row's `content` must reflect only its
  // own quoted-stripped body. This does NOT assert that a reply always
  // produces a new row — that routing decision now belongs to
  // IntakeReplyMatchPolicy.matchIntakeReply, tested separately in
  // IntakeReplyMatchPolicy.test.ts. A matched reply is appended to
  // TSS_IntakeMessages under the existing Intake instead of becoming a new
  // TSS_IntakeRequests row like the two fixture rows below.
  it("keeps the current email content per Intake when the same sender has a reply thread", () => {
    const currentEmail = (body: string) => ({
      SourceType: "Email",
      SenderName: "Tran Van Hieu",
      SenderEmail: "hieutv@ctin.vn",
      Subject: "RE: Same request",
      BodyOriginal: [
        body,
        "Best Regards,",
        "Tran Van Hieu",
        "From: Tran Van Hieu",
        "Sent: Tuesday, August 25, 2026 10:37 PM",
        "To: CTIN Flow ERP",
        "Subject: Same request",
        "Nội dung cũ của email trước",
      ].join("\n"),
    });

    const results = IntakeODataMapper.mapODataToIntakeRequests([
      { Id: 152, SourceMessageId: "message-152", ...currentEmail("Yêu cầu của Intake 152") },
      { Id: 153, SourceMessageId: "message-153", ...currentEmail("Yêu cầu của Intake 153") },
    ], {});

    expect(results).toHaveLength(2);
    expect(results[0].senderEmail).toBe(results[1].senderEmail);
    expect(results[0].content).toContain("Yêu cầu của Intake 152");
    expect(results[0].content).not.toContain("Yêu cầu của Intake 153");
    expect(results[1].content).toContain("Yêu cầu của Intake 153");
    expect(results[1].content).not.toContain("Yêu cầu của Intake 152");
    expect(results[0].bodyOriginal).toContain("Nội dung cũ của email trước");
  });

  it("keeps the quoted incident in a forwarded email", () => {
    const result = IntakeODataMapper.mapODataToIntakeRequests([{
      Id: 150,
      SourceType: "Email",
      SenderName: "Tran Van Hieu",
      SenderEmail: "hieutv@ctin.vn",
      Subject: "FW: Network incident",
      BodyOriginal: "Best Regards,\nTran Van Hieu\nFrom: CPT QuickSupport\nSent: Tuesday, August 25, 2026 3:21 PM\nSubject: Network incident\nThiết bị không hoạt động.",
    }], {})[0];

    expect(result.content).toContain("Thiết bị không hoạt động.");
  });
});
