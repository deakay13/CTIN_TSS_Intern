import type { IFormTemplateVersion } from "../../models/formTemplate";
import type { IFrmFinding } from "../../models/frmFinding";
import { assertSafePlainText } from "./safeContentPolicy";
import { validateEffectivePeriod } from "./effectivePeriodPolicy";

const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]*$/;

export const MANDATORY_DEFAULT_ACTIONS = [
  "Resolve",
  "Close",
  "Escalate",
  "Approve",
] as const;

export const isMandatoryDefaultAction = (
  action: IFormTemplateVersion["action"],
): boolean => MANDATORY_DEFAULT_ACTIONS.indexOf(action as never) >= 0;

export const isTemplateEffectiveAt = (
  template: IFormTemplateVersion,
  at: Date,
): boolean => {
  const timestamp = at.getTime();
  const start = template.effectiveFrom
    ? new Date(template.effectiveFrom).getTime()
    : Number.NEGATIVE_INFINITY;
  const end = template.effectiveTo
    ? new Date(template.effectiveTo).getTime()
    : Number.POSITIVE_INFINITY;
  return start <= timestamp && timestamp <= end;
};

export const effectivePeriodsOverlap = (
  left: IFormTemplateVersion,
  right: IFormTemplateVersion,
): boolean => {
  const leftStart = left.effectiveFrom
    ? new Date(left.effectiveFrom).getTime()
    : Number.NEGATIVE_INFINITY;
  const leftEnd = left.effectiveTo
    ? new Date(left.effectiveTo).getTime()
    : Number.POSITIVE_INFINITY;
  const rightStart = right.effectiveFrom
    ? new Date(right.effectiveFrom).getTime()
    : Number.NEGATIVE_INFINITY;
  const rightEnd = right.effectiveTo
    ? new Date(right.effectiveTo).getTime()
    : Number.POSITIVE_INFINITY;
  return leftStart <= rightEnd && rightStart <= leftEnd;
};

export const isSameTemplateResolutionSlot = (
  left: IFormTemplateVersion,
  right: IFormTemplateVersion,
): boolean => left.action === right.action
  && left.scope.type === right.scope.type
  && (left.scope.valueKey || "").trim().toLowerCase()
    === (right.scope.valueKey || "").trim().toLowerCase()
  && left.priority === right.priority
  && effectivePeriodsOverlap(left, right);

/**
 * Draft and Published templates both reserve a resolution slot. Allowing a
 * second Draft into the same slot only postpones an inevitable Publish error.
 * Archived templates no longer participate in runtime resolution and may be
 * replaced safely.
 */
export const findTemplateResolutionConflict = (
  template: IFormTemplateVersion,
  allTemplates: readonly IFormTemplateVersion[],
): IFormTemplateVersion | undefined => allTemplates.find((candidate) =>
  candidate.status !== "Archived"
  && candidate.templateCode.trim().toUpperCase()
    !== template.templateCode.trim().toUpperCase()
  && isSameTemplateResolutionSlot(candidate, template));

export const getArchiveTemplateFindings = (
  template: IFormTemplateVersion,
  allTemplates: readonly IFormTemplateVersion[],
  at: Date = new Date(),
): readonly IFrmFinding[] => {
  if (
    template.status !== "Published"
    || template.scope.type !== "Default"
    || !isMandatoryDefaultAction(template.action)
    || !isTemplateEffectiveAt(template, at)
  ) {
    return [];
  }
  const hasReplacement = allTemplates.some((candidate) =>
    candidate.status === "Published"
    && candidate.action === template.action
    && candidate.scope.type === "Default"
    && !(candidate.templateCode === template.templateCode
      && candidate.version === template.version)
    && isTemplateEffectiveAt(candidate, at));
  return hasReplacement ? [] : [{
    code: "MANDATORY_DEFAULT_FALLBACK_ARCHIVE_BLOCKED",
    severity: "blocking",
    fieldCode: "Status",
    message: "Không thể lưu trữ biểu mẫu Mặc định đang hiệu lực cuối cùng của giai đoạn xử lý này.",
  }];
};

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
      message: "Mã biểu mẫu là bắt buộc.",
    });
  }
  else if (!CODE_PATTERN.test(code.toUpperCase())) {
    findings.push({
      code: "INVALID_TEMPLATE_CODE",
      severity: "blocking",
      fieldCode: "TemplateCode",
      message: "Mã biểu mẫu chỉ được chứa chữ cái, chữ số, dấu gạch ngang và dấu gạch dưới.",
    });
  }
  if (!template.name.trim()) {
    findings.push({
      code: "TEMPLATE_NAME_REQUIRED",
      severity: "blocking",
      fieldCode: "Title",
      message: "Tên biểu mẫu là bắt buộc.",
    });
  }
  const minimumVersion = template.status === "Draft" ? 0 : 1;
  if (!Number.isInteger(template.version) || template.version < minimumVersion) {
    findings.push({
      code: "INVALID_TEMPLATE_VERSION",
      severity: "blocking",
      fieldCode: "Revision",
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
        : "Tên biểu mẫu chứa nội dung không an toàn.",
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
    throw new Error("Chỉ có thể chỉnh sửa biểu mẫu ở trạng thái Bản nháp.");
  }
};
