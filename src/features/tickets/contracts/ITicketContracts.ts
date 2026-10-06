export const TKT_STATUSES = [
  "New",
  "Triage",
  "Assigned",
  "InProgress",
  "Waiting",
  "Resolved",
  "PendingApproval",
  "Closed",
  "Cancelled",
] as const;

export type TktStatus = (typeof TKT_STATUSES)[number];

/** Canonical scope-resolution state persisted on every newly created Ticket. */
export const TICKET_SCOPE_RESOLUTION_STATES = ["Matched", "NeedsReview", "OutOfScope", "Corrected"] as const;
export type TicketScopeResolutionState = (typeof TICKET_SCOPE_RESOLUTION_STATES)[number];

/**
 * Transitional compatibility for the retired ScopeStatus column and callers.
 * New code must use `scopeResolutionState`; `InScope` maps to `Matched`.
 */
export const TICKET_SCOPE_STATUSES = ["InScope", "NeedsReview", "OutOfScope"] as const;
export type TicketScopeStatus = (typeof TICKET_SCOPE_STATUSES)[number];

export const normalizeTicketScopeResolutionState = (
  state?: TicketScopeResolutionState | TicketScopeStatus,
): TicketScopeResolutionState | undefined => {
  if (state === "InScope") return "Matched";
  return state;
};

export const TKT_WAITING_REASONS = [
  "Customer",
  "Vendor",
  "ApprovedHold",
  "InternalBlocker",
] as const;

export type TktWaitingReason = (typeof TKT_WAITING_REASONS)[number];

export const TKT_APPROVAL_STATUSES = ["NotRequired", "Pending", "Approved", "Rejected"] as const;
export type TktApprovalStatus = (typeof TKT_APPROVAL_STATUSES)[number];

export const TKT_CHANNELS = ["Email", "Chat", "Hotline", "Manual", "Portal", "Telegram"] as const;
export type TktChannel = (typeof TKT_CHANNELS)[number];

export type TicketPriority = string;

export interface ITicketCustomerSnapshot { readonly id: number; readonly code?: string; readonly name?: string; }
export interface ITicketProjectSnapshot { readonly id: number; readonly code?: string; readonly name?: string; }
export interface ITicketDeviceSnapshot { readonly id?: number; readonly code?: string; readonly serialNumber?: string; readonly name?: string; }
export interface ITicketSlaSnapshot {
  readonly policyCode?: string;
  readonly policyRevisionLabel?: string;
  /** @deprecated Legacy snapshot field; new writes use policyRevisionLabel. */
  readonly slaCodeVersion?: string;
  /** @deprecated Compatibility projection derived from policyRevisionLabel. */
  readonly policyVersion?: number;
  readonly state?: string;
  readonly responseDueAt?: Date;
  readonly onsiteDueAt?: Date;
  readonly workaroundDueAt?: Date;
  readonly resolutionDueAt?: Date;
  readonly pauseRequest?: {
    readonly status: "PendingApproval" | "Approved" | "Rejected" | "Resumed";
    readonly waitingReason: TktWaitingReason;
    readonly reason: string;
    readonly requestedBy: string;
    readonly requestedAt: Date;
  };
  readonly canApprovePause?: boolean;
  readonly canRejectPause?: boolean;
}

export type TicketParticipantRole = "Assignee" | "Collaborator" | "Approver";

export interface ITicketParticipantReadModel {
  readonly id?: number;
  readonly email: string;
  readonly role: TicketParticipantRole;
  readonly isActive: boolean;
}

export interface ITicketActor {
  readonly userId: string;
  readonly email: string;
  readonly roles: readonly string[];
}

export interface ITicketCommandMeta {
  readonly actor: ITicketActor;
  readonly occurredAt: Date;
  readonly correlationId: string;
  readonly expectedVersion?: string;
}

export interface ICreateTicketCommand extends ITicketCommandMeta {
  readonly subject: string;
  readonly description: string;
  readonly source: string;
  readonly channelId?: number;
  readonly requesterEmail?: string;
  readonly requesterName?: string;
  readonly customerId?: number;
  readonly projectId?: number;
  readonly deviceId?: number;
  /** Classification is assigned later by the Triage workflow. */
  readonly severityId?: number;
  readonly ticketType?: string;
  readonly priority?: TicketPriority;
  /** Application-level create validation requires a non-empty serial number. */
  readonly serialNumber?: string;
  readonly scopeResolutionState?: TicketScopeResolutionState;
  /** @deprecated Use scopeResolutionState. */
  readonly scopeStatus?: TicketScopeStatus;
  /** Manual form or Intake conversion; used to avoid breaking legacy callers. */
  readonly creationContext?: "Manual" | "Intake";
  readonly idempotencyKey?: string;
}

