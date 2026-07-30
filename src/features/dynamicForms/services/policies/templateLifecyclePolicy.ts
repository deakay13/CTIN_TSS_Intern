import type { IFormTemplateVersion } from "../../models/formTemplate";
import { assertSafePlainText } from "./safeContentPolicy";

const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]*$/;

export const validateTemplateDraft = (
  template: IFormTemplateVersion,
): readonly string[] => {
  const findings: string[] = [];
  const code = template.templateCode.trim();
  if (!code) findings.push("TemplateCode là bắt buộc.");
  else if (!CODE_PATTERN.test(code.toUpperCase())) {
    findings.push("TemplateCode chỉ được chứa chữ cái, chữ số, dấu gạch ngang và dấu gạch dưới.");
  }
  if (!template.name.trim()) findings.push("Tên mẫu là bắt buộc.");
  if (!Number.isInteger(template.version) || template.version < 1) {
    findings.push("Phiên bản phải là số nguyên dương.");
  }
  if (!Number.isFinite(template.priority) || template.priority < 0) {
    findings.push("Độ ưu tiên phải lớn hơn hoặc bằng 0.");
  }
  if (template.scope.type === "Default" && template.scope.valueKey?.trim()) {
    findings.push("Phạm vi Mặc định không được có ScopeValueKey.");
  }
  if (template.scope.type !== "Default" && !template.scope.valueKey?.trim()) {
    findings.push(`Phạm vi ${template.scope.type} yêu cầu ScopeValueKey.`);
  }
  if (
    template.effectiveFrom &&
    template.effectiveTo &&
    new Date(template.effectiveFrom).getTime() > new Date(template.effectiveTo).getTime()
  ) {
    findings.push("EffectiveFrom không được muộn hơn EffectiveTo.");
  }
  try {
    assertSafePlainText(template.name);
  } catch (error) {
    findings.push(error instanceof Error ? error.message : "Tên mẫu chứa nội dung không an toàn.");
  }
  return findings;
};

export const assertDraftEditable = (template: IFormTemplateVersion): void => {
  if (template.status !== "Draft") {
    throw new Error("Chỉ có thể chỉnh sửa mẫu ở trạng thái Bản nháp.");
  }
};
