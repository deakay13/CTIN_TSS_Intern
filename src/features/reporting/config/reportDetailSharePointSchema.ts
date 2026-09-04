import {
  ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE,
  ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE,
  ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE,
  ENV_TSS_TICKET_SLA_LIST_TITLE,
  ENV_TSS_TICKETS_LIST_TITLE,
} from "@config/EnvConfig";

export const REPORT_DETAIL_LISTS = {
  slaDefinitions: ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  notificationLogs: ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE,
  tickets: ENV_TSS_TICKETS_LIST_TITLE,
  ticketActivities: ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE,
  ticketSlaEvents: ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE,
  ticketSla: ENV_TSS_TICKET_SLA_LIST_TITLE,
} as const;

export const REPORT_DETAIL_TICKET_FIELDS = {
  id: "Id",
  ticketCode: "TicketCode",
  status: "Status",
  customer: "CustomerId",
  project: "ProjectId",
  serialNumber: "SerialNumber",
  scopeResolutionState: "ScopeResolutionState",
  assignedTeam: "AssignedTeamId",
  primaryAssignee: "PrimaryAssignee",
  severity: "SeverityId",
  created: "Created",
  resolvedAt: "ResolvedAt",
  closedAt: "ClosedAt",
  ticketType: "TicketType",
} as const;

export const REPORT_DETAIL_SLA_FIELDS = {
  id: "Id",
  ticket: "TicketId",
  definition: "SLADefinitionId",
  policyRevisionLabel: "PolicyRevisionLabel",
  status: "SlaStatus",
  responseMinutesActual: "ResponseMinutesActual",
  resolutionMinutesActual: "ResolutionMinutesActual",
  responseDueAt: "ResponseDueAt",
  resolutionDueAt: "ResolutionDueAt",
} as const;

export const REPORT_DETAIL_SLA_DEFINITION_FIELDS = {
  id: "Id",
  code: "SlaCode",
  revisionLabel: "OData__UIVersionString",
  severity: "SeverityId",
} as const;

// These internal names are confirmed by the existing REP-0 source schema.
// WorklogCorrection rows reuse PreviousValueJson/NewValueJson for immutable
// correction-chain metadata; no new lookup is required by the reporting path.
export const REPORT_DETAIL_ACTIVITY_FIELDS = {
  id: "Id",
  ticket: "TicketId",
  activityType: "ActivityType",
  durationMinutes: "DurationMinutes",
  occurredAt: "OccurredAt",
  previousValueJson: "PreviousValueJson",
  newValueJson: "NewValueJson",
} as const;

export const REPORT_DETAIL_SLA_EVENT_FIELDS = {
  id: "Id",
  ticket: "TicketId",
  ticketSla: "TicketSLAId",
  eventType: "EventType",
  occurredAt: "OccurredAt",
} as const;

export const REPORT_DETAIL_NOTIFICATION_FIELDS = {
  id: "Id",
  sourceModule: "SourceModule",
  ticket: "TicketId",
  ticketSla: "TicketSLAId",
  actionType: "ActionType",
  status: "Status",
  sentAt: "SentAt",
} as const;

/** TSS_NotificationLogs.ActionType choices that represent an SLA escalation (excludes plain "Warn"). */
export const REPORT_DETAIL_ESCALATION_ACTION_TYPES = ["L1", "L2", "L3", "Leadership"] as const;

export const REPORT_DETAIL_PAGE_SIZE = 200;
