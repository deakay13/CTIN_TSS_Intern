import type {
  ITicketActor,
  ITicketParticipantReadModel,
  ITicketReadModel,
  IWorklogLink,
  ITicketCustomerSnapshot,
  TicketActivityPersistenceState,
  TicketPriority,
} from "./ITicketContracts";
import type { ITicketAuthorizationResource, ITicketRuntimeAccess, TicketPermissionActionCode } from "./TicketAuthorization";
import type { ISharePointAttachment } from "@core/models";

export interface ITicketSeverityOption {
  readonly id: number;
  readonly code: string;
  readonly level: string;
  readonly isActive: boolean;
}

export interface ITicketPriorityOption {
  readonly code: string;
  readonly name: string;
  readonly sortOrder: number;
  readonly isActive: boolean;
}

export interface ITicketTypeOption {
  readonly code: string;
  readonly name: string;
  readonly sortOrder: number;
  readonly isActive: boolean;
}

export interface ITicketChannelOption {
  readonly id: number;
  readonly code: string;
  readonly label: string;
}

export interface ITicketTeamMemberOption {
  readonly userId: string;
  readonly userName: string;
  readonly userEmail: string;
  /** Team role used only to prioritize a valid leader as ADM's primary suggestion. */
  readonly roleInTeam?: string;
  readonly activeTicketCount: number;
  readonly waitingTicketCount: number;
  readonly slaRiskCount: number;
  readonly totalOpenTickets: number;
  readonly teamId: number;
  readonly isActive: boolean;
}

export interface ITicketDeviceSupportPeriod {
  readonly id: number;
  readonly deviceId: number;
  readonly poCode?: string;
  readonly startAt?: string;
  readonly endAt?: string;
}

export interface ITicketCatalogGateway {
  getDeviceSupportPeriods?(projectId: number): Promise<readonly ITicketDeviceSupportPeriod[]>;
  getTicketChannels?(): Promise<readonly ITicketChannelOption[]>;
  getCustomers(): Promise<readonly { id: number; code: string; name: string; email?: string; region?: string; isActive: boolean }[]>;
  createCustomer?(customer: {
    code: string;
    name: string;
    email?: string;
    phone?: string;
    region?: string;
  }): Promise<{ id: number; code: string; name: string; email?: string; region?: string; isActive: boolean }>;
  /** Lightweight autocomplete history for the requester-email field; not linked to a real Customer record. */
  getRequesterEmailSuggestions?(): Promise<readonly { email: string; displayName: string; customerCode?: string }[]>;
  saveRequesterEmailSuggestion?(input: {
    email: string;
    displayName?: string;
    customerCode?: string;
  }): Promise<{ email: string; displayName: string; customerCode?: string }>;
  getProjects(customerId: number): Promise<readonly { id: number; customerId: number; code: string; name: string; region?: string; serviceEndDate?: string; isActive: boolean }[]>;
  getAllProjects?(): Promise<readonly { id: number; customerId: number; code: string; name: string; region?: string; serviceEndDate?: string; isActive: boolean }[]>;
  getDevices(projectId: number): Promise<readonly { id: number; projectId: number; code: string; name?: string; serialNumber: string; isActive: boolean; supportEndAt?: string }[]>;
  getDevicePage?(
    projectId: number,
    keyword: string,
    nextLink?: string,
  ): Promise<{
    items: readonly { id: number; projectId: number; code: string; name?: string; serialNumber: string; isActive: boolean; supportEndAt?: string }[];
    nextLink?: string;
  }>;
  searchDevicesBySerial?(serialPrefix: string): Promise<readonly {
    id: number;
    code: string;
    name?: string;
    serialNumber: string;
    isActive: boolean;
    supportEndAt?: string;
  }[]>;
  resolveDeviceBySerial(serialNumber: string): Promise<{
    id: number;
    projectId: number;
    customerId: number;
    code: string;
    name?: string;
    serialNumber: string;
    supportEndAt?: string;
    projects?: readonly {
      id: number;
      customerId: number;
      code: string;
      name?: string;
      serviceStartDate?: string;
      serviceEndDate?: string;
      isActive?: boolean;
    }[];
  } | undefined>;
  getSeverities(): Promise<readonly ITicketSeverityOption[]>;
  getPriorities(): Promise<readonly ITicketPriorityOption[]>;
  getTicketTypes(): Promise<readonly ITicketTypeOption[]>;
  getSupportTeams?(): Promise<readonly { value: string; label: string }[]>;
  getTeamMembers?(teamId?: number): Promise<readonly ITicketTeamMemberOption[]>;
}