export interface ICorrectTicketScopeCommand extends ITicketCommandMeta {
  readonly ticketId: number;
  /**
   * Legacy request hint retained for source compatibility. Phase 2 keeps the
   * persisted scope/SLA as OutOfScope after canonical fields are filled, so
   * callers should omit this property and the service never persists it.
   */
  readonly scopeResolutionState?: "Corrected";
  readonly projectId: number;
  readonly customerId: number;
  readonly deviceId?: number;
  readonly reason: string;
}

/** UI-safe correction input; actor, timestamp and correlation are supplied by the adapter. */
export interface ITicketScopeCorrectionInput {
  readonly customerId: number;
  readonly projectId: number;
  readonly deviceId?: number;
  readonly reason: string;
}

export interface IChangeTicketStatusCommand extends ITicketCommandMeta {
  readonly ticketId: number;
  readonly status: TktStatus;
  readonly waitingReason?: TktWaitingReason;
  readonly reason?: string;
}

export interface IDecideTicketWaitingCommand extends ITicketCommandMeta {
  readonly ticketId: number;
  readonly note?: string;
}

export type TicketSlaReconcileMode = "SafeOnly" | "UserConfirmed";

export interface IReconcilePendingSlaCommand extends ITicketCommandMeta {
  readonly ticketId: number;
  readonly mode: TicketSlaReconcileMode;
}

export interface IAssignTicketCommand extends ITicketCommandMeta {
  readonly ticketId: number;
  readonly teamId: number;
  readonly assigneeId: string;
  readonly collaboratorIds?: readonly string[];
  readonly reason?: string;
  /** Transient routing context used to validate a manual assignment override. */
  readonly routingRegion?: string;
  /** Support region resolved from the selected assignee capability. */
  readonly assigneeRegion?: string;
  readonly routingProjectKey?: string;
  readonly routingDomainKey?: string;
  readonly routingSpecializationKey?: string;
  readonly routingTechnologyKey?: string;
}

export interface ITicketResolutionContent {
  readonly rootCause?: string;
  readonly workaround?: string;
  readonly resolution?: string;
}

export interface IUpdateTicketResolutionContentCommand extends ITicketCommandMeta, ITicketResolutionContent {
  readonly ticketId: number;
}

export interface IUpdateTicketMetadataCommand extends ITicketCommandMeta {
  readonly ticketId: number;
  readonly summary: string;
  readonly description: string;
  readonly requesterName?: string;
  readonly requesterEmail?: string;
  readonly source?: string;
  readonly customerId?: number;
  readonly projectId?: number;
  readonly deviceId?: number;
  readonly serialNumber?: string;
  readonly reason: string;
}

export interface IResolveTicketCommand extends ITicketCommandMeta, ITicketResolutionContent {
  readonly ticketId: number;
  readonly resolution: string;
  readonly closureFormResponseId: number;
}

export interface IApprovalCommand extends ITicketCommandMeta, ITicketResolutionContent {
  readonly ticketId: number;
  readonly reason?: string;
  readonly formResponseId?: number;
}

export interface ITicketActionCommand extends ITicketCommandMeta {
  readonly ticketId: number;
  readonly reason?: string;
  readonly formResponseId?: number;
}

export interface IWorklogLink {
  readonly url: string;
  readonly label?: string;
}

export type TicketActivityPersistenceState = "Pending" | "Completed";

export interface ITicketActivityWriteResult {
  readonly id: number;
  readonly idempotencyKey: string;
  readonly persistenceState: TicketActivityPersistenceState;
  readonly version?: string;
}

export interface IWorklogAttachmentInput {
  readonly name: string;
  readonly file: Blob | ArrayBuffer;
  readonly size?: number;
  readonly contentType?: string;
}

export interface ITicketWorklogInput {
  readonly content: string;
  readonly durationMinutes: number;
  readonly links?: readonly IWorklogLink[];
  readonly attachments?: readonly IWorklogAttachmentInput[];
  readonly idempotencyKey?: string;
}

export interface IWorklogCommand extends ITicketCommandMeta, ITicketWorklogInput {
  readonly ticketId: number;
}

