import type { IEmailTemplate } from "@features/dynamicForms/models/emailTemplate";
import { getEmailTemplateDefinitionFindings } from "@features/dynamicForms/services/policies/emailTemplateValidationPolicy";

const VALID_DRAFT: IEmailTemplate = {
  name: "Cập nhật tiến độ",
  templateType: "Progress",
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

  it.each(["", "   "])("requires a non-empty name (%p)", (name) => {
    expect(getEmailTemplateDefinitionFindings({ ...VALID_DRAFT, name }))
      .toContainEqual(expect.objectContaining({
        code: "EMAIL_NAME_REQUIRED",
        fieldCode: "TemplateEmailName",
        severity: "blocking",
      }));
  });

  it("accepts 255 characters and rejects 256 characters", () => {
    expect(getEmailTemplateDefinitionFindings({
      ...VALID_DRAFT,
      name: "a".repeat(255),
    })).toEqual([]);
    expect(getEmailTemplateDefinitionFindings({
      ...VALID_DRAFT,
      name: "a".repeat(256),
    })).toContainEqual(expect.objectContaining({
      code: "EMAIL_NAME_TOO_LONG",
      fieldCode: "TemplateEmailName",
    }));
  });

  it("allows the same name for different Email identities", () => {
    const duplicateName = "Thông báo vận hành";
    expect(getEmailTemplateDefinitionFindings({
      ...VALID_DRAFT,
      name: duplicateName,
    })).toEqual([]);
    expect(getEmailTemplateDefinitionFindings({
      ...VALID_DRAFT,
      name: duplicateName,
      templateType: "Closure",
      scope: { type: "Project", valueKey: "PRJ-01" },
    })).toEqual([]);
  });
});
