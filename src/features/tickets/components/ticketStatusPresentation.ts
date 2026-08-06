export type TicketStatusTone =
  | "neutral"
  | "info"
  | "primary"
  | "warning"
  | "success"
  | "danger"
  | "purple"
  | "closed";

interface ITicketStatusPresentation {
  readonly label: string;
  readonly tone: TicketStatusTone;
}

const STATUS_PRESENTATION: Readonly<Record<string, ITicketStatusPresentation>> = {
  New: { label: "Mới", tone: "neutral" },
  Triage: { label: "Đã phân loại", tone: "purple" },
  Triaged: { label: "Đã phân loại", tone: "purple" },
  Assigned: { label: "Đã phân công", tone: "info" },
  InProgress: { label: "Đang xử lý", tone: "primary" },
  "In Progress": { label: "Đang xử lý", tone: "primary" },
  Waiting: { label: "Đang chờ", tone: "warning" },
  PendingCustomer: { label: "Chờ khách hàng", tone: "warning" },
  PendingVendor: { label: "Chờ nhà cung cấp", tone: "warning" },
  PendingChange: { label: "Chờ thay đổi", tone: "warning" },
  Resolved: { label: "Đã xử lý", tone: "success" },
  PendingApproval: { label: "Chờ phê duyệt", tone: "purple" },
  Closed: { label: "Đã đóng", tone: "closed" },
  Cancelled: { label: "Đã hủy", tone: "danger" },
};

const WAITING_REASON_LABELS: Readonly<Record<string, string>> = {
  Customer: "Chờ khách hàng",
  Vendor: "Chờ nhà cung cấp",
  ApprovedHold: "Tạm dừng đã được phê duyệt",
  InternalBlocker: "Trở ngại nội bộ",
};

export const getTicketStatusPresentation = (
  status: string | undefined | null,
): ITicketStatusPresentation => {
  if (!status) return STATUS_PRESENTATION.New;
  return STATUS_PRESENTATION[status] || { label: status, tone: "neutral" };
};

export const getTicketStatusLabel = (status: string | undefined | null): string =>
  getTicketStatusPresentation(status).label;

export const getWaitingReasonLabel = (reason: string): string =>
  WAITING_REASON_LABELS[reason] || reason;
