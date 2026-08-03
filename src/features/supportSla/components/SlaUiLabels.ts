import type { TicketSlaLifecycleState } from "../models/ITicketSlaLifecycle";

export const slaStateLabel = (
  state: TicketSlaLifecycleState,
): string => ({
  NotStarted: "Chưa bắt đầu",
  OnTrack: "Đúng hạn",
  Warning: "Cảnh báo",
  AtRisk: "Có rủi ro",
  Breached: "Vi phạm",
  Met: "Đạt SLA",
  Paused: "Tạm dừng",
  NotConfigured: "Chưa cấu hình",
})[state];
