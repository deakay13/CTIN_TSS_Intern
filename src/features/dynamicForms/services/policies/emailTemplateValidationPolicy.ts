import type { IEmailTemplateVersion } from "../../models/emailTemplate";
import type { IFrmFinding } from "../../models/frmFinding";

export const getEmailTemplateDefinitionFindings = (
  template: IEmailTemplateVersion,
): readonly IFrmFinding[] => {
  const findings: IFrmFinding[] = [];

  if (!Number.isInteger(template.version) || template.version < 1) {
    findings.push({
      code: "EMAIL_VERSION_INVALID",
      severity: "blocking",
      message: "Phiên bản mẫu email phải là một số nguyên dương.",
    });
  }
  if (!Number.isInteger(template.priority) || (template.priority ?? -1) < 0) {
    findings.push({
      code: "EMAIL_PRIORITY_INVALID",
      severity: "blocking",
      message: "Độ ưu tiên phải là số nguyên lớn hơn hoặc bằng 0.",
    });
  }
  if (!template.scope) {
    findings.push({
      code: "EMAIL_SCOPE_REQUIRED",
      severity: "blocking",
      message: "Chọn phạm vi áp dụng.",
    });
  } else if (template.scope.type === "Default" && template.scope.valueKey?.trim()) {
    findings.push({
      code: "EMAIL_DEFAULT_SCOPE_VALUE_NOT_ALLOWED",
      severity: "blocking",
      message: "Phạm vi Mặc định không sử dụng giá trị phạm vi.",
    });
  } else if (
    template.scope.type !== "Default" &&
    !template.scope.valueKey?.trim()
  ) {
    findings.push({
      code: "EMAIL_SCOPE_VALUE_REQUIRED",
      severity: "blocking",
      message: "Phạm vi đã chọn cần có giá trị phạm vi.",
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

