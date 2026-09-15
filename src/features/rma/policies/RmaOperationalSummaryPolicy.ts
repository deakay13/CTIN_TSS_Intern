import type { IRmaCaseListItem } from "../domain/RmaTypes";

export interface IRmaOperationalSummary {
  readonly total: number;
  readonly vendorProcessing: number;
  readonly awaitingInstallation: number;
  readonly overdue: number;
}

const TERMINAL_STATUSES = ["Closed", "VendorRejected", "Cancelled"] as const;
const VENDOR_PROCESSING_STATUSES = ["SubmittedToVendor", "VendorProcessing"] as const;
const OVERDUE_AFTER_DAYS = 15;
const DAY_IN_MS = 24 * 60 * 60 * 1000;

const dayStart = (value: Date): number => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();

export const getRmaSubmittedDays = (item: IRmaCaseListItem, now: Date = new Date()): number | undefined => {
  if (!item.submittedToVendorAt || (TERMINAL_STATUSES as readonly string[]).indexOf(item.status) >= 0) {
    return undefined;
  }
  const submitted = new Date(`${item.submittedToVendorAt.slice(0, 10)}T00:00:00`);
  if (isNaN(submitted.getTime())) return undefined;
  return Math.max(0, Math.floor((dayStart(now) - submitted.getTime()) / DAY_IN_MS));
};

export const buildRmaOperationalSummary = (
  items: readonly IRmaCaseListItem[],
  now: Date = new Date(),
): IRmaOperationalSummary => ({
  total: items.length,
  vendorProcessing: items.filter((item) => (VENDOR_PROCESSING_STATUSES as readonly string[]).indexOf(item.status) >= 0).length,
  awaitingInstallation: items.filter((item) => item.status === "GoodDeviceReceived").length,
  overdue: items.filter((item) => (getRmaSubmittedDays(item, now) || 0) >= OVERDUE_AFTER_DAYS).length,
});

export const isRmaOverdue = (item: IRmaCaseListItem, now: Date = new Date()): boolean => (getRmaSubmittedDays(item, now) || 0) >= OVERDUE_AFTER_DAYS;
