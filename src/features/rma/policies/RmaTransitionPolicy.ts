import { RmaDomainError } from "../domain/RmaErrors";
import type { RmaOutcome, RmaStatus } from "../domain/RmaTypes";

export interface IRmaTransitionInput {
  readonly from: RmaStatus;
  readonly to: RmaStatus;
  readonly outcome: RmaOutcome;
  readonly defectiveDeviceReturnedAt?: string;
}

const COMMON_TRANSITIONS: Readonly<Partial<Record<RmaStatus, readonly RmaStatus[]>>> = {
  Draft: ["SubmittedToVendor", "Cancelled"],
  SubmittedToVendor: ["VendorProcessing", "VendorRejected", "Cancelled"],
  VendorProcessing: ["GoodDeviceReceived", "VendorRejected", "Cancelled"],
};

export const getAllowedRmaTransitions = (status: RmaStatus, outcome: RmaOutcome): readonly RmaStatus[] => {
  const common = COMMON_TRANSITIONS[status];
  if (common) return common;
  if (status === "GoodDeviceReceived") {
    if (outcome === "Repair") return ["Closed"];
    if (outcome === "Replacement") return ["InstalledAndVerified"];
  }
  if (status === "InstalledAndVerified" && outcome === "Replacement") return ["DefectiveDeviceReceived"];
  if (status === "DefectiveDeviceReceived" && outcome === "Replacement") return ["Closed"];
  return [];
};

export const assertRmaTransition = (input: IRmaTransitionInput): void => {
  if (getAllowedRmaTransitions(input.from, input.outcome).indexOf(input.to) < 0) {
    throw new RmaDomainError(
      "RMA_INVALID_TRANSITION",
      `Không thể chuyển RMA từ ${input.from} sang ${input.to}.`,
      { from: input.from, to: input.to },
    );
  }
  if (
    input.outcome === "Replacement" &&
    input.from === "DefectiveDeviceReceived" &&
    input.to === "Closed" &&
    !input.defectiveDeviceReturnedAt
  ) {
    throw new RmaDomainError(
      "RMA_REQUIRED_FIELD_MISSING",
      "Cần có ngày trả thiết bị lỗi cho hãng trước khi hoàn tất RMA.",
    );
  }
};

export const getAllowedReopenTargets = (
  status: RmaStatus,
  outcome: RmaOutcome,
  lastNonTerminalStatus?: RmaStatus,
): readonly RmaStatus[] => {
  if (status === "VendorRejected" || status === "Cancelled") {
    return lastNonTerminalStatus && ["Draft", "SubmittedToVendor", "VendorProcessing"].indexOf(lastNonTerminalStatus) >= 0
      ? [lastNonTerminalStatus]
      : [];
  }
  if (status === "Closed" && outcome === "Repair") return ["GoodDeviceReceived"];
  if (status === "Closed" && outcome === "Replacement") {
    return ["InstalledAndVerified", "DefectiveDeviceReceived"];
  }
  return [];
};
