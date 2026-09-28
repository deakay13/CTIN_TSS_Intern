import type { RmaPermissionActionCode } from "../domain/RmaPermissions";

export interface IRmaTicketSnapshot {
  readonly id: number;
  readonly code: string;
  readonly ticketType?: string;
  readonly status: string;
  readonly waitingReason?: string;
  readonly customerId: number;
  readonly customerCode?: string;
  readonly projectId: number;
  readonly projectCode?: string;
  readonly deviceId?: number;
  readonly serialNumber?: string;
  readonly assignedTeamKey?: string;
  readonly regionKey?: string;
  readonly createdByEmail?: string;
  readonly primaryAssigneeEmail?: string;
  readonly primaryAssigneeName?: string;
  readonly participantEmails: readonly string[];
  readonly slaState?: string;
  readonly slaDeadline?: string;
}

export interface IRmaTicketActivityInput {
  readonly ticketId: number;
  readonly rmaCaseId: number;
  readonly rmaCode: string;
  readonly activityType: string;
  readonly actorEmail: string;
  readonly actorDisplayName: string;
  readonly occurredAt: string;
  readonly summary: string;
  readonly idempotencyKey: string;
}

export interface IRmaTicketPort {
  getById(ticketId: number): Promise<IRmaTicketSnapshot | undefined>;
  appendActivity(input: IRmaTicketActivityInput): Promise<void>;
}

export interface IRmaDeviceSnapshot {
  readonly id: number;
  readonly code: string;
  readonly name?: string;
  readonly serialNumber: string;
  readonly normalizedSerial: string;
  readonly status: string;
  readonly partNumber?: string;
  readonly installationLocation?: string;
  readonly vendorId?: number;
  readonly vendorName?: string;
  readonly supportEndAt?: string;
  readonly projectIds: readonly number[];
}

export interface IRmaProjectSnapshot {
  readonly id: number;
  readonly code: string;
  readonly name?: string;
  readonly customerId: number;
  readonly serviceEndDate?: string;
  readonly deviceIds: readonly number[];
}

export interface IRmaVendorOption {
  readonly id: number;
  readonly code: string;
  readonly name: string;
  readonly active: boolean;
}

export interface IRmaSerialResolution {
  readonly normalizedSerial: string;
  readonly device?: IRmaDeviceSnapshot;
  readonly project?: IRmaProjectSnapshot;
  readonly customerId?: number;
}

export interface IRmaReplacementLineage {
  readonly id: number;
  readonly replacementKey: string;
  readonly rmaCaseId: number;
  readonly oldDeviceId: number;
  readonly newDeviceId: number;
}

export interface IRmaMdmPort {
  getDeviceById(deviceId: number): Promise<IRmaDeviceSnapshot | undefined>;
  getProjectById(projectId: number): Promise<IRmaProjectSnapshot | undefined>;
  listEligibleDevices(projectId: number): Promise<readonly IRmaDeviceSnapshot[]>;
  searchProjectDevices(projectId: number, keyword: string, limit: number): Promise<readonly IRmaDeviceSnapshot[]>;
  listVendors(): Promise<readonly IRmaVendorOption[]>;
  normalizeSerial(serialNumber: string): string;
  findByNormalizedSerial(normalizedSerial: string): Promise<IRmaDeviceSnapshot | undefined>;
  ensureReplacementDevice(input: {
    readonly rmaCaseId: number;
    readonly deviceCode: string;
    readonly deviceName?: string;
    readonly normalizedSerial: string;
    readonly sourceDeviceId: number;
    readonly partNumber?: string;
    readonly installationLocation?: string;
    readonly vendorId: number;
    readonly status: "Operating";
    readonly warrantyStartAt?: string;
    readonly warrantyEndAt?: string;
  }): Promise<{ readonly value: IRmaDeviceSnapshot; readonly created: boolean }>;
  ensureProjectDeviceMembership(input: {
    readonly projectId: number;
    readonly deviceId: number;
  }): Promise<{ readonly value: IRmaProjectSnapshot; readonly changed: boolean }>;
  ensureOldDeviceReplaced(deviceId: number): Promise<{
    readonly value: IRmaDeviceSnapshot;
    readonly changed: boolean;
  }>;
  ensureReplacementLineage(input: {
    readonly replacementKey: string;
    readonly rmaCaseId: number;
    readonly ticketId: number;
    readonly oldDeviceId: number;
    readonly newDeviceId: number;
    readonly ownerId: number;
    readonly replacementAt: string;
    readonly receiveDate: string;
    readonly rmaCreatedDate: string;
    readonly rmaCaseNumber: string;
    readonly newSerial: string;
  }): Promise<{ readonly value: IRmaReplacementLineage; readonly created: boolean }>;
  resolveSerial(normalizedSerial: string): Promise<IRmaSerialResolution>;
}

