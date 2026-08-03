import type { IFormTemplateVersion } from "../../models/formTemplate";
import type { IFrmFinding } from "../../models/frmFinding";
import { assertSafePlainText } from "./safeContentPolicy";
import { validateEffectivePeriod } from "./effectivePeriodPolicy";

const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]*$/;

export const validateTemplateDraft = (
  template: IFormTemplateVersion,
): readonly IFrmFinding[] => {
  const findings: IFrmFinding[] = [];
  const code = template.templateCode.trim();
  if (!code) {
    findings.push({
      code: "TEMPLATE_CODE_REQUIRED",
      severity: "blocking",
      fieldCode: "TemplateCode",
      message: "Mã mẫu là bắt buộc.",
    });
  }
  else if (!CODE_PATTERN.test(code.toUpperCase())) {
    findings.push({
      code: "INVALID_TEMPLATE_CODE",
      severity: "blocking",
      fieldCode: "TemplateCode",
      message: "Mã mẫu chỉ được chứa chữ cái, chữ số, dấu gạch ngang và dấu gạch dưới.",
    });
  }
  if (!template.name.trim()) {
    findings.push({
      code: "TEMPLATE_NAME_REQUIRED",
      severity: "blocking",
      fieldCode: "Title",
      message: "Tên mẫu là bắt buộc.",
    });
  }
  if (!Number.isInteger(template.version) || template.version < 1) {
    findings.push({
      code: "INVALID_TEMPLATE_VERSION",
      severity: "blocking",
      fieldCode: "VersionForm",
      message: "Phiên bản phải là số nguyên dương.",
    });
  }
  if (!Number.isFinite(template.priority) || template.priority < 0) {
    findings.push({
      code: "INVALID_TEMPLATE_PRIORITY",
      severity: "blocking",
      fieldCode: "Priority",
      message: "Độ ưu tiên phải lớn hơn hoặc bằng 0.",
    });
  }
  if (template.scope.type === "Default" && template.scope.valueKey?.trim()) {
    findings.push({
      code: "DEFAULT_SCOPE_VALUE_NOT_ALLOWED",
      severity: "blocking",
      fieldCode: "ScopeValueKey",
      message: "Phạm vi Mặc định không được có giá trị phạm vi.",
    });
  }
  if (template.scope.type !== "Default" && !template.scope.valueKey?.trim()) {
    findings.push({
      code: "SCOPE_VALUE_REQUIRED",
      severity: "blocking",
      fieldCode: "ScopeValueKey",
      message: `Phạm vi ${template.scope.type} yêu cầu giá trị phạm vi.`,
    });
  }
  findings.push(...validateEffectivePeriod(
    template.effectiveFrom,
    template.effectiveTo,
  ));
  try {
    assertSafePlainText(template.name);
  } catch (error) {
    findings.push({
      code: "UNSAFE_TEMPLATE_NAME",
      severity: "blocking",
      fieldCode: "Title",
      message: error instanceof Error
        ? error.message
        : "Tên mẫu chứa nội dung không an toàn.",
    });
  }
  return findings;
};

export const getBlockingFindingMessage = (
  findings: readonly IFrmFinding[],
): string => findings
  .filter((finding) => finding.severity === "blocking")
  .map((finding) => finding.message)
  .join(" ");

export const assertDraftEditable = (template: IFormTemplateVersion): void => {
  if (template.status !== "Draft") {
    throw new Error("Chỉ có thể chỉnh sửa mẫu ở trạng thái Bản nháp.");
  }
};
