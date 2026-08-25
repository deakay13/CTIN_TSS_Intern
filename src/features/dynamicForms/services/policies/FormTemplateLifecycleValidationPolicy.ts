import type { IFrmFinding } from "../../models/frmFinding";
import { hasBlockingFindings } from "../../models/frmFinding";
import type { IFormTemplateVersion } from "../../models/formTemplate";
import {
  findTemplateResolutionConflict,
  getBlockingFindingMessage,
  validateTemplateDraft,
} from "./templateLifecyclePolicy";
import { normalizeFormTemplateDraft } from "./templateVersionPolicy";

export const assertFormTemplateDraftValid = (draft: IFormTemplateVersion): void => {
  const findings = validateTemplateDraft(normalizeFormTemplateDraft(draft));
  if (hasBlockingFindings(findings)) {
    throw new Error(getBlockingFindingMessage(findings));
  }
};

export const getFormTemplateResolutionConflictFinding = (
  draft: IFormTemplateVersion,
  allTemplates: readonly IFormTemplateVersion[],
  operation: "tạo bản nháp" | "phát hành",
): IFrmFinding | undefined => {
  const conflict = findTemplateResolutionConflict(draft, allTemplates);
  if (!conflict) return undefined;
  const conflictVersion = conflict.version > 0 ? `Phiên bản ${conflict.version}` : "Bản nháp chưa phát hành";
  return {
    code: "TEMPLATE_SCOPE_PRIORITY_CONFLICT",
    severity: "blocking",
    fieldCode: "Priority",
    message: `Không thể ${operation} vì biểu mẫu trùng quy tắc áp dụng với ${conflict.templateCode} (${conflictVersion}): cùng Giai đoạn xử lý, Phạm vi, Độ ưu tiên và Thời gian hiệu lực.`,
  };
};