export interface ITicketAssignmentEligibilityDecision {
  readonly allowed: boolean;
  readonly reason?: string;
  /** Canonical support area from the selected capability-matrix record. */
  readonly assigneeRegion?: string;
}

/** TKT-owned boundary for validating assignees without depending on ADM implementations. */
export interface ITicketAssignmentEligibilityGateway {
  validate(input: {
    readonly teamId: number;
    readonly assigneeId: string;
    readonly collaboratorIds: readonly string[];
    /** Optional routing context; when present, capability eligibility is checked too. */
    readonly routingRegion?: string;
    readonly routingProjectKey?: string;
    readonly routingDomainKey?: string;
    readonly routingSpecializationKey?: string;
    readonly routingTechnologyKey?: string;
  }): Promise<ITicketAssignmentEligibilityDecision>;
}

export interface ITicketParticipantGateway {
  list(ticketId: number): Promise<readonly { id: number; login: string; role: ITicketParticipantReadModel["role"]; isActive: boolean }[]>;
  assign(ticketId: number, login: string, role: "Assignee" | "Collaborator" | "Approver"): Promise<void>;
  deactivate(participantId: number): Promise<void>;
}

export interface ITicketActivityRecord {
  readonly id?: number;
  /** Stable write identity used to suppress duplicate rows during read/pagination. */
  readonly idempotencyKey?: string;
  readonly type: string;
  readonly actorId: string;
  readonly occurredAt: Date;
  readonly content?: string;
  readonly durationMinutes?: number;
  readonly previousValueJson?: string;
  readonly newValueJson?: string;
  readonly links?: readonly IWorklogLink[];
  readonly persistenceState?: TicketActivityPersistenceState;
  readonly correctionOfActivityId?: number;
  readonly correctionReason?: string;
  readonly version?: string;
}

export interface ITicketActivityPage {
  readonly items: readonly ITicketActivityRecord[];
  readonly continuationToken?: string;
}

export interface ITicketActivityQuery {
  list(ticketId: number, page?: number, pageSize?: number): Promise<readonly ITicketActivityRecord[]>;
  listPending?(ticketId: number): Promise<readonly ITicketActivityRecord[]>;
  listPage?(ticketId: number, pageSize?: number, continuationToken?: string): Promise<ITicketActivityPage>;
  getById?(ticketId: number, activityId: number): Promise<ITicketActivityRecord | undefined>;
}

export interface ITicketAttachmentGateway {
  list(ticketId: number): Promise<readonly ISharePointAttachment[]>;
  upload(ticketId: number, fileName: string, fileContent: Blob | ArrayBuffer): Promise<ISharePointAttachment>;
}

export interface ITicketActivityAttachmentGateway {
  list(activityId: number): Promise<readonly ISharePointAttachment[]>;
  upload(activityId: number, fileName: string, fileContent: Blob | ArrayBuffer): Promise<ISharePointAttachment>;
}

export interface ITicketApprovalQuery {
  getPending(ticketId: number): Promise<{ required: boolean; approverIds: readonly string[]; requestedAt?: Date } | undefined>;
}

export type TicketSlaRelationState = "Linked" | "Missing" | "Invalid" | "Unavailable";

export interface ITicketSlaReadIssue {
  readonly state: Exclude<TicketSlaRelationState, "Linked">;
  readonly message: string;
}

export interface ITicketSlaBatchReadResult {
  readonly snapshots: ReadonlyMap<number, NonNullable<ITicketReadModel["slaSnapshot"]>>;
  readonly issues: ReadonlyMap<number, ITicketSlaReadIssue>;
}

export interface ITicketSlaReadGateway {
  get(ticketId: number): Promise<ITicketReadModel["slaSnapshot"]>;
  getMany?(ticketIds: readonly number[]): Promise<ITicketSlaBatchReadResult>;
}

export type TicketRoutingScopeType = "Project" | "Customer" | "Domain" | "Region" | "SLA" | "Severity";

