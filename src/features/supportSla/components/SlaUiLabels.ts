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

export const slaStateLabel = (
  state: TicketSlaLifecycleState,
): string => ({
  NotStarted: "Chưa bắt đầu",
  OnTrack: "Đang thực hiện",
  Warning: "Cảnh báo",
  AtRisk: "Gần hết hạn",
  Breached: "Hết hạn",
  Met: "Đã hoàn thành",
  Paused: "Tạm dừng",
  NotConfigured: "Chưa cấu hình",
})[state];

export const slaEventTypeLabel = (type: TicketSlaEventType): string => ({
  SLA_STARTED: "Bắt đầu tính SLA",
  SLA_NOT_CONFIGURED: "Chưa cấu hình SLA",
  FIRST_RESPONSE_RECORDED: "Đã ghi nhận phản hồi đầu tiên",
  ONSITE_RECORDED: "Đã ghi nhận đến hiện trường",
  WORKAROUND_RECORDED: "Đã ghi nhận giải pháp tạm thời",
  TICKET_RESOLVED: "Đã xử lý xong Ticket",
  TICKET_CLOSED: "Đã đóng Ticket",
  TICKET_REOPENED: "Đã mở lại Ticket",
  TICKET_CANCELLED: "Đã hủy Ticket",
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