export interface ICorrectWorklogCommand extends ITicketCommandMeta, ITicketWorklogInput {
  readonly ticketId: number;
  readonly sourceActivityId: number;
  readonly correctionReason: string;
}

export interface IRetryWorklogAttachmentsCommand extends ITicketCommandMeta {
  readonly ticketId: number;
  readonly activityId: number;
  readonly attachments: readonly IWorklogAttachmentInput[];
}

export interface IMilestoneCommand extends ITicketCommandMeta {
  readonly ticketId: number;
  readonly milestone: "FirstResponse" | "Onsite" | "Workaround" | "Resolved" | "Closed";
}

export type TicketCommandErrorCode =
  | "ValidationFailed"
  | "Forbidden"
  | "NotFound"
  | "TransitionConflict"
  | "ConcurrencyConflict"
  | "DuplicateRequest"
  | "CreatedWithWarnings"
  | "CompletedWithWarnings"
  | "DependencyUnavailable"
  | "NotConfigured"
  | "RequesterRequired"
  | "RequesterEmailInvalid"
  | "EmailChannelRequiresRequesterEmail"
  | "MasterDataNotFound"
  | "MasterDataInactive"
  | "CustomerProjectMismatch"
  | "ProjectServiceNotStarted"
  | "ProjectServiceExpired"
  | "ProjectNotFound"
  | "CustomerInactive"
  | "DeviceNotFound"
  | "DeviceProjectMismatch"
  | "SeverityNotFound"
  | "SlaNotConfigured"
  | "TicketCodeAllocationFailed"
  | "RetryRequired"
  | "DataQualityConflict";

export type TicketCommandErrorScope = "Customer" | "Project" | "Device" | "Severity" | "SLA";

/** Safe business context used to render a specific TKT error without exposing raw adapter errors. */
export interface ITicketCommandErrorContext {
  readonly scope?: TicketCommandErrorScope;
  readonly customerId?: number;
  readonly customerCode?: string;
  readonly customerName?: string;
  readonly projectId?: number;
  readonly projectCode?: string;
  readonly projectName?: string;
  readonly serviceStartDate?: string;
  readonly serviceEndDate?: string;
  readonly deviceId?: number;
  readonly deviceCode?: string;
  readonly deviceName?: string;
  readonly serialNumber?: string;
  readonly severityId?: number;
}

export interface ITicketCommandResult<T> {
  readonly ok: boolean;
  readonly value?: T;
  readonly code?: TicketCommandErrorCode;
  readonly message?: string;
  readonly context?: ITicketCommandErrorContext;
  readonly warning?: string;
}

export interface ITicketReadModel {
  readonly id: number;
  readonly ticketCode: string;
  readonly subject: string;
  readonly description?: string;
  readonly source?: string;
  readonly channelId?: number;
  readonly status: TktStatus;
  readonly waitingReason?: TktWaitingReason;
  readonly approvalStatus?: TktApprovalStatus;
  readonly requesterEmail?: string;
  readonly requesterName?: string;
  readonly customerId?: number;
  readonly projectId?: number;
  readonly deviceId?: number;
  /** Persisted from TSS_Tickets.AssigneeRegion; blank until a region is assigned. */
  readonly region?: string;
  readonly severityId?: number;
  readonly severityCode?: string;
  readonly severityLevel?: string;
  readonly priority?: TicketPriority;
  readonly ticketType?: string;
  /** Optional until the approved TSS_Tickets taxonomy migration is available. */
  readonly domainKey?: string;
  readonly specializationKey?: string;
  readonly technologyKey?: string;
  readonly serialNumber?: string;
  readonly scopeResolutionState?: TicketScopeResolutionState;
  readonly scopeStatus?: TicketScopeStatus;
  readonly customerSnapshot?: ITicketCustomerSnapshot;
  readonly projectSnapshot?: ITicketProjectSnapshot;
  readonly deviceSnapshot?: ITicketDeviceSnapshot;
  readonly slaSnapshot?: ITicketSlaSnapshot;
  readonly assignedTeamId?: number;
  readonly assignedTeamKey?: string;
  readonly regionKey?: string;
  readonly createdByEmail?: string;
  readonly primaryAssigneeId?: string;
  readonly primaryAssigneeName?: string;
  readonly participants?: readonly ITicketParticipantReadModel[];
  readonly rootCause?: string;
  readonly workaround?: string;
  readonly resolution?: string;
  readonly closureFormResponseId?: number;
  readonly firstResponseAt?: Date;
  readonly onsiteAt?: Date;
  readonly workaroundAt?: Date;
  readonly resolvedAt?: Date;
  readonly closedAt?: Date;
  readonly createdAt: Date;
  readonly version?: string;
}