export interface ITicketRoutingScopeOption {
  readonly type: TicketRoutingScopeType;
  readonly value: string;
  readonly label: string;
  readonly priority: number;
}

/**
 * Read-only ADM taxonomy DTO exposed to TKT for the assignment cascade.
 * TKT receives labels and stable business keys, but does not depend on ADM
 * repositories or SharePoint field names.
 */
export interface ITicketRoutingDomainOption {
  readonly id: number;
  readonly value: string;
  readonly label: string;
}

export interface ITicketRoutingRegionOption {
  readonly value: string;
  readonly label: string;
}

export interface ITicketRoutingSpecializationOption {
  readonly id: number;
  readonly value: string;
  readonly label: string;
  readonly domainValue: string;
  readonly domainLabel: string;
}

export interface ITicketRoutingTechnologyOption {
  readonly id: number;
  readonly value: string;
  readonly label: string;
  readonly specializationValue: string;
  readonly specializationLabel: string;
  readonly domainValue: string;
  readonly domainLabel: string;
}

export interface ITicketRoutingTaxonomy {
  readonly regions: readonly ITicketRoutingRegionOption[];
  readonly domains: readonly ITicketRoutingDomainOption[];
  readonly specializations: readonly ITicketRoutingSpecializationOption[];
  readonly technologies?: readonly ITicketRoutingTechnologyOption[];
}

/** One active employee/team membership; skills already respect ticket region/project. */
export interface ITicketAssignmentCandidate {
  readonly teamId: number;
  readonly userId: string;
  readonly userEmail: string;
  readonly userName: string;
  /** Effective domain coverage; legacy providers may supply only specializations. */
  readonly domains?: readonly ITicketRoutingDomainOption[];
  /** Effective capability pairs, including their support area (never the HRM location). */
  readonly supportCapabilities?: readonly {
    readonly domainKey: string;
    readonly specializationKey?: string;
    readonly region: string;
  }[];
  readonly specializations: readonly ITicketRoutingSpecializationOption[];
}

export interface ITicketRoutingContext {
  readonly customerKey?: string;
  readonly projectKey?: string;
  readonly region?: string;
  readonly slaKey?: string;
  readonly severity?: string;
  readonly domainKey?: string;
  readonly specializationKey?: string;
  readonly technologyKey?: string;
}

export interface ITicketRoutingTeamMatch {
  readonly teamId: number;
  readonly teamCode: string;
  readonly teamName: string;
  readonly totalScore: number;
  readonly highestPriority: number;
  readonly matchReasons: readonly string[];
  /** Identity aliases of members matching Ticket Domain + Specialization + Project. */
  readonly eligibleMemberIds?: readonly string[];
  readonly eligibleMemberCount?: number;
}

export interface ITicketRoutingRecommendation {
  readonly suggestedTeam?: ITicketRoutingTeamMatch;
  readonly rankedTeams: readonly ITicketRoutingTeamMatch[];
  readonly isConflict: boolean;
  readonly requiresManualDispatch: boolean;
  readonly conflictReason?: string;
}

/** Read boundary that applies ticket.read scope in SharePoint before paging. */
export interface IAuthorizedTicketQueryGateway {
  getReadableById(actor: ITicketActor, ticketId: number): Promise<ITicketReadModel | undefined>;
  listReadablePage(actor: ITicketActor, input?: import("./ITicketContracts").ITicketQueryInput): Promise<import("./ITicketContracts").ITicketQueryPage>;
  getReadableQueueCounts?(actor: ITicketActor, input?: import("./ITicketContracts").ITicketQueryInput, forceRefresh?: boolean): Promise<import("./ITicketContracts").ITicketQueueCountResult>;
}

export interface ITicketWorkflowCapabilities {
  get(actor: ITicketActor, ticket: ITicketReadModel): Promise<Readonly<Record<string, boolean>>>;
  getMany?(actor: ITicketActor, tickets: readonly ITicketReadModel[]): Promise<readonly Readonly<Record<string, boolean>>[]>;
}

export interface IMasterDataSnapshot {
  readonly customerId: number;
  readonly projectId: number;
  readonly deviceId?: number;
  readonly customerCode?: string;
  readonly customerName?: string;
  readonly projectCode?: string;
  readonly projectName?: string;
  readonly deviceCode?: string;
  /** Canonical device name captured with the Ticket scope snapshot. */
  readonly deviceName?: string;
  readonly serialNumber?: string;
}

