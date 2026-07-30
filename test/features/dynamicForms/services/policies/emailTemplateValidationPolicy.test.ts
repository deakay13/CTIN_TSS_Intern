import type { IEmailTemplateVersion } from "@features/dynamicForms/models/emailTemplate";
import { getEmailTemplateDefinitionFindings } from "@features/dynamicForms/services/policies/emailTemplateValidationPolicy";

const VALID_DRAFT: IEmailTemplateVersion = {
  templateType: "Progress",
  version: 1,
  status: "Draft",
  scope: { type: "Default" },
  priority: 100,
  subject: "Cập nhật {{TicketNumber}}",
  body: "{{Summary}}",
};

describe("emailTemplateValidationPolicy", () => {
  it("accepts a complete Draft definition", () => {
    expect(getEmailTemplateDefinitionFindings(VALID_DRAFT)).toEqual([]);
  });

  it("reports field-level blocking findings before publish confirmation", () => {
    const findings = getEmailTemplateDefinitionFindings({
      ...VALID_DRAFT,
      scope: { type: "Project" },
      priority: -1,
      subject: "",
      body: "",
    });

    expect(findings.map((finding) => finding.code)).toEqual(expect.arrayContaining([
      "EMAIL_PRIORITY_INVALID",
      "EMAIL_SCOPE_VALUE_REQUIRED",
      "EMAIL_SUBJECT_REQUIRED",
      "EMAIL_BODY_REQUIRED",
    ]));
    expect(findings.every((finding) => finding.severity === "blocking"))
      .toBe(true);
  });
});

