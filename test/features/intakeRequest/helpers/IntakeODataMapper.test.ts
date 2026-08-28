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
      SenderPhone: "0901234567",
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
    };

    const result = IntakeODataMapper.mapODataToIntakeRequests([rawSpItem], {})[0];

    expect(result.id).toBe(101);
    expect(result.subject).toBe("Sự cố đường truyền");
    expect(result.source).toBe("Hotline");
    expect(result.status).toBe("New");
    expect(result.senderName).toBe("Tập đoàn EVN");
    expect(result.senderEmail).toBe("b@ctin.vn");
    expect(result.senderPhone).toBe("0901234567");
    expect(result.level).toBe("Critical");
    expect(result.suggestedCustomerId).toBe("CUST-EVN - Tập đoàn EVN");
    expect(result.suggestedCustomerRawId).toBe(15);
    expect(result.suggestedCustomerCode).toBe("CUST-EVN");
    expect(result.suggestedProjectId).toBe("PROJ-EVN - Dự án Hỗ trợ CNTT EVN");
    expect(result.suggestedProjectRawId).toBe(20);
    expect(result.suggestedProjectCode).toBe("PROJ-EVN");
    expect(result.isReplied).toBe(true);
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
    expect(result.status).toBe("InReview");
    expect(result.senderEmail).toBe("support.engineer@ctin.vn");
  });
});
