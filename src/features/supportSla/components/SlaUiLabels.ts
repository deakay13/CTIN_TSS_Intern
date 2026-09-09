import { formatSlaStateDisplay, formatTicketSeverityDisplay } from "@features/supportCore";
import type { TicketSlaEventType, TicketSlaLifecycleState } from "../models/ITicketSlaLifecycle";

export const slaRoleLabel = (role: string): string => ({
  SlaAdmin: "Quản trị SLA",
  TeamLead: "Trưởng nhóm hỗ trợ",
  SupportEngineer: "Kỹ sư hỗ trợ",
  RegionalLead: "Quản lý khu vực",
  L1: "Hỗ trợ tuyến 1",
})[role] || role;

export const slaPauseStatusLabel = (status?: string): string => ({
  PendingApproval: "Chờ phê duyệt",
  Approved: "Đã phê duyệt",
  Rejected: "Đã từ chối",
})[status || ""] || "Không có yêu cầu";

export const slaWaitingStatusLabel = (status: string): string => ({
  WaitingCustomer: "Chờ khách hàng phản hồi",
  ApprovedHold: "Tạm dừng đã phê duyệt",
})[status] || status;

export const slaCatalogStatusLabel = (status: string): string => ({
  Published: "Đã phát hành",
  Draft: "Bản nháp",
  Archived: "Đã lưu trữ",
  Active: "Đang hoạt động",
  Inactive: "Ngừng hoạt động",
})[status] || status;

export const slaSeverityLabel = (severity: string): string => {
  if (severity === "UNKNOWN" || severity === "Unknown") return "Chưa xác định";
  return formatTicketSeverityDisplay(severity);
};

export const slaWarningMilestoneLabel = (milestone: string): string => ({
  Response: "Phản hồi đầu tiên",
  response: "Phản hồi đầu tiên",
  Onsite: "Xử lý trực tiếp",
  onsite: "Xử lý trực tiếp",
  Workaround: "Khắc phục tạm thời",
  workaround: "Khắc phục tạm thời",
  Resolution: "Xử lý hoàn tất",
  resolution: "Xử lý hoàn tất",
})[milestone] || milestone;

export const slaWarningActionLabel = (action: string): string => ({
  Warn: "Gửi cảnh báo",
  L1: "Chuyển cấp độ 1",
  L2: "Chuyển cấp độ 2",
  L3: "Chuyển cấp độ 3",
  Leadership: "Thông báo lãnh đạo",
})[action] || action;

export const slaWarningRecipientTargetLabel = (target: string): string => ({
  Assignee: "Người xử lý chính",
  TeamLead: "Trưởng nhóm xử lý",
  TicketCreator: "Người tạo ticket",
  Leadership: "Lãnh đạo",
})[target] || target;

export const slaNotificationStatusLabel = (status: string): string => ({
  Pending: "Chờ gửi",
  Processing: "Đang gửi",
  Sent: "Đã gửi",
  Failed: "Gửi thất bại",
  DeadLetter: "Ngừng xử lý",
})[status] || status;

export const slaNotificationChannelLabel = (channel: string): string => ({
  Email: "Thư điện tử",
  Teams: "Microsoft Teams",
  InApp: "Thông báo trong hệ thống",
})[channel] || channel;

export const slaStateLabel = (
  state: TicketSlaLifecycleState,
): string => formatSlaStateDisplay(state);

export const slaEventTypeLabel = (type: TicketSlaEventType): string => ({
  SLA_STARTED: "Bắt đầu tính SLA",
  SLA_NOT_CONFIGURED: "Chưa cấu hình SLA",
  FIRST_RESPONSE_RECORDED: "Đã ghi nhận phản hồi đầu tiên",
  ONSITE_RECORDED: "Đã ghi nhận đến hiện trường",
  WORKAROUND_RECORDED: "Đã ghi nhận giải pháp tạm thời",
  TICKET_RESOLVED: "Đã xử lý xong phiếu yêu cầu",
  TICKET_CLOSED: "Đã đóng phiếu yêu cầu",
  TICKET_REOPENED: "Đã mở lại phiếu yêu cầu",
  TICKET_CANCELLED: "Đã hủy phiếu yêu cầu",
  SLA_WARNING: "Cảnh báo SLA",
  SLA_AT_RISK: "SLA có nguy cơ trễ hạn",
  SLA_BREACHED: "SLA đã quá hạn",
  SLA_MET: "Đạt SLA",
  SLA_PAUSE_REQUESTED: "Đã yêu cầu tạm dừng SLA",
  SLA_PAUSE_APPROVED: "Đã phê duyệt tạm dừng SLA",
  SLA_PAUSE_REJECTED: "Đã từ chối tạm dừng SLA",
  SLA_PAUSED: "Đã tạm dừng SLA",
  SLA_RESUMED: "Đã tiếp tục SLA",
  SLA_RECALCULATED: "Đã tính lại SLA",
})[type];