export interface IRmaAuthorizationResource {
  readonly ticketId: number;
  readonly customerId: number;
  readonly projectId: number;
  readonly assignedTeamKey?: string;
  readonly regionKey?: string;
  readonly ownerId?: number;
  readonly projectKey?: string;
  readonly customerKey?: string;
  readonly ownerEmail?: string;
  readonly createdByEmail?: string;
  readonly primaryAssigneeEmail?: string;
  readonly participantEmails?: readonly string[];
}

export interface IRmaAuthorizationPort {
  evaluate(
    actorEmail: string,
    action: RmaPermissionActionCode,
    resource: IRmaAuthorizationResource,
  ): Promise<boolean>;
  evaluateMany(
    actorEmail: string,
    actions: readonly RmaPermissionActionCode[],
    resource: IRmaAuthorizationResource,
  ): Promise<Readonly<Record<RmaPermissionActionCode, boolean>>>;
  /**
   * Resolves the actor's RBAC decision for `action` once and applies it to
   * every resource, instead of re-running the full evaluation (team
   * memberships + permission assignments + permission sets) per resource.
   * Use this for lists/pages; `evaluate` stays the single-resource path.
   */
  evaluateResources(
    actorEmail: string,
    action: RmaPermissionActionCode,
    resources: readonly IRmaAuthorizationResource[],
  ): Promise<readonly boolean[]>;
}

export interface IRmaEmployeeOption {
  readonly id: number;
  readonly email: string;
  readonly displayName: string;
  readonly active: boolean;
}

export interface IRmaEmployeeDirectoryPort {
  findByEmail(email: string): Promise<IRmaEmployeeOption | undefined>;
  getById(id: number): Promise<IRmaEmployeeOption | undefined>;
  listActive(): Promise<readonly IRmaEmployeeOption[]>;
}

export interface IRmaNotificationIntent {
  readonly idempotencyKey: string;
  readonly type: string;
  readonly rmaCaseId: number;
  readonly ticketId: number;
  readonly recipientEmails: readonly string[];
  readonly variables: Readonly<Record<string, string | number>>;
}

export interface IRmaNotificationPort {
  enqueue(input: IRmaNotificationIntent): Promise<{ id: number; created: boolean }>;
  dispatch(ids: readonly number[]): Promise<{ sent: number; failed: number }>;
}

export interface IRmaRecipientPort {
  resolve(input: {
    readonly ownerEmail?: string;
    readonly oldOwnerEmail?: string;
    readonly actorEmail: string;
    readonly assignedTeamKey?: string;
    readonly resource?: IRmaAuthorizationResource;
  }): Promise<{
    readonly ownerEmails: readonly string[];
    readonly oldOwnerEmails: readonly string[];
    readonly actorEmails: readonly string[];
    readonly teamLeadEmails: readonly string[];
  }>;
}

export interface IRmaVendorCommunicationSummary {
  readonly threadKey: string;
  readonly ticketId: number;
  readonly rmaCaseId: number;
  readonly vendorId?: number;
  readonly status: "Draft" | "Active" | "Closed" | "Error";
  readonly lastMessageAt?: string;
  readonly lastInboundAt?: string;
  readonly lastOutboundAt?: string;
  readonly hasNewInbound: boolean;
  readonly openThreadUrl: string;
}

export interface IRmaCommunicationEvidenceReference {
  readonly referenceKey: string;
  readonly source: "TicketCommunication";
  readonly threadKey: string;
  readonly messageKey: string;
  readonly attachmentKey?: string;
  readonly label: string;
  readonly occurredAt: string;
}

export interface IRmaCommunicationEvidenceCandidate extends IRmaCommunicationEvidenceReference {
  readonly url: string;
}

export type IRmaCommunicationAccessResult =
  | { readonly state: "Available"; readonly summary?: IRmaVendorCommunicationSummary }
  | { readonly state: "Forbidden" | "Unavailable" };

export interface IRmaVendorCommunicationPort {
  getLinkedThread(input: {
    rmaCaseId: number;
    ticketId: number;
    actorEmail: string;
  }): Promise<IRmaCommunicationAccessResult>;
  listEvidenceCandidates(input: {
    rmaCaseId: number;
    ticketId: number;
    actorEmail: string;
  }): Promise<readonly IRmaCommunicationEvidenceCandidate[]>;
  resolveEvidence(input: {
    rmaCaseId: number;
    ticketId: number;
    actorEmail: string;
    referenceKeys: readonly string[];
  }): Promise<readonly IRmaCommunicationEvidenceReference[]>;
}
