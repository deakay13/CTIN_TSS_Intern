import { RmaDomainError } from "../domain/RmaErrors";
import type { RmaOutcome, RmaStatus } from "../domain/RmaTypes";

export interface IRmaMilestoneInput {
  readonly outcome: RmaOutcome;
  readonly oldSerial: string;
  readonly newSerial?: string;
  readonly rmaCreatedAt: string;
  readonly submittedToVendorAt?: string;
  readonly vendorProcessingAt?: string;
  readonly goodDeviceReceivedAt?: string;
  readonly customerInstalledAt?: string;
  readonly defectiveDeviceReceivedAt?: string;
  readonly defectiveDeviceReturnedAt?: string;
  readonly vendorRejectedAt?: string;
  readonly cancelledAt?: string;
  readonly closedAt?: string;
}

const normalizeSerial = (value?: string): string => (value || "").trim().toUpperCase();

export const assertRmaMilestones = (input: IRmaMilestoneInput, today: string): void => {
  const chronology = [
    input.rmaCreatedAt,
    input.submittedToVendorAt,
    input.vendorProcessingAt,
    input.goodDeviceReceivedAt,
    input.customerInstalledAt,
    input.defectiveDeviceReceivedAt,
    input.defectiveDeviceReturnedAt,
  ];
  const allDates = chronology.concat([input.vendorRejectedAt, input.cancelledAt, input.closedAt]);
  allDates.filter((value): value is string => Boolean(value)).forEach((value) => {
    if (value.slice(0, 10) > today) {
      throw new RmaDomainError(
        "RMA_FUTURE_DATE_NOT_ALLOWED",
        "Mốc thời gian RMA không được nằm trong tương lai.",
        { date: value.slice(0, 10) },
      );
    }
  });

  let previous: string | undefined;
  chronology.forEach((value) => {
    if (!value) return;
    const current = value.slice(0, 10);
    if (previous && current < previous) {
      throw new RmaDomainError("RMA_INVALID_DATE_ORDER", "Các mốc RMA phải theo thứ tự không giảm.");
    }
    previous = current;
  });

  const oldSerial = normalizeSerial(input.oldSerial);
  const newSerial = normalizeSerial(input.newSerial);
  if (input.outcome === "Repair" && newSerial && newSerial !== oldSerial) {
    throw new RmaDomainError(
      "RMA_REPAIR_NEW_SERIAL_NOT_ALLOWED",
      "RMA sửa chữa không được thay đổi số serial.",
    );
  }
  if (input.outcome === "Replacement" && input.goodDeviceReceivedAt && !newSerial) {
    throw new RmaDomainError(
      "RMA_REPLACEMENT_NEW_SERIAL_REQUIRED",
      "Cần nhập số serial mới khi nhận thiết bị thay thế.",
    );
  }
};

export const assertRmaBackfill = (input: {
  readonly targetStatus: RmaStatus;
  readonly canCorrect: boolean;
  readonly reason?: string;
}): void => {
  if (input.targetStatus === "Draft") return;
  if (!input.canCorrect) {
    throw new RmaDomainError("RMA_PERMISSION_DENIED", "Không có quyền nhập bù tiến độ RMA.");
  }
  if (!input.reason || !input.reason.trim()) {
    throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", "Cần nhập lý do khi nhập bù tiến độ RMA.");
  }
};
