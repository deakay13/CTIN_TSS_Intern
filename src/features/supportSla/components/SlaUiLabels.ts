import type { TicketSlaLifecycleState } from "../models/ITicketSlaLifecycle";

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
