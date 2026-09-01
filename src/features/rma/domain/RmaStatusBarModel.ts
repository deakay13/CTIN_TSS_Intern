import type { RmaOutcome, RmaStatus } from "./RmaTypes";

export type RmaStatusStepState = "completed" | "current" | "pending" | "terminal";

export interface IRmaStatusBarSource {
  readonly status: RmaStatus;
  readonly outcomeType: RmaOutcome;
  readonly rmaCreatedAt?: string;
  readonly submittedToVendorAt?: string;
  readonly vendorProcessingAt?: string;
  readonly goodDeviceReceivedAt?: string;
  readonly customerInstalledAt?: string;
  readonly defectiveDeviceReceivedAt?: string;
  readonly defectiveDeviceReturnedAt?: string;
  readonly closedAt?: string;
  readonly vendorRejectedAt?: string;
  readonly vendorRejectedReason?: string;
  readonly cancelledAt?: string;
  readonly cancelledReason?: string;
}

export interface IRmaStatusBarStep {
  readonly key: string;
  readonly label: string;
  readonly iconName: string;
  readonly state: RmaStatusStepState;
  readonly date?: string;
  readonly reason?: string;
}

export interface IRmaStatusBarModel {
  readonly source: IRmaStatusBarSource;
  readonly steps: readonly IRmaStatusBarStep[];
  readonly terminal?: IRmaStatusBarStep;
}

interface IStepDefinition {
  readonly key: string;
  readonly label: string;
  readonly iconName: string;
  readonly status: RmaStatus;
  readonly dateKey?: keyof IRmaStatusBarSource;
}

const BASE_STEPS: readonly IStepDefinition[] = [
  { key: "Draft", label: "Đang tạo", iconName: "Edit", status: "Draft", dateKey: "rmaCreatedAt" },
  { key: "SubmittedToVendor", label: "Đã gửi hãng", iconName: "Send", status: "SubmittedToVendor", dateKey: "submittedToVendorAt" },
  { key: "VendorProcessing", label: "Hãng đang xử lý", iconName: "Processing", status: "VendorProcessing", dateKey: "vendorProcessingAt" },
];

const branchSteps = (outcome: RmaOutcome): readonly IStepDefinition[] => {
  if (outcome === "Pending") {
    return BASE_STEPS.concat([
      { key: "AwaitingOutcome", label: "Chờ xác định sửa/đổi", iconName: "Help", status: "GoodDeviceReceived" },
    ]);
  }
  if (outcome === "Repair") {
    return BASE_STEPS.concat([
      { key: "GoodDeviceReceived", label: "Đã nhận thiết bị sửa", iconName: "ProductRelease", status: "GoodDeviceReceived", dateKey: "goodDeviceReceivedAt" },
      { key: "InstallationVerified", label: "Đã lắp đặt/kiểm tra", iconName: "Installation", status: "InstalledAndVerified", dateKey: "customerInstalledAt" },
      { key: "Closed", label: "Hoàn tất", iconName: "Completed", status: "Closed", dateKey: "closedAt" },
    ]);
  }
  return BASE_STEPS.concat([
    { key: "GoodDeviceReceived", label: "Đã nhận thiết bị mới", iconName: "ProductRelease", status: "GoodDeviceReceived", dateKey: "goodDeviceReceivedAt" },
    { key: "InstalledAndVerified", label: "Đã lắp đặt/kiểm tra", iconName: "Installation", status: "InstalledAndVerified", dateKey: "customerInstalledAt" },
    { key: "DefectiveDeviceReceived", label: "Đã nhập kho hàng lỗi", iconName: "Archive", status: "DefectiveDeviceReceived", dateKey: "defectiveDeviceReceivedAt" },
    { key: "Closed", label: "Hoàn tất", iconName: "Completed", status: "Closed", dateKey: "closedAt" },
  ]);
};

const terminalStatuses: readonly RmaStatus[] = ["VendorRejected", "Cancelled"];

export const buildRmaStatusBarModel = (source: IRmaStatusBarSource): IRmaStatusBarModel => {
  const definitions = branchSteps(source.outcomeType);
  const isTerminal = terminalStatuses.indexOf(source.status) >= 0;
  const currentIndex = definitions.findIndex((step) => step.status === source.status);
  const lastDatedIndex = definitions.reduce((result, step, index) => {
    const value = step.dateKey ? source[step.dateKey] : undefined;
    return typeof value === "string" && value ? index : result;
  }, 0);
  const effectiveCurrentIndex = currentIndex >= 0 ? currentIndex : lastDatedIndex;

  const steps = definitions.map((definition, index): IRmaStatusBarStep => {
    let state: RmaStatusStepState;
    if (source.status === "Closed") state = "completed";
    else if (isTerminal) state = index <= lastDatedIndex ? "completed" : "pending";
    else if (index < effectiveCurrentIndex) state = "completed";
    else if (index === effectiveCurrentIndex) state = "current";
    else state = "pending";

    const date = definition.dateKey ? source[definition.dateKey] : undefined;
    return {
      key: definition.key,
      label: definition.label,
      iconName: definition.iconName,
      state,
      date: typeof date === "string" ? date : undefined,
    };
  });

  const terminal = source.status === "VendorRejected"
    ? {
        key: "VendorRejected",
        label: "Hãng từ chối",
        iconName: "Blocked",
        state: "terminal" as const,
        date: source.vendorRejectedAt,
        reason: source.vendorRejectedReason,
      }
    : source.status === "Cancelled"
      ? {
          key: "Cancelled",
          label: "CTIN hủy",
          iconName: "Cancel",
          state: "terminal" as const,
          date: source.cancelledAt,
          reason: source.cancelledReason,
        }
      : undefined;

  return { source, steps, terminal };
};
