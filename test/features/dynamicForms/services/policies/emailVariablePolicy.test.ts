import {
  getEmailVariableFindings,
  renderEmailVariables,
} from "@features/dynamicForms/services/policies/emailVariablePolicy";
import {
  EMAIL_VARIABLE_WHITELIST,
  emailVariableValuesFromTicket,
} from "@features/dynamicForms/models/emailTemplate";

describe("emailVariablePolicy", () => {
  it("blocks unknown variables and unsafe content", () => {
    expect(getEmailVariableFindings(
      "Ticket {{Unknown}}",
      "<script>alert(1)</script>",
    )).toEqual(expect.arrayContaining([
      expect.objectContaining({
        code: "EMAIL_VARIABLE_NOT_ALLOWED",
        severity: "blocking",
        message: "Biến 'Unknown' không được phép sử dụng.",
      }),
      expect.objectContaining({
        code: "EMAIL_UNSAFE_CONTENT",
        severity: "blocking",
        message: "Không cho phép nội dung HTML hoặc mã lệnh không an toàn.",
      }),
    ]));
  });

  it("renders whitelist variables and reports missing sample values", () => {
    const preview = renderEmailVariables(
      "{{TicketNumber}} - {{Summary}}",
      { TicketNumber: "TSS-001" },
    );

    expect(preview.value).toBe("TSS-001 - ");
    expect(preview.findings).toContainEqual({
      code: "EMAIL_SAMPLE_VALUE_MISSING",
      severity: "warning",
      message: "Biến 'Summary' chưa có giá trị trong dữ liệu xem trước.",
    });
  });

  it("supports the contact and issue variables required by the approved email samples", () => {
    expect(EMAIL_VARIABLE_WHITELIST).toEqual(expect.arrayContaining([
      "RequesterName",
      "AssigneeName",
      "AssigneePhone",
      "IssueDescription",
    ]));

    const values = emailVariableValuesFromTicket({
      ticketCode: "TSS-001",
      subject: "Sự cố kết nối",
      description: "Không truy cập được hệ thống",
      statusKey: "InProgress",
      requesterName: "Nguyễn Văn A",
      assigneeName: "Trần Văn B",
      assigneePhone: "0900000000",
    });
    expect(values).toMatchObject({
      RequesterName: "Nguyễn Văn A",
      AssigneeName: "Trần Văn B",
      AssigneePhone: "0900000000",
      IssueDescription: "Không truy cập được hệ thống",
    });
  });
});
