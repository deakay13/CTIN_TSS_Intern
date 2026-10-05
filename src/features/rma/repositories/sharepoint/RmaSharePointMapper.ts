import { formatSharePointDateToISO } from "@core/helper/dateHelper";
import { getEmployeeDisplayName } from "@core/helper/employeeHelper";

import { RmaDomainError } from "../../domain/RmaErrors";
import {
  RMA_CONSISTENCY_STATES,
  RMA_EVENT_PERSISTENCE_STATES,
  RMA_EVENT_TYPES,
  RMA_OUTCOMES,
  RMA_STATUSES,
  type IRmaCase,
  type IRmaEvent,
  type RmaConsistencyState,
  type RmaEventPersistenceState,
  type RmaEventType,
  type RmaOutcome,
  type RmaStatus,
} from "../../domain/RmaTypes";

type Row = Record<string, any>;

const numberValue = (value: unknown): number | undefined => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
};

const lookupId = (row: Row, field: string): number | undefined =>
  numberValue(row[field]?.Id ?? row[`${field}Id`]);

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

const requiredText = (row: Row, field: string): string => {
  const value = text(row[field]);
  if (!value) throw mappingError(field);
  return value;
};

const requiredId = (row: Row, field: string): number => {
  const value = field === "Id" ? numberValue(row.Id) : lookupId(row, field);
  if (!value) throw mappingError(field);
  return value;
};

const mappingError = (field: string): RmaDomainError =>
  new RmaDomainError("RMA_OPERATION_FAILED", `Dữ liệu RMA thiếu trường bắt buộc ${field}.`, { field });

const enumValue = <T extends string>(value: unknown, allowed: readonly T[], field: string): T => {
  if (typeof value === "string" && allowed.indexOf(value as T) >= 0) return value as T;
  throw mappingError(field);
};

export const extractRmaVersion = (row: Row): string => {
  const value = text(row["@odata.etag"]) || text(row.__metadata?.etag) || text(row.OData__UIVersionString);
  if (!value) throw mappingError("ETag");
  return value;
};

export const mapRmaCase = (row: Row): IRmaCase => ({
  id: requiredId(row, "Id"),
  code: requiredText(row, "Title"),
  ticketId: requiredId(row, "TicketId"),
  ticketCode: text(row.TicketId?.TicketCode),
  customerId: requiredId(row, "CustomerId"),
  customerCode: text(row.CustomerId?.CustomerCode),
  customerName: text(row.CustomerId?.CustomerName),
  projectId: requiredId(row, "ProjectId"),
  projectCode: text(row.ProjectId?.ProjectCode),
  projectName: text(row.ProjectId?.ProjectName),
  oldDeviceId: requiredId(row, "OldDeviceId"),
  oldDeviceCode: text(row.OldDeviceId?.DeviceCode),
  oldDeviceName: text(row.OldDeviceId?.DeviceName),
  oldSerialSnapshot: requiredText(row, "OldSerialSnapshot"),
  ownerId: requiredId(row, "OwnerId"),
  ownerName: getEmployeeDisplayName(row.OwnerId) || undefined,
  ownerEmail: text(row.OwnerId?.Email),
  vendorId: requiredId(row, "VendorId"),
  vendorCode: text(row.VendorId?.VendorID),
  vendorName: text(row.VendorId?.VendorName),
  vendorSrNumber: text(row.VendorSrNumber),
  vendorRmaNumber: text(row.VendorRmaNumber),
  rmaCreatedAt: formatSharePointDateToISO(row.RmaCreatedAt) || requiredText(row, "RmaCreatedAt").slice(0, 10),
  submittedToVendorAt: formatSharePointDateToISO(row.SubmittedToVendorAt),
  vendorProcessingAt: formatSharePointDateToISO(row.VendorProcessingAt),
  outcomeType: enumValue<RmaOutcome>(row.OutcomeType, RMA_OUTCOMES, "OutcomeType"),
  status: enumValue<RmaStatus>(row.Status, RMA_STATUSES, "Status"),
  goodDeviceReceivedAt: formatSharePointDateToISO(row.GoodDeviceReceivedAt),
  newSerialCandidate: text(row.NewSerialCandidate),
  newDeviceId: lookupId(row, "NewDeviceId"),
  newDeviceCode: text(row.NewDeviceId?.DeviceCode),
  newDeviceName: text(row.NewDeviceId?.DeviceName),
  customerInstalledAt: formatSharePointDateToISO(row.CustomerInstalledAt),
  defectiveDeviceReceivedAt: formatSharePointDateToISO(row.DefectiveDeviceReceivedAt),
  defectiveDeviceReturnedAt: formatSharePointDateToISO(row.DefectiveDeviceReturnedAt),
  vendorRejectedAt: text(row.VendorRejectedAt),
  vendorRejectedReason: text(row.VendorRejectedReason),
  cancelledAt: text(row.CancelledAt),
  cancelledReason: text(row.CancelledReason),
  closedAt: text(row.ClosedAt),
  notes: text(row.Notes),
  activeDeviceKey: text(row.ActiveDeviceKey),
  openOperationKey: requiredText(row, "OpenOperationKey"),
  consistencyState: enumValue<RmaConsistencyState>(
    row.ConsistencyState,
    RMA_CONSISTENCY_STATES,
    "ConsistencyState",
  ),
  pendingOperationKey: text(row.PendingOperationKey),
  lastErrorCode: text(row.LastErrorCode),
  version: extractRmaVersion(row),
  modifiedAt: requiredText(row, "Modified"),
});

export const mapRmaEvent = (row: Row): IRmaEvent => ({
  id: requiredId(row, "Id"),
  code: requiredText(row, "Title"),
  rmaCaseId: requiredId(row, "RmaCaseId"),
  ticketId: requiredId(row, "TicketId"),
  eventType: enumValue<RmaEventType>(row.EventType, RMA_EVENT_TYPES, "EventType"),
  statusBefore: row.StatusBefore
    ? enumValue<RmaStatus>(row.StatusBefore, RMA_STATUSES, "StatusBefore")
    : undefined,
  statusAfter: row.StatusAfter
    ? enumValue<RmaStatus>(row.StatusAfter, RMA_STATUSES, "StatusAfter")
    : undefined,
  actorId: lookupId(row, "ActorId"),
  actorEmailSnapshot: requiredText(row, "ActorEmailSnapshot"),
  actorDisplayNameSnapshot: requiredText(row, "ActorDisplayNameSnapshot"),
  occurredAt: requiredText(row, "OccurredAt"),
  reason: text(row.Reason),
  changesJson: text(row.ChangesJson),
  evidenceJson: text(row.EvidenceJson),
  operationKey: requiredText(row, "OperationKey"),
  persistenceState: enumValue<RmaEventPersistenceState>(
    row.PersistenceState,
    RMA_EVENT_PERSISTENCE_STATES,
    "PersistenceState",
  ),
  attemptCount: Number(row.AttemptCount) || 0,
  lastErrorCode: text(row.LastErrorCode),
  version: extractRmaVersion(row),
});
