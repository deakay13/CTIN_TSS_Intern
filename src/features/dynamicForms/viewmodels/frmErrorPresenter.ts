import {
  formatSupportDataAccessMessage,
  inferSupportDataResourceName,
  isSupportDataAccessError,
} from "@features/supportCore";

const TECHNICAL_ERROR_PATTERN =
  /https?:\/\/|odata|stack trace|correlation|request id|econn|typeerror|syntaxerror|\bjson\b/i;

const replaceContractTerms = (message: string): string => message
  .replace(/\bTemplateCode\b/g, "Mã biểu mẫu")
  .replace(/\bTemplateType\b/g, "Loại mẫu email")
  .replace(/\bScopeValueKey\b/g, "giá trị phạm vi")
  .replace(/\bScopeType\b/g, "loại phạm vi")
  .replace(/\bEffectiveFrom\b/g, "thời điểm bắt đầu")
  .replace(/\bEffectiveTo\b/g, "thời điểm kết thúc")
  .replace(/\bEffective period\b/gi, "Thời gian hiệu lực")
  .replace(/\bFieldCode\b/g, "Mã trường")
  .replace(/\bDisplayOrder\b/g, "Thứ tự hiển thị")
  .replace(/\bRevision\b/g, "Phiên bản")
  .replace(/\bPriority\b/g, "Độ ưu tiên")
  .replace(/\bSubject\b/g, "Tiêu đề email")
  .replace(/\bBody\b/g, "Nội dung email")
  .replace(/\bData Scope\b/g, "phạm vi dữ liệu")
  .replace(/\bManageTemplates\b/g, "Quản lý biểu mẫu")
  .replace(/\bPublishTemplates\b/g, "Phát hành biểu mẫu")
  .replace(/\bViewTemplates\b/g, "Xem biểu mẫu")
  .replace(/\bAction\b/g, "Giai đoạn xử lý")
  .replace(/\bScope\b/g, "Phạm vi")
  .replace(/\bPublished\b/g, "Đã phát hành")
  .replace(/\bPublish\b/g, "phát hành")
  .replace(/\bTemplate\b/g, "Biểu mẫu")
  .replace(/\bField\b/g, "trường")
  .replace(/\bPhạm vi Project\b/g, "Phạm vi Dự án")
  .replace(/\bPhạm vi Customer\b/g, "Phạm vi Khách hàng")
  .replace(/\bPhạm vi TicketType\b/g, "Phạm vi Loại yêu cầu")
  .replace(/\bPhạm vi Severity\b/g, "Phạm vi Mức độ nghiêm trọng")
  .replace(/\bPhạm vi Status\b/g, "Phạm vi Trạng thái");

export const presentFrmError = (
  reason: unknown,
  fallback: string,
  resourceName?: string,
): string => {
  if (isSupportDataAccessError(reason)) {
    return formatSupportDataAccessMessage(resourceName || inferSupportDataResourceName(fallback));
  }
  const rawMessage = reason instanceof Error ? reason.message.trim() : "";
  if (!rawMessage || TECHNICAL_ERROR_PATTERN.test(rawMessage)) {
    return fallback;
  }
  return replaceContractTerms(rawMessage);
};

