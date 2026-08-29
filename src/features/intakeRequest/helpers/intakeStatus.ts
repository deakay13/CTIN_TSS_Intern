import type { IIntakeRequest } from "../models/IIntakeRequest";

const TERMINAL_STATUSES = new Set<IIntakeRequest["status"]>([
  "Rejected",
  "Duplicate",
  "Completed",
  "Archived",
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
  if (isActionableIntake(item)) return "Đã xác nhận";
  if (item.status === "Rejected") return "Từ chối";
  if (item.status === "Duplicate") return "Trùng lặp";
  if (item.status === "Completed") return "Hoàn tất";
  if (item.status === "Archived") return "Lưu trữ";
  return item.status;
};
