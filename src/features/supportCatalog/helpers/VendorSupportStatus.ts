export type VendorSupportStatus =
  | "SERVICE NOT PURCHASED"
  | "EXPIRED"
  | "WARNING"
  | "ACTIVE";

export interface IVendorSupportStatusPresentation {
  label: string;
  color: string;
  backgroundColor: string;
}

const DAY_IN_MS = 24 * 60 * 60 * 1000;

const STATUS_PRESENTATIONS: Record<VendorSupportStatus, IVendorSupportStatusPresentation> = {
  "SERVICE NOT PURCHASED": {
    label: "Chưa mua dịch vụ",
    color: "#605e5c",
    backgroundColor: "#f3f2f1",
  },
  EXPIRED: {
    label: "Đã hết hạn",
    color: "#a80000",
    backgroundColor: "#fde7e9",
  },
  WARNING: {
    label: "Sắp hết hạn",
    color: "#8a6100",
    backgroundColor: "#fff4ce",
  },
  ACTIVE: {
    label: "Đang hiệu lực",
    color: "#107c41",
    backgroundColor: "#dff6dd",
  },
};

const toLocalDateValue = (date: Date): number =>
  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());

/**
 * Mirrors the company Excel rule exactly:
 * IFS(M2="", "SERVICE NOT PURCHASED", M2-TODAY()<=0,"EXPIRED",
 *     M2-TODAY()<=45,"WARNING", M2-TODAY()>45,"ACTIVE")
 */
export const getVendorSupportStatus = (
  supportEndAt?: Date,
  today: Date = new Date(),
): VendorSupportStatus => {
  if (!supportEndAt) return "SERVICE NOT PURCHASED";

  const remainingDays = Math.round(
    (toLocalDateValue(supportEndAt) - toLocalDateValue(today)) / DAY_IN_MS,
  );
  if (remainingDays <= 0) return "EXPIRED";
  if (remainingDays <= 45) return "WARNING";
  return "ACTIVE";
};

export const getVendorSupportStatusPresentation = (
  status: VendorSupportStatus,
): IVendorSupportStatusPresentation => STATUS_PRESENTATIONS[status];
