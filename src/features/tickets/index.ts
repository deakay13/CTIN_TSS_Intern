export {
  canTransitionTicketStatus,
  getAllowedTicketTransitions,
  default as TicketWorkflowService,
} from "./services/TicketWorkflowService";
export { default as SlaClockService } from "./services/SlaClockService";
export { default as BusinessHoursSlaCalendar } from "./services/BusinessHoursSlaCalendar";
export {
  default as TicketNumberService,
  TICKET_CODE_PREFIX,
  TICKET_CODE_PATTERN,
} from "./services/TicketNumberService";
export { default as TicketContextResolutionService } from "./services/TicketContextResolutionService";
export { default as TicketEventRepository } from "./repositories/TicketEventRepository";
export { default as TicketRepository } from "./repositories/TicketRepository";
export { TicketCreatePage } from "./pages/createPage/TicketCreatePage";
export { TicketCreateRoutePage } from "./pages/createPage/TicketCreateRoutePage";
export type {
  IAssignTicketCommand,
  IChangeTicketStatusCommand,
  ICloseTicketCommand,
  IResolveTicketCommand,
  ITriageTicketCommand,
} from "./services/TicketWorkflowService";
export type { ITicket } from "./models/ITicket";
export type { ITicketEvent } from "./models/ITicketEvent";
export type { ITicketEventRepository, ITicketRepository } from "./models/ITicketRepository";
export type { ITicketNumberRepository } from "./models/ITicketNumberRepository";
export type { IAllocateTicketNumberInput } from "./services/TicketNumberService";
export {
  SERVICE_WINDOW_STATUSES,
  TICKET_CONTEXT_ISSUES,
  type IResolveTicketContextInput,
  type IResolvedTicketContext,
  type ITicketSlaPolicyResolver,
  type ServiceWindowStatus,
  type TicketContextIssue,
} from "./services/TicketContextResolutionService";
export type { ITicketCommands } from "./models/ITicketCommands";
export {
  TKT_STATUSES,
  TKT_WAITING_REASONS,
  type IChangeTicketStatusCommand as ICanonicalChangeTicketStatusCommand,
  type ICreateTicketCommand,
  type IAssignTicketCommand as ICanonicalAssignTicketCommand,
  type IApprovalCommand,
  type ITicketActionCommand,
  type IMilestoneCommand,
  type IWorklogCommand,
  type ICorrectWorklogCommand,
  type IRetryWorklogAttachmentsCommand,
  type IWorklogLink,
  type IWorklogAttachmentInput,
  type ITicketWorklogInput,
  type ITicketActivityWriteResult,
  type TicketActivityPersistenceState,
  type IResolveTicketCommand as ICanonicalResolveTicketCommand,
  type ITicketActor,
  type ITicketCommandMeta,
  type ITicketCommandResult,
  type ITicketCommandService,
  type ITicketQueryService,
  type ITicketReadModel,
  type TktStatus,
  type TktWaitingReason,
  type TicketPriority,
  type ITicketCustomerSnapshot,
  type ITicketProjectSnapshot,
  type ITicketDeviceSnapshot,
  type ITicketSlaSnapshot,
  type ITicketWorkflowCapabilities,
} from "./contracts/ITicketContracts";
export {
  TICKET_PERMISSION_ACTION_CODES,
  TICKET_PERMISSION_ACTION_CODE_LIST,
  type ITicketAuthorizationDecision,
  type ITicketAuthorizationResource,
  type ITicketAuthorizationSnapshot,
  type ITicketRuntimeAccess,
  type TicketPermissionActionCode,
} from "./contracts/TicketAuthorization";
export type {
  IIntakeTicketSourceGateway,
  ITicketAccessGateway,
  ITicketClosureFormGateway,
  ITicketWorkflowFormGateway,
  ITicketMasterDataGateway,
  ITicketNotificationGateway,
  ITicketEmailTemplateRenderer,
  ITicketEmailTemplateRenderContext,
  ITicketRoutingGateway,
  ITicketRoutingContext,
  ITicketRoutingRecommendation,
  ITicketRoutingTeamMatch,
  ITicketTechnologyOption,
  ITicketSlaGateway,
  IMasterDataSnapshot,
  ITicketCatalogGateway,
  ITicketParticipantGateway,
  ITicketActivityQuery,
  ITicketActivityRecord,
  ITicketApprovalQuery,
  ITicketSlaReadGateway,
  ITicketSlaBatchReadResult,
  ITicketSlaReadIssue,
  TicketSlaRelationState,
  IAuthorizedTicketQueryGateway,
  ITicketNotificationReadModel,
  ITicketAttachmentGateway,
  ITicketActivityAttachmentGateway,
} from "./contracts/ITicketDependencyGateways";
export {
  canTransitionTktStatus,
  evaluateTktTransition,
  getAllowedTktTransitions,
  type ITransitionCheck,
  type ITransitionDecision,
} from "./services/policies/TicketTransitionPolicy";
export { TicketCommandService, type ITicketCommandStore } from "./services/TicketCommandService";
export { TicketQueryService } from "./services/TicketQueryService";
export { default as SharePointTicketStore } from "./adapters/sharepointAdapter/SharePointTicketStore";
export { default as SharePointTicketParticipantRepository, type TicketParticipantRole } from "./adapters/sharepointAdapter/SharePointTicketParticipantRepository";
export {
  DependencyNotConfiguredError,
  NotConfiguredClosureFormGateway,
  NotConfiguredIntakeGateway,
  createTicketActor,
  type ITicketDependencyAdapters,
  type ITicketDependencyOverrides,
} from "./adapters/TicketDependencyAdapters";
export type {
  ITicketAssetOption,
  ITicketCategoryOption,
  ITicketTriageCommand,
  ITicketTriageOption,
  ITicketTriageSelection,
} from "./models/ITicketTriage";
export type {
  IBusinessHoursSlaCalendar,
  ISlaCalendar,
  ISlaClock,
  ISlaDeadlineInput,
  ISlaStateInput,
} from "./models/ISlaClock";
export type { IBusinessHoursSlaCalendarOptions } from "./services/BusinessHoursSlaCalendar";
export {
  TicketCreateAdapter,
  TicketQueueAdapter,
  TicketDetailAdapter,
  TicketCatalogAdapter,
  mapReadModelToTicket,
  mapReadModelToQueueItem,
  mapCanonicalStatusToUiStatus,
  mapCatalogSeverities,
  mapCatalogPriorities,
  mapCatalogTicketTypes,
  getWorkflowCapabilities,
  type ITicketUiRuntime,
  type ITicketWorkflowCapabilitiesGateway,
} from "./adapters/TicketUiAdapters";
export { TicketRoutingAdapter } from "./adapters/TicketRoutingAdapter";
export { SharePointTicketCatalogGateway } from "./adapters/sharepointAdapter/SharePointTicketCatalogGateway";
export { SharePointTicketActivityQuery } from "./adapters/sharepointAdapter/SharePointTicketActivityQuery";
export { SharePointTicketSlaReadGateway } from "./adapters/sharepointAdapter/SharePointTicketSlaReadGateway";
export { SharePointAuthorizedTicketQueryGateway } from "./adapters/sharepointAdapter/SharePointAuthorizedTicketQueryGateway";
export { SharePointTicketWorkflowCapabilities } from "./adapters/sharepointAdapter/SharePointTicketWorkflowCapabilities";
export {
  SharePointTicketAccessGateway,
  SharePointTicketMasterDataGateway,
  SharePointTicketSlaGateway,
  SharePointTicketNotificationGateway,
  SharePointTicketAttachmentGateway,
  SharePointTicketActivityAttachmentGateway,
} from "./adapters/sharepointAdapter/SharePointTicketDependencyAdapters";
export { default as TicketRuntimeAccessResolver } from "./adapters/sharepointAdapter/TicketRuntimeAccessResolver";
export {
  TICKET_EMAIL_TEMPLATE_TYPES,
  TICKET_NOTIFICATION_EVENT_TYPES,
  getTicketEmailTemplateType,
  type TicketEmailTemplateType,
  type TicketNotificationEventType,
} from "./services/policies/ticketEmailTemplatePolicy";
