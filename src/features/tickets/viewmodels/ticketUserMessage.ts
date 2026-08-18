const VIETNAMESE_TEXT_PATTERN = /[À-ỹ]/;

const STATUS_LABELS: Readonly<Record<string, string>> = {
  New: "Mới",
  Triage: "Đã phân loại",
  Assigned: "Đã phân công",
  InProgress: "Đang xử lý",
  Waiting: "Đang chờ",
  Resolved: "Đã xử lý",
  PendingApproval: "Chờ phê duyệt",
  Closed: "Đã đóng",
  Cancelled: "Đã hủy",
};

const statusLabel = (status: string): string => STATUS_LABELS[status.trim()] || status.trim();

const messageOf = (error: unknown): string => {
  if (error instanceof Error) return error.message.trim();
  return typeof error === "string" ? error.trim() : "";
};

/**
 * Converts technical SharePoint/domain errors into stable Vietnamese UI text.
 * The original error must still be logged by the caller when diagnostics matter.
 */
export const toTicketUserMessage = (
  error: unknown,
  fallback = "Không thể thực hiện thao tác với phiếu yêu cầu.",
): string => {
  const message = messageOf(error);
  if (!message) return fallback;

  if (/Ticket version has changed|ConcurrencyConflict/i.test(message)) {
    return "Phiếu đã được người khác cập nhật. Vui lòng tải lại dữ liệu rồi thực hiện lại thao tác.";
  }

  if (/Assigned team and primary assignee are required before InProgress/i.test(message)) {
    return "Cần phân công Nhóm hỗ trợ và Người xử lý chính trước khi chuyển phiếu sang Đang xử lý.";
  }

  if (/Resolved status must be changed through the resolve command|Resolution summary is required before resolution or closure/i.test(message)) {
    return "Để chuyển phiếu sang Đã xử lý, hãy dùng thao tác Hoàn tất xử lý và nhập đầy đủ nội dung xử lý.";
  }

  if (/Cancelled status must be changed through the cancel command/i.test(message)) {
    return "Để hủy phiếu, hãy dùng thao tác Hủy phiếu và nhập lý do hủy.";
  }

  const transition = /Transition\s+(.+?)\s*(?:→|->)\s*(.+?)\s+is not allowed/i.exec(message);
  if (transition) {
    return `Không thể chuyển trạng thái phiếu từ ${statusLabel(transition[1])} sang ${statusLabel(transition[2])}.`;
  }

  if (/Unexpected token.*valid JSON|Invalid persisted .* JSON|is not valid JSON/i.test(message)) {
    return "Dữ liệu lưu trên SharePoint không đúng định dạng. Vui lòng tải lại phiếu; nếu lỗi tiếp diễn, liên hệ quản trị viên.";
  }

  if (/No SLA mapping is configured|No Published SLA Definition maps|No valid SLA mapping/i.test(message)) {
    return "Dự án chưa có cấu hình SLA đã phát hành phù hợp với mức độ nghiêm trọng đã chọn.";
  }
  if (/SLA Definition.*not Published/i.test(message)) {
    return "SLA được ánh xạ cho dự án chưa ở trạng thái Đã phát hành.";
  }
  if (/SLA .*CalendarId is missing|missing SLADefinition\.CalendarId|SLA CalendarId is missing/i.test(message)) {
    return "Định nghĩa SLA chưa được cấu hình lịch làm việc.";
  }
  if (/Multiple Published SLA Definitions map|Multiple SLA mappings|Multiple effective SLA mappings|SLA configuration.*Priority tie/i.test(message)) {
    return "Có nhiều cấu hình SLA cùng có hiệu lực cho dự án và mức độ nghiêm trọng này.";
  }
  if (/Severity mismatch|SeverityId does not match/i.test(message)) {
    return "Mức độ nghiêm trọng của SLA không khớp với cấu hình dự án.";
  }
  if (/SLA configuration gateway is not configured/i.test(message)) {
    return "Kết nối cấu hình SLA cho phiếu yêu cầu chưa được thiết lập.";
  }
  if (/Project #?\d+ is not Active/i.test(message)) {
    return "Dự án đã chọn không ở trạng thái đang hoạt động tại thời điểm tạo phiếu.";
  }
  if (/missing required ApprovalStatus/i.test(message)) {
    return "Phiếu chờ phê duyệt đang thiếu trạng thái phê duyệt bắt buộc.";
  }
  if (/missing required (field|lookup|numeric field|date field)/i.test(message)) {
    return "Dữ liệu phiếu trên SharePoint đang thiếu trường bắt buộc.";
  }
  if (/Routing configuration has a Priority tie/i.test(message)) {
    return "Có nhiều cấu hình định tuyến cùng mức ưu tiên cho dự án này.";
  }
  if (/Routing configuration is missing TeamId/i.test(message)) {
    return "Cấu hình định tuyến chưa xác định nhóm hỗ trợ.";
  }

  return VIETNAMESE_TEXT_PATTERN.test(message) ? message : fallback;
};
