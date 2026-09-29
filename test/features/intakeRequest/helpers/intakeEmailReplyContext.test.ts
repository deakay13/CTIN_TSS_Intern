import { createIntakeEmailReplyContext } from
  "@features/intakeRequest/helpers/intakeEmailReplyContext";
import type { IIntakeRequest } from
  "@features/intakeRequest/models/IIntakeRequest";

const intake: IIntakeRequest = {
  id: 42,
  intakeCode: "INT-2026-42",
  requestNumber: "INT-2026-42",
  sourceType: "Email",
  source: "Email",
  senderName: "Nguyễn Văn A",
  senderEmail: "khachhang@example.com",
  emailToRecipients: ["flow.erp@ctin.vn"],
  emailCcRecipients: ["support@example.com"],
  subject: "Không thể đăng nhập",
  bodyOriginal: "Nội dung email gốc",
  content: "Nội dung đã làm sạch",
  receivedAt: "2026-08-13T08:00:00.000Z",
  status: "Confirmed",
  confirmedTicketId: 84,
  convertedTicketId: "TKT-0084",
  suggestedCustomerCode: "CUST-EVN",
  suggestedProjectCode: "PROJ-EVN",
  ticketType: "Incident",
  severityCode: "SVRT-03",
};

describe("createIntakeEmailReplyContext", () => {
  it("uses verified scope codes and does not treat Intake status as Ticket status", () => {
    expect(createIntakeEmailReplyContext(intake)).toEqual({
      intakeId: 42,
      ticketId: 84,
      referenceCode: "TKT-0084",
      recipientEmail: "khachhang@example.com",
      recipientName: "Nguyễn Văn A",
      sourceToRecipients: ["flow.erp@ctin.vn"],
      sourceCcRecipients: ["support@example.com"],
      customerKey: "CUST-EVN",
      projectKey: "PROJ-EVN",
      ticketTypeKey: "Incident",
      severityCode: "SVRT-03",
      statusKey: undefined,
      summary: "Không thể đăng nhập",
      issueDescription: "Nội dung đã làm sạch",
    });
  });

  it("falls back to the Intake request number and omits invalid Ticket IDs", () => {
    expect(createIntakeEmailReplyContext({
      ...intake,
      confirmedTicketId: "TKT-không-phải-id",
      convertedTicketId: undefined,
    })).toEqual(expect.objectContaining({
      ticketId: undefined,
      referenceCode: "INT-2026-42",
    }));
  });
});
