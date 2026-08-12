import type { IEmailTemplate } from "../../models/emailTemplate";
import type { IFrmFinding } from "../../models/frmFinding";

export const getEmailTemplateDefinitionFindings = (
  template: IEmailTemplate,
): readonly IFrmFinding[] => {
  const findings: IFrmFinding[] = [];

  const name = (template.name || "").trim();
  if (!name) {
    findings.push({
      code: "EMAIL_NAME_REQUIRED",
      severity: "blocking",
      message: "Nhập tên mẫu email.",
      fieldCode: "TemplateEmailName",
    });
  } else if (name.length > 255) {
    findings.push({
      code: "EMAIL_NAME_TOO_LONG",
      severity: "blocking",
      message: "Tên mẫu email không được vượt quá 255 ký tự.",
      fieldCode: "TemplateEmailName",
    });
  }

  if (!Number.isInteger(template.priority) || (template.priority ?? -1) < 0) {
    findings.push({
      code: "EMAIL_PRIORITY_INVALID",
      severity: "blocking",
      message: "Độ ưu tiên phải là số nguyên lớn hơn hoặc bằng 0.",
      fieldCode: "Priority",
    });
  }
  if (!template.scope) {
    findings.push({
      code: "EMAIL_SCOPE_REQUIRED",
      severity: "blocking",
      message: "Chọn phạm vi áp dụng.",
      fieldCode: "ScopeType",
    });
  } else if (template.scope.type === "Default" && template.scope.valueKey?.trim()) {
    findings.push({
      code: "EMAIL_DEFAULT_SCOPE_VALUE_NOT_ALLOWED",
      severity: "blocking",
      message: "Phạm vi Mặc định không sử dụng giá trị phạm vi.",
      fieldCode: "ScopeValueKey",
    });
  } else if (
    template.scope.type !== "Default" &&
    !template.scope.valueKey?.trim()
  ) {
    findings.push({
      code: "EMAIL_SCOPE_VALUE_REQUIRED",
      severity: "blocking",
      message: "Phạm vi đã chọn cần có giá trị phạm vi.",
      fieldCode: "ScopeValueKey",
    });
  }
  if (!template.subject.trim()) {
    findings.push({
      code: "EMAIL_SUBJECT_REQUIRED",
      severity: "blocking",
      message: "Nhập tiêu đề email.",
      fieldCode: "Subject",
    });
  }
  if (!template.body.trim()) {
    findings.push({
      code: "EMAIL_BODY_REQUIRED",
      severity: "blocking",
      message: "Nhập nội dung email.",
      fieldCode: "Body",
    });
  }

  return findings;
};