export interface ITicketMasterDataGateway {
  /** Validates an active Customer and returns the immutable create snapshot. */
  validateCustomerAndSnapshot(customerId: number): Promise<ITicketCustomerSnapshot>;
  validateAndSnapshot(input: {
    customerId: number;
    projectId: number;
    deviceId?: number;
    severityId?: number;
    priority?: TicketPriority;
    ticketType?: string;
  }): Promise<IMasterDataSnapshot>;
}

export interface ITicketAccessGateway {
  /** Compatibility helper; action-specific checks use canPerform. */
  canCreate?(actor: ITicketActor, resource?: ITicketReadModel): Promise<boolean>;
  canRead?(actor: ITicketActor, ticket: ITicketReadModel): Promise<boolean>;
  canPerform?(actor: ITicketActor, ticketOrResource: ITicketReadModel | ITicketAuthorizationResource | undefined, actionCode: TicketPermissionActionCode): Promise<boolean>;
  canPerformMany?(
    actor: ITicketActor,
    ticketOrResources: readonly (ITicketReadModel | ITicketAuthorizationResource | undefined)[],
    actionCodes: readonly TicketPermissionActionCode[],
  ): Promise<readonly Readonly<Record<TicketPermissionActionCode, boolean>>[]>;
  canReadMany?(actor: ITicketActor, tickets: readonly ITicketReadModel[]): Promise<readonly boolean[]>;
  getRuntimeAccess?(email: string): Promise<ITicketRuntimeAccess>;
  refreshRuntimeAccess?(email: string): Promise<ITicketRuntimeAccess>;
}

export interface ITicketRoutingGateway {
  getAssignmentCandidates?(context: ITicketRoutingContext): Promise<readonly ITicketAssignmentCandidate[]>;
  listActiveRoutingScopes(): Promise<readonly ITicketRoutingScopeOption[]>;
  /** Optional read-only taxonomy used by the Ticket assignment cascade. */
  getRoutingTaxonomy?(): Promise<ITicketRoutingTaxonomy>;
  suggestTeam(context: ITicketRoutingContext): Promise<ITicketRoutingRecommendation>;
}

/** Resolves current active team membership for Ticket read visibility. */
export interface ITicketTeamVisibilityGateway {
  listActiveTeamIdsForUser(email: string): Promise<readonly number[]>;
}

export interface ITicketSlaGateway {
  start(ticket: ITicketReadModel): Promise<ITicketReadModel["slaSnapshot"] | void>;
  /** Resolves and validates a published SLA by business code without a Project. */
  resolveOutOfScope?(input: {
    slaCode: string;
    occurredAt?: Date;
  }): Promise<{
    severityId: number;
    severityLevel?: string;
    snapshot: NonNullable<ITicketReadModel["slaSnapshot"]>;
  }>;
  /** Creates the durable Ticket-SLA relation for an OutOfScope Ticket. */
  startOutOfScope?(
    ticket: ITicketReadModel,
    slaCode?: string,
  ): Promise<ITicketReadModel["slaSnapshot"] | void>;
  /** Starts a new Project SLA after an explicit OutOfScope -> Corrected transition. */
  startCorrected?(ticket: ITicketReadModel, projectId: number, severityId: number, occurredAt?: Date): Promise<ITicketReadModel["slaSnapshot"] | void>;
  get?(ticketId: number): Promise<ITicketReadModel["slaSnapshot"]>;
  signalMilestone(ticketId: number, milestone: string, occurredAt: Date, operationKey?: string, correlationId?: string): Promise<void>;
  pause(ticketId: number, reason: string, occurredAt: Date, operationKey?: string, correlationId?: string, note?: string): Promise<void>;
  approvePause?(ticketId: number, occurredAt: Date, note?: string): Promise<string>;
  rejectPause?(ticketId: number, occurredAt: Date, note: string): Promise<void>;
  resume(ticketId: number, occurredAt: Date, operationKey?: string, correlationId?: string): Promise<void>;
}


export type TicketDynamicFormAction = "Resolve" | "Close" | "Approve" | "Escalate";
export type TicketDynamicFormValue =
  | string
  | number
  | boolean
  | readonly string[]
  | null;
export type TicketDynamicFormAnswers = Readonly<Record<string, TicketDynamicFormValue>>;

