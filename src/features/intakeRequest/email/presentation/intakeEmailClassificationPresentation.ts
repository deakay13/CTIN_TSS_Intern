import { INTAKE_EMAIL_REASON_CODES } from "../contracts/IntakeEmailContracts";

const REASON_LABELS: Record<string, string> = {
  [INTAKE_EMAIL_REASON_CODES.IDENTITY_MISSING]:
    "Thiếu thông tin định danh thư hoặc người gửi.",
  [INTAKE_EMAIL_REASON_CODES.POLICY_FAILED]:
    "Không thể phân loại thư tự động.",
  [INTAKE_EMAIL_REASON_CODES.LOOP_DETECTED]:
    "Thư hệ thống hoặc vòng lặp email đã được chặn.",
  [INTAKE_EMAIL_REASON_CODES.DUPLICATE]:
    "Thư đã được tiếp nhận trước đó.",
  [INTAKE_EMAIL_REASON_CODES.DURABLE_MESSAGE_REFERENCE]:
    "Đã tìm thấy liên kết thread Ticket đáng tin cậy.",
  [INTAKE_EMAIL_REASON_CODES.VALIDATED_TICKET_TOKEN]:
    "Mã Ticket đã được xác minh cùng header phản hồi.",
  [INTAKE_EMAIL_REASON_CODES.THREAD_RESOLVER_UNAVAILABLE]:
    "Chưa thể xác minh thread Ticket do dịch vụ phân giải không khả dụng.",
  [INTAKE_EMAIL_REASON_CODES.REPLY_SIGNAL_NO_DURABLE_MATCH]:
    "Có tín hiệu phản hồi nhưng chưa tìm thấy liên kết Ticket đáng tin cậy.",
  [INTAKE_EMAIL_REASON_CODES.CONFLICTING_REPLY_HEADERS]:
    "Các tín hiệu thread mâu thuẫn nên không thể liên kết tự động.",
  [INTAKE_EMAIL_REASON_CODES.RECONCILIATION_RECOVERED]:
    "Thư được khôi phục nhưng thiếu thông tin để phân loại tự động.",
  [INTAKE_EMAIL_REASON_CODES.NEW_CASE]:
    "Không có tín hiệu phản hồi đáng tin cậy; có thể xử lý như yêu cầu mới.",
};

export const getIntakeEmailClassificationReasonLabel = (reasonCode?: string): string => {
  const normalized = String(reasonCode || "").trim();
  if (!normalized) return "Yêu cầu cần được nhân viên xem xét thủ công.";
  return REASON_LABELS[normalized] || "Yêu cầu cần được nhân viên xem xét thủ công.";
};
