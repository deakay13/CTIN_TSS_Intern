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
      "Variable 'Unknown' is not allowed.",
      "Unsafe HTML or script content is not allowed.",
    ]));
  });

  it("renders whitelist variables and reports missing sample values", () => {
    const preview = renderEmailVariables(
      "{{TicketNumber}} - {{Summary}}",
      { TicketNumber: "TSS-001" },
    );

    expect(preview.value).toBe("TSS-001 - ");
    expect(preview.findings)
      .toContain("Variable 'Summary' has no sample value.");
  });
});