export interface ITicketQueryService {
  getDetail(ticketId: number, actor?: ITicketActor): Promise<ITicketReadModel | undefined>;
  getMyTickets(actor: ITicketActor, input?: ITicketQueryInput): Promise<ITicketQueryPage>;
  getTeamQueue(actor: ITicketActor, teamId?: number, input?: ITicketQueryInput): Promise<ITicketQueryPage>;
  getQueueCounts(actor: ITicketActor, input?: ITicketQueryInput, forceRefresh?: boolean): Promise<ITicketQueueCountResult>;
}

export interface ITicketQueueCountResult {
  readonly myTickets: number;
  readonly teamQueue: number;
  readonly slaRisk: number;
  readonly pendingApproval: number;
  readonly all: number;
  readonly total: number;
  readonly newItems: number;
  readonly inProgress: number;
  readonly waiting: number;
  readonly resolved: number;
  readonly cancelled: number;
  readonly closed: number;
  readonly atRisk: number;
  readonly breached: number;
}

export interface ITicketQueryInput {
  readonly status?: TktStatus | readonly TktStatus[];
  readonly customerId?: number;
  readonly projectId?: number;
  readonly assignedTeamId?: number;
  readonly assigneeId?: string;
  readonly requesterEmail?: string;
  /** Matches requester or primary assignee; used by the My Tickets queue. */
  readonly participantEmail?: string;
  readonly search?: string;
  readonly priority?: TicketPriority;
  readonly ticketType?: string;
  /** Filters the persisted TSS_Tickets.AssigneeRegion choice. */
  readonly region?: string;
  readonly slaState?: string;
  readonly createdFrom?: Date;
  readonly createdTo?: Date;
  readonly pageSize?: number;
  /** Opaque SharePoint continuation token. Do not derive or edit this value in UI code. */
  readonly continuationToken?: string;
  /** @deprecated Cursor-based paging is used by the SharePoint runtime. */
  readonly page?: number;
}

export interface ITicketWorkflowCapabilities {
  readonly [capability: string]: boolean;
  readonly canAssign: boolean;
  readonly canWork: boolean;
  readonly canWait: boolean;
  readonly canResolve: boolean;
  readonly canApprove: boolean;
  readonly canReject: boolean;
  readonly canClose: boolean;
  readonly canReopen: boolean;
  readonly canCancel: boolean;
  readonly canEscalate: boolean;
  readonly canUpdateResolutionContent: boolean;
  readonly canCorrectWorklog?: boolean;
  readonly canCorrectScope?: boolean;
}

export interface ITicketQueryPage {
  readonly items: readonly ITicketReadModel[];
  readonly page: number;
  readonly pageSize: number;
  readonly hasNextPage: boolean;
  readonly continuationToken?: string;
  /** Number of malformed SharePoint items skipped while assembling this page. */
  readonly dataQualityIssueCount?: number;
}

export interface ITriageTicketCommand extends ITicketCommandMeta {
  readonly ticketId: number;
  readonly severityId: number;
  readonly ticketType: string;
  readonly priority?: TicketPriority;
  readonly categoryId?: number;
}

export interface ITicketCommandService {
  create(command: ICreateTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  correctScope(command: ICorrectTicketScopeCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  triage(command: ITriageTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  changeStatus(command: IChangeTicketStatusCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  approveWaiting(command: IDecideTicketWaitingCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  rejectWaiting(command: IDecideTicketWaitingCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  reconcilePendingSla(command: IReconcilePendingSlaCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  assign(command: IAssignTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  updateResolutionContent(command: IUpdateTicketResolutionContentCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  updateMetadata(command: IUpdateTicketMetadataCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  resolve(command: IResolveTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  approveResolution(command: IApprovalCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  rejectResolution(command: IApprovalCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  close(command: IApprovalCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  recordWorklog(command: IWorklogCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  correctWorklog(command: ICorrectWorklogCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  retryWorklogAttachments(command: IRetryWorklogAttachmentsCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  recordMilestone(command: IMilestoneCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  reopen(command: ITicketActionCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  escalate(command: ITicketActionCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
  cancel(command: ITicketActionCommand): Promise<ITicketCommandResult<ITicketReadModel>>;
}
