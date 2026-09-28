import type {
  ITicketCommandErrorContext,
  TicketCommandErrorCode,
} from "../contracts/ITicketContracts";
import {
  formatSupportDataAccessMessage,
  inferSupportDataResourceName,
  isSupportDataAccessError,
} from "@features/supportCore";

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
  if (error && typeof error === "object" && typeof (error as { message?: unknown }).message === "string") {
    return String((error as { message: string }).message).trim();
  }
  return typeof error === "string" ? error.trim() : "";
};

const errorCodeOf = (error: unknown): TicketCommandErrorCode | undefined => {
  if (!error || typeof error !== "object") return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code as TicketCommandErrorCode : undefined;
};

const errorContextOf = (error: unknown): ITicketCommandErrorContext | undefined => {
  if (!error || typeof error !== "object") return undefined;
  const details = error as { ticketContext?: ITicketCommandErrorContext; context?: ITicketCommandErrorContext };
  return details.ticketContext || details.context;
};

const formatDate = (value?: string): string | undefined => {
  if (!value) return undefined;
  const dateOnly = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) return undefined;
  const [year, month, day] = dateOnly.split("-");
  return `${day}/${month}/${year}`;
};

const formatIdentifier = (value?: string | number, fallback = "đã chọn"): string => {
  if (value === undefined || value === null || String(value).trim() === "") return fallback;
  return String(value).trim();
};

const projectLabel = (context?: ITicketCommandErrorContext): string =>
  formatIdentifier(context?.projectCode || context?.projectName || context?.projectId, "đã chọn");

const customerLabel = (context?: ITicketCommandErrorContext): string =>
  formatIdentifier(context?.customerName || context?.customerCode || context?.customerId, "đã chọn");

const deviceLabel = (context?: ITicketCommandErrorContext): string =>
  formatIdentifier(
    context?.deviceCode || context?.serialNumber || context?.deviceName || context?.deviceId,
    "đã chọn",
  );

const messageForCommandError = (
  code: TicketCommandErrorCode | undefined,
  context?: ITicketCommandErrorContext,
): string | undefined => {
  switch (code) {
    case "CustomerProjectMismatch":
      return `Dự án ${projectLabel(context)} không thuộc khách hàng ${customerLabel(context)}. Vui lòng chọn lại dự án thuộc đúng khách hàng.`;
    case "ProjectServiceNotStarted": {
      const startDate = formatDate(context?.serviceStartDate);
      return startDate
        ? `Dự án ${projectLabel(context)} chưa bắt đầu hiệu lực dịch vụ từ ngày ${startDate}. Vui lòng chọn dự án đã bắt đầu hiệu lực.`
        : `Dự án ${projectLabel(context)} chưa bắt đầu hiệu lực dịch vụ. Vui lòng chọn dự án đã bắt đầu hiệu lực.`;
    }
    case "ProjectServiceExpired": {
      const endDate = formatDate(context?.serviceEndDate);
      return endDate
        ? `Dự án ${projectLabel(context)} đã hết hiệu lực dịch vụ từ ngày ${endDate}. Vui lòng chọn dự án còn hiệu lực.`
        : `Dự án ${projectLabel(context)} đã hết hiệu lực dịch vụ. Vui lòng chọn dự án còn hiệu lực.`;
    }
    case "ProjectNotFound":
      return `Không tìm thấy dự án ${projectLabel(context)} trong danh mục hỗ trợ. Vui lòng tải lại danh mục.`;
    case "CustomerInactive":
      return `Khách hàng ${customerLabel(context)} hiện không hoạt động nên không thể tạo phiếu.`;
    case "DeviceNotFound":
      return `Không tìm thấy thiết bị ${deviceLabel(context)} trong danh mục.`;
    case "DeviceProjectMismatch":
      return `Thiết bị ${deviceLabel(context)} không thuộc dự án ${projectLabel(context)}.`;
    case "SeverityNotFound":
      return context?.severityId
        ? `Mức độ nghiêm trọng #${context.severityId} đã chọn không còn hợp lệ.`
        : "Mức độ nghiêm trọng đã chọn không còn hợp lệ.";
    case "SlaNotConfigured":
      return context?.scope === "SLA"
        ? "Chưa tìm thấy SLA Ngoài phạm vi đã phát hành và còn hiệu lực. Vui lòng liên hệ quản trị viên kiểm tra mã SLA 'Out of scope'."
        : "Dự án chưa có cấu hình SLA phù hợp với mức độ nghiêm trọng đã chọn.";
    default:
      return undefined;
  }
};

/**
 * Converts technical SharePoint/domain errors into stable Vietnamese UI text.
 * The original error must still be logged by the caller when diagnostics matter.
 */
export const toTicketUserMessage = (
  error: unknown,
  fallback = "Không thể thực hiện thao tác với phiếu yêu cầu.",
  resourceName?: string,
): string => {
  const message = messageOf(error);
  if (isSupportDataAccessError(error)) {
    return formatSupportDataAccessMessage(
      resourceName || inferSupportDataResourceName(fallback) || "Phiếu hỗ trợ kỹ thuật",
    );
  }
  const specificMessage = messageForCommandError(errorCodeOf(error), errorContextOf(error));
  if (specificMessage) return specificMessage;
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
  const projectCustomerMismatch = /Project\s+#?(\d+)\s+does not belong to Customer\s+#?(\d+)/i.exec(message);
  if (projectCustomerMismatch) {
    return `Dự án #${projectCustomerMismatch[1]} không thuộc khách hàng #${projectCustomerMismatch[2]}. Vui lòng chọn lại dự án thuộc đúng khách hàng.`;
  }
  const expiredProject = /Project\s+#?(\d+)\s+(?:is not active|is outside its service period)/i.exec(message);
  if (expiredProject) {
    return `Dự án #${expiredProject[1]} đã hết hiệu lực dịch vụ. Vui lòng chọn dự án còn hiệu lực.`;
  }
  const notStartedProject = /Project\s+#?(\d+)\s+has not started its service period/i.exec(message);
  if (notStartedProject) {
    return `Dự án #${notStartedProject[1]} chưa bắt đầu hiệu lực dịch vụ. Vui lòng chọn dự án đã bắt đầu hiệu lực.`;
  }
  const missingProject = /Project\s+#?(\d+)\s+was not found/i.exec(message);
  if (missingProject) {
    return `Không tìm thấy dự án #${missingProject[1]} trong danh mục hỗ trợ. Vui lòng tải lại danh mục.`;
  }
  const inactiveCustomer = /Customer\s+#?(\d+)\s+is not active/i.exec(message);
  if (inactiveCustomer) {
    return `Khách hàng #${inactiveCustomer[1]} hiện không hoạt động nên không thể tạo phiếu.`;
  }
  const missingDevice = /Device\s+#?(\d+)\s+(?:was not found|is not active)/i.exec(message);
  if (missingDevice) {
    return `Không tìm thấy thiết bị #${missingDevice[1]} trong danh mục hỗ trợ.`;
  }
  const deviceProjectMismatch = /Device\s+#?(\d+)\s+does not belong to Project\s+#?(\d+)/i.exec(message);
  if (deviceProjectMismatch) {
    return `Thiết bị #${deviceProjectMismatch[1]} không thuộc dự án #${deviceProjectMismatch[2]}.`;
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
