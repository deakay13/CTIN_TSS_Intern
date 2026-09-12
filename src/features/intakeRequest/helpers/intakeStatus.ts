import type { IIntakeRequest } from "../models/IIntakeRequest";

const TERMINAL_STATUSES = new Set<IIntakeRequest["status"]>([
  "Rejected",
  "Duplicate",
  "Completed",
  "Archived",
  // INT-EMAIL-02: NeedsReview and Routed are not actionable via the standard
  // confirm/convert workflow; they have their own review/routing paths.
  "NeedsReview",
  "Routed",
]);

const hasReferenceValue = (value?: number | string): boolean => {
  if (value === undefined || value === null) return false;
  const text = String(value).trim();
  if (!text) return false;
  const numeric = Number(text);
  return Number.isNaN(numeric) ? true : numeric > 0;
};
export const hasCreatedTicket = (
  item: Pick<IIntakeRequest, "confirmedTicketId" | "convertedTicketId">,
): boolean => (
  hasReferenceValue(item.confirmedTicketId) || hasReferenceValue(item.convertedTicketId)
);

export const isActionableIntake = (
  item: Pick<IIntakeRequest, "status" | "confirmedTicketId" | "convertedTicketId">,
): boolean => !TERMINAL_STATUSES.has(item.status) && !hasCreatedTicket(item);

export const getIntakeStatusLabel = (item: Pick<IIntakeRequest, "status" | "confirmedTicketId" | "convertedTicketId">): string => {
  if (hasCreatedTicket(item)) return "Đã tạo Ticket";
  if (item.status === "NeedsReview") return "Chờ xem xét";
  if (item.status === "Routed") return "Đã chuyển Ticket";
  if (isActionableIntake(item)) return "Đã xác nhận";
  if (item.status === "Rejected") return "Từ chối";
  if (item.status === "Duplicate") return "Trùng lặp";
  if (item.status === "Completed") return "Hoàn tất";
  if (item.status === "Archived") return "Lưu trữ";
  return item.status;
};

export const INTAKE_REJECTION_REASONS: Readonly<Record<string, string>> = {
  // Báo trùng lặp (Duplicate)
  CungKhachHang: "Yêu cầu bị gửi trùng lặp từ cùng một khách hàng",
  CungThietBi: "Sự cố bị ghi nhận trùng trên cùng một thiết bị/tài sản",
  KenhKieuChong: "Gửi trùng từ nhiều kênh tiếp nhận (Email + Hotline)",
  // Từ chối (Reject)
  SpamQuangCao: "Email rác / Quảng cáo không liên quan",
  SaiBoPhan: "Nội dung không thuộc phạm vi hỗ trợ của CTIN TSS",
  KhachHangHuy: "Khách hàng thông báo tự xử lý / Yêu cầu hủy",
  SaiThongTin: "Thông tin liên hệ hoặc thiết bị không chính xác",
  Khac: "Lý do khác",
};

export const getIntakeRejectionReasonLabel = (reason?: string): string => {
  if (!reason) return "";
  const cleaned = reason.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  return INTAKE_REJECTION_REASONS[cleaned] || cleaned;
};
