import { toSharePointDateOnly } from "@core/helper/dateHelper";

import type {
  IRmaCaseCreateRecord,
  IRmaCasePatch,
  IRmaEventCreateRecord,
  RmaEventPersistenceState,
} from "../../domain/RmaTypes";

const has = (value: object, key: string): boolean => Object.prototype.hasOwnProperty.call(value, key);
const nullableText = (value: string | undefined): string | null => value && value.trim() ? value.trim() : null;

export const serializeRmaCaseCreate = (input: IRmaCaseCreateRecord): Record<string, unknown> => {
  const payload: Record<string, unknown> = {
    Title: input.code,
    TicketIdId: input.ticketId,
    CustomerIdId: input.customerId,
    ProjectIdId: input.projectId,
    OldDeviceIdId: input.oldDeviceId,
    OldSerialSnapshot: input.oldSerialSnapshot,
    OwnerIdId: input.ownerId,
    VendorIdId: input.vendorId,
    RmaCreatedAt: toSharePointDateOnly(input.rmaCreatedAt),
    OutcomeType: input.outcomeType,
    Status: input.status,
    ActiveDeviceKey: input.activeDeviceKey || null,
    OpenOperationKey: input.openOperationKey,
    ConsistencyState: input.consistencyState,
  };
  if (input.newDeviceId) payload.NewDeviceIdId = input.newDeviceId;
  if (input.vendorSrNumber) payload.VendorSrNumber = input.vendorSrNumber;
  if (input.vendorRmaNumber) payload.VendorRmaNumber = input.vendorRmaNumber;
  if (input.newSerialCandidate) payload.NewSerialCandidate = input.newSerialCandidate;
  if (input.notes) payload.Notes = input.notes;
  return payload;
};

export const serializeRmaCasePatch = (patch: IRmaCasePatch): Record<string, unknown> => {
  const payload: Record<string, unknown> = {};
  const textFields: Array<[keyof IRmaCasePatch, string]> = [
    ["vendorSrNumber", "VendorSrNumber"], ["vendorRmaNumber", "VendorRmaNumber"],
    ["oldSerialSnapshot", "OldSerialSnapshot"],
    ["newSerialCandidate", "NewSerialCandidate"], ["vendorRejectedReason", "VendorRejectedReason"],
    ["cancelledReason", "CancelledReason"], ["notes", "Notes"],
    ["activeDeviceKey", "ActiveDeviceKey"], ["pendingOperationKey", "PendingOperationKey"],
    ["lastErrorCode", "LastErrorCode"],
  ];
  textFields.forEach(([key, field]) => {
    if (has(patch, key as string)) payload[field] = nullableText(patch[key] as string | undefined);
  });
  const scalarFields: Array<[keyof IRmaCasePatch, string]> = [
    ["ownerId", "OwnerIdId"], ["vendorId", "VendorIdId"], ["newDeviceId", "NewDeviceIdId"],
    ["oldDeviceId", "OldDeviceIdId"], ["outcomeType", "OutcomeType"], ["status", "Status"],
    ["consistencyState", "ConsistencyState"],
  ];
  scalarFields.forEach(([key, field]) => {
    if (has(patch, key as string)) payload[field] = patch[key] ?? null;
  });
  const dateOnlyFields: Array<[keyof IRmaCasePatch, string]> = [
    ["rmaCreatedAt", "RmaCreatedAt"], ["submittedToVendorAt", "SubmittedToVendorAt"],
    ["vendorProcessingAt", "VendorProcessingAt"], ["goodDeviceReceivedAt", "GoodDeviceReceivedAt"],
    ["customerInstalledAt", "CustomerInstalledAt"],
    ["defectiveDeviceReceivedAt", "DefectiveDeviceReceivedAt"],
    ["defectiveDeviceReturnedAt", "DefectiveDeviceReturnedAt"],
  ];
  dateOnlyFields.forEach(([key, field]) => {
    if (has(patch, key as string)) payload[field] = toSharePointDateOnly(patch[key] as string | undefined);
  });
  const dateTimeFields: Array<[keyof IRmaCasePatch, string]> = [
    ["vendorRejectedAt", "VendorRejectedAt"], ["cancelledAt", "CancelledAt"], ["closedAt", "ClosedAt"],
  ];
  dateTimeFields.forEach(([key, field]) => {
    if (has(patch, key as string)) payload[field] = patch[key] || null;
  });
  return payload;
};

export const serializeRmaEventCreate = (input: IRmaEventCreateRecord): Record<string, unknown> => ({
  Title: input.code,
  RmaCaseIdId: input.rmaCaseId,
  TicketIdId: input.ticketId,
  EventType: input.eventType,
  StatusBefore: input.statusBefore || null,
  StatusAfter: input.statusAfter || null,
  ActorIdId: input.actorId || null,
  ActorEmailSnapshot: input.actorEmailSnapshot,
  ActorDisplayNameSnapshot: input.actorDisplayNameSnapshot,
  OccurredAt: input.occurredAt,
  Reason: input.reason || null,
  ChangesJson: input.changesJson || null,
  EvidenceJson: input.evidenceJson || null,
  OperationKey: input.operationKey,
  PersistenceState: input.persistenceState,
  AttemptCount: input.attemptCount,
  LastErrorCode: input.lastErrorCode || null,
});

export const serializeRmaEventStatePatch = (
  persistenceState: RmaEventPersistenceState,
  attemptCount: number,
  lastErrorCode?: string,
): Record<string, unknown> => ({
  PersistenceState: persistenceState,
  AttemptCount: attemptCount,
  LastErrorCode: lastErrorCode || null,
});
