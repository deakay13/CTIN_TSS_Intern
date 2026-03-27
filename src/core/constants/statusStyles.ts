export interface IStatusColor {
  bg: string;
  color: string;
  border: string;
}

export const STATUS_LABELS: Record<string, string> = {
  Draft: "Nháp",
  Submitted: "Đã gửi",
  PendingBUApproval: "Chờ LĐBU Phê Duyệt",
  PendingBODApproval: "Chờ TGĐ/PTGĐ Phê Duyệt",
  Approved: "Đã Phê Duyệt",
  Rejected: "Đã Từ Chối",
};

export const STATUS_COLORS: Record<string, IStatusColor> = {
  Draft: { bg: "#f3f4f6", color: "#4b5563", border: "#d1d5db" },
  Submitted: { bg: "#e0e7ff", color: "#3730a3", border: "#a5b4fc" },
  PendingBUApproval: { bg: "#fef9c3", color: "#854d0e", border: "#fde047" },
  PendingBODApproval: { bg: "#ffedd5", color: "#9a3412", border: "#fdba74" },
  Approved: { bg: "#dcfce7", color: "#166534", border: "#86efac" },
  Rejected: { bg: "#fee2e2", color: "#991b1b", border: "#fca5a5" },
};

export const DEFAULT_STATUS_COLOR: IStatusColor = {
  bg: "#f3f4f6",
  color: "#4b5563",
  border: "#d1d5db",
};
