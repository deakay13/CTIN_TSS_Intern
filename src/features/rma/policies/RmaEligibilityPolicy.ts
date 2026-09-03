import type { RmaErrorCode } from "../domain/RmaErrors";

export const RMA_ELIGIBLE_TICKET_STATUSES = [
  "Assigned",
  "InProgress",
  "Waiting",
  "Resolved",
  "PendingApproval",
] as const;

export const RMA_TERMINAL_TICKET_STATUSES = ["Closed", "Cancelled"] as const;

export interface IRmaEligibilityInput {
  readonly ticketStatus: string;
  readonly ticketCustomerId?: number;
  readonly ticketProjectId?: number;
  readonly selectedDeviceId?: number;
  readonly selectedDeviceProjectIds: readonly number[];
  readonly selectedDeviceSerial?: string;
  readonly activeRmaCaseId?: number;
}

export type RmaEligibilityResult =
  | { readonly eligible: true }
  | {
      readonly eligible: false;
      readonly disabledReason: RmaErrorCode;
      readonly existingRmaCaseId?: number;
    };

export const evaluateRmaEligibility = (input: IRmaEligibilityInput): RmaEligibilityResult => {
  if (RMA_ELIGIBLE_TICKET_STATUSES.indexOf(input.ticketStatus as typeof RMA_ELIGIBLE_TICKET_STATUSES[number]) < 0) {
    const isTerminal = RMA_TERMINAL_TICKET_STATUSES.indexOf(
      input.ticketStatus as typeof RMA_TERMINAL_TICKET_STATUSES[number],
    ) >= 0;
    return {
      eligible: false,
      disabledReason: isTerminal ? "RMA_TICKET_TERMINAL" : "RMA_TICKET_NOT_IN_PROGRESS",
    };
  }
  if (!input.ticketCustomerId || !input.ticketProjectId) {
    return { eligible: false, disabledReason: "RMA_TICKET_SCOPE_INCOMPLETE" };
  }
  if (!input.selectedDeviceId || input.selectedDeviceProjectIds.indexOf(input.ticketProjectId) < 0) {
    return { eligible: false, disabledReason: "RMA_DEVICE_PROJECT_MISMATCH" };
  }
  if (!input.selectedDeviceSerial || !input.selectedDeviceSerial.trim()) {
    return { eligible: false, disabledReason: "RMA_REQUIRED_FIELD_MISSING" };
  }
  if (input.activeRmaCaseId) {
    return {
      eligible: false,
      disabledReason: "RMA_ACTIVE_CASE_EXISTS",
      existingRmaCaseId: input.activeRmaCaseId,
    };
  }
  return { eligible: true };
};
