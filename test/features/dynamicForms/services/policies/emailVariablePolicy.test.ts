import {
  getEmailVariableFindings,
  renderEmailVariables,
} from "@features/dynamicForms/services/policies/emailVariablePolicy";

describe("emailVariablePolicy", () => {
  it("blocks unknown variables and unsafe content", () => {
    expect(getEmailVariableFindings(
      "Ticket {{Unknown}}",
      "<script>alert(1)</script>",
    )).toEqual(expect.arrayContaining([
      "Biến 'Unknown' không được phép sử dụng.",
      "Không cho phép nội dung HTML hoặc mã lệnh không an toàn.",
    ]));
  });

  it("renders whitelist variables and reports missing sample values", () => {
    const preview = renderEmailVariables(
      "{{TicketNumber}} - {{Summary}}",
      { TicketNumber: "TSS-001" },
    );

    expect(preview.value).toBe("TSS-001 - ");
    expect(preview.findings)
      .toContain("Biến 'Summary' chưa có giá trị mẫu.");
  });
});