export interface ITicketDynamicFormField {
  readonly fieldCode: string;
  readonly label: string;
  readonly type: "SingleLine" | "MultipleLines" | "Choice" | "MultiChoice" | "Number" | "DateTime" | "YesNo" | "User" | "Url" | "AttachmentLink";
  readonly required: boolean;
  readonly defaultValue?: TicketDynamicFormValue;
  readonly choices?: readonly string[];
  readonly helpText?: string;
}

export interface ITicketDynamicFormContext {
  readonly ticketId: number;
  readonly action: TicketDynamicFormAction;
  readonly authorizationScope?: { readonly type: "Default" };
  readonly customerKey?: string;
  readonly projectKey?: string;
  readonly ticketTypeKey?: string;
  readonly severityCode?: string;
  readonly statusKey?: string;
}

export interface ITicketResolvedDynamicForm {
  readonly templateCode: string;
  /** FRM-owned business published release (0 = never published); never a SharePoint revision label. */
  readonly version: number;
  readonly name: string;
  readonly action: TicketDynamicFormAction;
  readonly fields: readonly ITicketDynamicFormField[];
}

export interface ITicketDynamicFormSubmission extends ITicketDynamicFormContext {
  readonly templateCode: string;
  /** Authoritative FRM business published release returned by resolveForAction. */
  readonly version: number;
  readonly answers: TicketDynamicFormAnswers;
}

export interface ITicketStoredFormResponse {
  readonly responseId: number;
  readonly ticketId: number;
  readonly templateCode: string;
  /** Business published release captured by FRM, not OData__UIVersionString/revisionLabel. */
  readonly version: number;
  readonly templateCodeVersion: string;
  readonly responseSummary: string;
  readonly fields?: readonly ITicketDynamicFormField[];
  readonly answers?: TicketDynamicFormAnswers;
  readonly submittedAt?: string;
}

export interface ITicketDynamicFormFinding {
  readonly fieldCode?: string;
  readonly code: string;
  readonly message: string;
}

export interface ITicketWorkflowFormGateway {
  resolveForAction(context: ITicketDynamicFormContext): Promise<ITicketResolvedDynamicForm>;
  validateAndStore(input: ITicketDynamicFormSubmission): Promise<{
    response?: ITicketStoredFormResponse;
    findings: readonly ITicketDynamicFormFinding[];
  }>;
  validate(
    ticketId: number,
    responseId: number,
    context: ITicketDynamicFormContext,
  ): Promise<{ valid: boolean; responseId?: number; templateCodeVersion?: string }>;
  /** Reads the exact linked immutable response snapshot; it must not resolve the current template. */
  getResponse?(ticketId: number, responseId: number): Promise<ITicketStoredFormResponse | undefined>;
}

export interface IIntakeTicketSourceGateway {
  isConfirmed(sourceId: string): Promise<boolean>;
}

export interface ITicketNotificationGateway {
  notify(event: {
    ticketId: number;
    type: string;
    actorId: string;
    templateType?: "Acknowledgement" | "Progress" | "Resolution" | "Closure" | "Escalation";
    detail?: string;
    portalAction?: string;
  }): Promise<void>;
}

export interface ITicketEmailTemplateRenderContext {
  readonly templateType: "Acknowledgement" | "Progress" | "Resolution" | "Closure" | "Escalation";
  readonly customerKey?: string;
  readonly projectKey?: string;
  readonly ticketTypeKey?: string;
  readonly severityCode?: string;
  readonly statusKey?: string;
  readonly variables: Readonly<Record<string, string | undefined>>;
}

export interface ITicketEmailTemplateRenderer {
  render(context: ITicketEmailTemplateRenderContext): Promise<{
    readonly templateType: "Acknowledgement" | "Progress" | "Resolution" | "Closure" | "Escalation";
    readonly subject: string;
    readonly body: string;
    readonly templateKey: string;
  }>;
}

/** @deprecated Use ITicketWorkflowFormGateway; kept for existing composition wiring. */
export type ITicketClosureFormGateway = ITicketWorkflowFormGateway;

export interface ITicketNotificationReadModel {
  list(ticketId: number): Promise<readonly { type: string; channel: "Email" | "Teams"; status: "Pending" | "Sent" | "Failed"; retryCount: number; error?: string }[]>;
}

