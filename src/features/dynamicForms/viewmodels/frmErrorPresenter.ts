const TECHNICAL_ERROR_PATTERN =
  /https?:\/\/|odata|stack trace|correlation|request id|econn|typeerror|syntaxerror|\bjson\b/i;

const replaceContractTerms = (message: string): string => message
  .replace(/\bTemplateCode\b/g, "Mã biểu mẫu")
  .replace(/\bScopeValueKey\b/g, "giá trị phạm vi")
  .replace(/\bEffectiveFrom\b/g, "thời điểm bắt đầu")
  .replace(/\bEffectiveTo\b/g, "thời điểm kết thúc")
  .replace(/\bPhạm vi Project\b/g, "Phạm vi Dự án")
  .replace(/\bPhạm vi Customer\b/g, "Phạm vi Khách hàng")
  .replace(/\bPhạm vi TicketType\b/g, "Phạm vi Loại yêu cầu")
  .replace(/\bPhạm vi Severity\b/g, "Phạm vi Mức độ nghiêm trọng")
  .replace(/\bPhạm vi Status\b/g, "Phạm vi Trạng thái");

export const presentFrmError = (
  reason: unknown,
  fallback: string,
): string => {
  const rawMessage = reason instanceof Error ? reason.message.trim() : "";
  if (!rawMessage || TECHNICAL_ERROR_PATTERN.test(rawMessage)) {
    return fallback;
  }
  return replaceContractTerms(rawMessage);
};

