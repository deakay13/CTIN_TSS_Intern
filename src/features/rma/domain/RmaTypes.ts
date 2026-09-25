export const RMA_STATUSES = [
  "Draft",
  "SubmittedToVendor",
  "VendorProcessing",
  "GoodDeviceReceived",
  "InstalledAndVerified",
  "DefectiveDeviceReceived",
  "Closed",
  "VendorRejected",
  "Cancelled",
] as const;

export const RMA_OUTCOMES = ["Pending", "Repair", "Replacement"] as const;
export const RMA_CONSISTENCY_STATES = ["Consistent", "Pending", "Failed"] as const;
export const RMA_EVENT_PERSISTENCE_STATES = ["Pending", "Completed", "Failed"] as const;

export const RMA_EVENT_TYPES = [
  "Created",
  "Updated",
  "OwnerChanged",
  "SubmittedToVendor",
  "VendorProcessingStarted",
  "GoodDeviceReceived",
  "ReplacementFinalized",
  "InstallationVerified",
  "DefectiveDeviceReceived",
  "DefectiveDeviceReturned",
  "Closed",
  "VendorRejected",
  "Cancelled",
  "Reopened",
  "Correction",
  "OperationFailed",
] as const;

export type RmaStatus = (typeof RMA_STATUSES)[number];
export type RmaOutcome = (typeof RMA_OUTCOMES)[number];
export type RmaConsistencyState = (typeof RMA_CONSISTENCY_STATES)[number];
export type RmaEventPersistenceState = (typeof RMA_EVENT_PERSISTENCE_STATES)[number];
export type RmaEventType = (typeof RMA_EVENT_TYPES)[number];

export interface IRmaCase {
  readonly id: number;
  readonly code: string;
  readonly ticketId: number;
  readonly ticketCode?: string;
  readonly customerId: number;
  readonly customerCode?: string;
  readonly customerName?: string;
  readonly projectId: number;
  readonly projectCode?: string;
  readonly projectName?: string;
  readonly oldDeviceId: number;
  readonly oldDeviceCode?: string;
  readonly oldDeviceName?: string;
  readonly oldSerialSnapshot: string;
  readonly ownerId: number;
  readonly ownerName?: string;
  readonly ownerEmail?: string;
  readonly vendorId: number;
  readonly vendorCode?: string;
  readonly vendorName?: string;
  readonly vendorSrNumber?: string;
  readonly vendorRmaNumber?: string;
  readonly rmaCreatedAt: string;
  readonly submittedToVendorAt?: string;
  readonly vendorProcessingAt?: string;
  readonly outcomeType: RmaOutcome;
  readonly status: RmaStatus;
  readonly goodDeviceReceivedAt?: string;
  readonly newSerialCandidate?: string;
  readonly newDeviceId?: number;
  readonly newDeviceCode?: string;
  readonly newDeviceName?: string;
  readonly customerInstalledAt?: string;
  readonly defectiveDeviceReceivedAt?: string;
  readonly defectiveDeviceReturnedAt?: string;
  readonly vendorRejectedAt?: string;
  readonly vendorRejectedReason?: string;
  readonly cancelledAt?: string;
  readonly cancelledReason?: string;
  readonly closedAt?: string;
  readonly notes?: string;
  readonly activeDeviceKey?: string;
  readonly openOperationKey: string;
  readonly consistencyState: RmaConsistencyState;
  readonly pendingOperationKey?: string;
  readonly lastErrorCode?: string;
  readonly version: string;
  readonly modifiedAt: string;
}

export interface IRmaEvent {
  readonly id: number;
  readonly code: string;
  readonly rmaCaseId: number;
  readonly ticketId: number;
  readonly eventType: RmaEventType;
  readonly statusBefore?: RmaStatus;
  readonly statusAfter?: RmaStatus;
  readonly actorId?: number;
  readonly actorEmailSnapshot: string;
  readonly actorDisplayNameSnapshot: string;
  readonly occurredAt: string;
  readonly reason?: string;
  readonly changesJson?: string;
  readonly evidenceJson?: string;
  readonly operationKey: string;
  readonly persistenceState: RmaEventPersistenceState;
  readonly attemptCount: number;
  readonly lastErrorCode?: string;
  readonly version: string;
}

export interface IRmaEvidenceAttachment {
  readonly name: string;
  readonly url: string;
  readonly size?: number;
  readonly uniqueId?: string;
}

export interface IRmaPage<T> {
  readonly items: readonly T[];
  readonly nextLink?: string;
  readonly visibleCount: number;
}

export interface IRmaListQuery {
  readonly keyword?: string;
  readonly statuses?: readonly RmaStatus[];
  readonly outcomes?: readonly RmaOutcome[];
  readonly projectId?: number;
  readonly ownerId?: number;
  readonly ticketId?: number;
  /** Device history includes cases where the device is either side of a replacement. */
  readonly deviceId?: number;
  readonly oldDeviceId?: number;
  readonly nextLink?: string;
  readonly pageSize?: number;
}

export type IRmaCaseListItem = IRmaCase;

export type IRmaCaseCreateRecord = Omit<IRmaCase, "id" | "version" | "modifiedAt">;
export type IRmaCasePatch = Partial<Omit<IRmaCase, "id" | "code" | "ticketId" | "version" | "modifiedAt">>;
export type IRmaEventCreateRecord = Omit<IRmaEvent, "id" | "version">;
