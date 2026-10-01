import { RmaDomainError } from "./RmaErrors";
import type { IRmaCase, RmaEventType, RmaOutcome, RmaStatus } from "./RmaTypes";
import type { RmaErrorCode } from "./RmaErrors";

export interface IRmaActor {
  readonly email: string;
  readonly displayName: string;
  readonly employeeId?: number;
}

export interface IRmaCreateCommand {
  readonly actor: IRmaActor;
  readonly ticketId: number;
  readonly oldDeviceId: number;
  readonly ownerId: number;
  readonly vendorId: number;
  readonly rmaCreatedAt: string;
  readonly outcomeType: RmaOutcome;
  readonly openOperationKey: string;
  readonly vendorSrNumber?: string;
  readonly vendorRmaNumber?: string;
  readonly newSerialCandidate?: string;
  readonly notes?: string;
}

export const RMA_BULK_CREATE_LIMIT = 25;

export interface IRmaBulkCreateItem {
  readonly oldDeviceId: number;
  readonly vendorId: number;
  readonly openOperationKey: string;
  readonly vendorSrNumber?: string;
  readonly vendorRmaNumber?: string;
}

export interface IRmaBulkCreateCommand {
  readonly actor: IRmaActor;
  readonly ticketId: number;
  readonly ownerId: number;
  readonly rmaCreatedAt: string;
  readonly outcomeType: RmaOutcome;
  readonly notes?: string;
  readonly items: readonly IRmaBulkCreateItem[];
}

export type RmaBulkCreateItemResult =
  | { readonly deviceId: number; readonly kind: "created" | "already-created"; readonly rmaCase: IRmaCase }
  | { readonly deviceId: number; readonly kind: "failed"; readonly errorCode: RmaErrorCode; readonly message: string };

export interface IRmaBulkCreateResult {
  readonly items: readonly RmaBulkCreateItemResult[];
  readonly createdCount: number;
  readonly failedCount: number;
}

export interface IRmaUpdateCommand {
  readonly actor: IRmaActor;
  readonly rmaCaseId: number;
  readonly expectedVersion: string;
  readonly operationKey: string;
  readonly vendorSrNumber?: string;
  readonly vendorRmaNumber?: string;
  readonly notes?: string;
}

export interface IRmaAssignCommand {
  readonly actor: IRmaActor;
  readonly rmaCaseId: number;
  readonly ownerId: number;
  readonly expectedVersion: string;
  readonly operationKey: string;
  readonly reason?: string;
}

export interface IRmaTransitionCommand {
  readonly actor: IRmaActor;
  readonly rmaCaseId: number;
  readonly expectedVersion: string;
  readonly operationKey: string;
  readonly targetStatus: RmaStatus;
  readonly occurredAt: string;
  readonly reason?: string;
  readonly outcomeType?: RmaOutcome;
  readonly newSerialCandidate?: string;
  readonly communicationReferenceKeys?: readonly string[];
}

export const buildActiveDeviceKey = (deviceId: number): string => `DEVICE:${deviceId}`;
export const buildReplacementKey = (rmaId: number): string => `RMA:${rmaId}`;
export const buildEventOperationKey = (rootOperationKey: string, eventType: RmaEventType): string =>
  `${rootOperationKey}:${eventType}`;

export const buildRmaCode = (date: string, openOperationKey: string): string => {
  const compact = openOperationKey.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase();
  if (compact.length < 8) {
    throw new RmaDomainError(
      "RMA_REQUIRED_FIELD_MISSING",
      "Khóa thao tác RMA phải có ít nhất tám ký tự chữ hoặc số.",
    );
  }
  return `RMA-${date.replace(/-/g, "")}-${compact}`;
};
