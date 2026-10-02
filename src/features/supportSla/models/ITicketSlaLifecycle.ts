import type { TicketSeverity } from "@features/supportCore";

import type { IBusinessCalendar } from "./IBusinessCalendar";
import type { ISlaProjectSlaMapping } from "./ISlaMapping";
import type { ISlaPolicyAdministrationRecord } from "./ISlaPolicyAdministration";
import type {
  ISlaProjectionCalendar,
  ITicketSla,
  TicketSlaTarget,
} from "./ITicketSla";
import type { ISlaPauseRecord, ISlaRecalculationAudit } from "./ISlaControlWorkflow";

export const TICKET_SLA_LIFECYCLE_STATES = [
  "NotStarted",
  "OnTrack",
  "AtRisk",
  "Breached",
  "Met",
  // Kept as a technical creation failure so the command boundary can return
  // a clear configuration error. It is not a valid TSS_TicketSLA.SlaStatus.
  "NotConfigured",
] as const;
export type TicketSlaLifecycleState = (typeof TICKET_SLA_LIFECYCLE_STATES)[number];

export const TICKET_SLA_EVENT_TYPES = [
  "SLA_STARTED",
  "SLA_NOT_CONFIGURED",
  "FIRST_RESPONSE_RECORDED",
  "ONSITE_RECORDED",
  "WORKAROUND_RECORDED",
  "TICKET_RESOLVED",
  "TICKET_CLOSED",
  "TICKET_REOPENED",
  "TICKET_CANCELLED",
  "SLA_WARNING",
  "SLA_AT_RISK",
  "SLA_BREACHED",
  "SLA_MET",
  "SLA_PAUSE_REQUESTED",
  "SLA_PAUSE_APPROVED",
  "SLA_PAUSE_REJECTED",
  "SLA_PAUSED",
  "SLA_RESUMED",
  "SLA_RECALCULATED",
] as const;
export type TicketSlaEventType = (typeof TICKET_SLA_EVENT_TYPES)[number];

export interface ITicketSlaCalendarSnapshot {
  id?: number;
  code: string;
  name: string;
  timeZone: string;
  workingPeriods: IBusinessCalendar["workingPeriods"];
  holidays: IBusinessCalendar["holidays"];
  specialWorkdays?: IBusinessCalendar["specialWorkdays"];
}

export interface ITicketSlaActuals {
  firstResponseAt?: Date;
  onsiteAt?: Date;
  workaroundAt?: Date;
  responseMinutesActual?: number;
  resolvedAt?: Date;
  cancelledAt?: Date;
  closedAt?: Date;
  resolutionMinutesActual?: number;
}

export interface ITicketSlaSnapshot {
  id?: number;
  ticketId: number;
  ticketCode: string;
  /** Immutable SharePoint definition lookup used to rehydrate the snapshot after refresh. */
  policyId?: number;
  policyCode?: string;
  policyRevisionLabel?: string;
  /** @deprecated Compatibility projection for legacy ticket consumers. */
  policyVersion?: number;
  /** @deprecated Legacy composite key; new snapshots do not generate it. */
  slaCodeVersion?: string;
  projectId: number;
  /** SharePoint ProjectId lookup display value (ProjectCode). */
  projectCode?: string;
  /** SharePoint project display name resolved from the ProjectId lookup. */
  projectName?: string;
  severity: TicketSeverity;
  /** Current TSS_Tickets.Status hydrated by the runtime workspace. */
  ticketStatus?: string;
  /** Current ticket participants hydrated for queue metrics and filtering. */
  primaryAssigneeEmail?: string;
  createdByEmail?: string;
  state: TicketSlaLifecycleState;
  projection?: ITicketSla;
  persistedDueAt?: Partial<Record<TicketSlaTarget, Date>>;
  calendarSnapshot?: ITicketSlaCalendarSnapshot;
  actuals: ITicketSlaActuals;
  activePause?: ISlaPauseRecord;
  pauseHistory: readonly ISlaPauseRecord[];
  lastRecalculation?: ISlaRecalculationAudit;
  nextSlaActionAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface ITicketSlaEvent {
  id?: number;
  eventKey: string;
  ticketSlaId?: number;
  ticketId: number;
  ticketCode: string;
  projectId: number;
  projectCode?: string;
  projectName?: string;
  type: TicketSlaEventType;
  occurredAt: Date;
  actor: string;
  target?: TicketSlaTarget;
  state: TicketSlaLifecycleState;
  detail?: string;
  /** Immutable audit payloads persisted to TSS_TicketSLAEvents. */
  previousValueJson?: string;
  newValueJson?: string;
}

export interface ITicketSlaAggregate {
  snapshot: ITicketSlaSnapshot;
  events: readonly ITicketSlaEvent[];
}

export interface IStartTicketSlaInput {
  ticketId: number;
  ticketCode: string;
  projectId: number;
  severity: TicketSeverity;
  openedAt: Date;
  actor: string;
  priority?: number;
  ticketType?: string;
  policies: readonly ISlaPolicyAdministrationRecord[];
  mappings: readonly ISlaProjectSlaMapping[];
  projectionCalendar?: ISlaProjectionCalendar;
  businessCalendar?: IBusinessCalendar;
  warningPercent?: number;
  riskPercent?: number;
  resolveAt?: Date;
}

export interface ITicketSlaTargetReadModel {
  target: TicketSlaTarget;
  targetMinutes: number;
  dueAt: Date;
  remainingMinutes: number;
  state: TicketSlaLifecycleState;
  actualAt?: Date;
}

export interface ITicketSlaReadModel {
  ticketId: number;
  ticketCode: string;
  policyCode?: string;
  policyRevisionLabel?: string;
  /** @deprecated Compatibility projection for legacy reporting. */
  policyVersion?: number;
  calendarName?: string;
  timeZone?: string;
  state: TicketSlaLifecycleState;
  targets: readonly ITicketSlaTargetReadModel[];
  events: readonly ITicketSlaEvent[];
}

export interface ITicketSlaRepository {
  getAll?(): Promise<readonly ITicketSlaSnapshot[]>;
  getDueForNotificationEvaluation?(
    asOf: Date,
    batchSize: number,
  ): Promise<readonly ITicketSlaSnapshot[]>;
  getByTicketId(ticketId: number): Promise<ITicketSlaSnapshot | undefined>;
  save(snapshot: ITicketSlaSnapshot): Promise<ITicketSlaSnapshot>;
}

export interface ITicketSlaEventRepository {
  getAll?(): Promise<readonly ITicketSlaEvent[]>;
  getByTicketSlaId(ticketSlaId: number, ticketId: number): Promise<readonly ITicketSlaEvent[]>;
  append(event: ITicketSlaEvent): Promise<ITicketSlaEvent>;
}
