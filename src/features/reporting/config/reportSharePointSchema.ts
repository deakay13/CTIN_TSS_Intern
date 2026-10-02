import {
  ENV_TSS_REPORT_SUMMARY_LIST_TITLE,
  ENV_TSS_TICKETS_LIST_TITLE,
  ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE,
  ENV_TSS_TICKET_PARTICIPANTS_LIST_TITLE,
  ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE,
  ENV_TSS_TICKET_SLA_LIST_TITLE,
} from "@config/EnvConfig";

export const REPORT_LISTS = {
  reportSummary: ENV_TSS_REPORT_SUMMARY_LIST_TITLE,
  tickets: ENV_TSS_TICKETS_LIST_TITLE,
  ticketActivities: ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE,
  ticketParticipants: ENV_TSS_TICKET_PARTICIPANTS_LIST_TITLE,
  ticketSlaEvents: ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE,
  ticketSla: ENV_TSS_TICKET_SLA_LIST_TITLE,
} as const;

export const REPORT_SUMMARY_FIELDS = {
  periodKey: "PeriodKey",
  metricJson: "MetricJson",
  cacheKey: "CacheKey",
  buildStatus: "BuildStatus",
  buildLeaseUntil: "BuildLeaseUntil",
  buildOwnerEmail: "BuildOwnerEmail",
} as const;

export const REPORT_TICKET_FIELDS = {
  id: "Id",
  ticketCode: "TicketCode",
  subject: "Subject",
  status: "Status",
  priority: "Priority",
  requesterEmail: "RequesterEmail",
  requesterName: "RequesterName",
  customer: "CustomerId",
  project: "ProjectId",
  serialNumber: "SerialNumber",
  scopeResolutionState: "ScopeResolutionState",
  assignedTeam: "AssignedTeamId",
  ticketType: "TicketType",
  created: "Created",
  firstResponseAt: "FirstResponseAt",
  resolvedAt: "ResolvedAt",
  closedAt: "ClosedAt",
  resolution: "Resolution",
  severity: "SeverityId",
  primaryAssignee: "PrimaryAssignee",
  author: "Author",
} as const;

/** Internal names verified in the current TSS_TicketParticipants schema. */
export const REPORT_TICKET_PARTICIPANT_FIELDS = {
  ticket: "TicketId",
  participantKey: "ParticipantKey",
  isActive: "IsActive",
} as const;

export const REPORT_TICKET_SLA_FIELDS = {
  id: "Id",
  ticketId: "TicketId",
  slaStatus: "SlaStatus",
  resolutionDueAt: "ResolutionDueAt",
} as const;

export const REPORT_SLA_EVENT_FIELDS = {
  id: "Id",
  ticketId: "TicketId",
  ticketSlaId: "TicketSLAId",
  eventType: "EventType",
  occurredAt: "OccurredAt",
} as const;

export const REPORT_ACTIVITY_FIELDS = {
  id: "Id",
  ticketId: "TicketId",
  activityType: "ActivityType",
  persistenceState: "PersistenceState",
  occurredAt: "OccurredAt",
  previousValueJson: "PreviousValueJson",
  newValueJson: "NewValueJson",
} as const;

// These activity kinds can persist a Ticket status transition.
export const REPORT_STATUS_ACTIVITY_TYPES = ["Status", "Assign", "Approval"] as const;

export const REPORT_ACTIVITY_PERSISTENCE_STATES = {
  completed: "Completed",
} as const;

export const REPORT_PAGE_SIZE = 500;
/** Keeps OData URL length and lookup predicates bounded for related report facts. */
export const REPORT_SOURCE_ID_CHUNK_SIZE = 50;
/**
 * Upper bound on the raw (pre-encoding) length of a single $filter clause.
 * A wide data scope (many customer/project/team ids) shrinks how many
 * ticket ids can safely share a chunk, so callers must size chunks against
 * the actual filter string rather than a raw id count alone. Sized from the
 * observed failure: a 50-ticket-id chunk plus a 31-customer-id scope
 * produced a 1203-char raw filter that URL-encoded to ~1850 chars and, with
 * $select/$expand/$orderby overhead (~560 chars), a ~2410-char request URL
 * — over IIS's default 2048 maxQueryStringLength. 800 raw chars keeps the
 * encoded request comfortably under that default even with the fixed
 * overhead included.
 */
export const REPORT_SOURCE_MAX_FILTER_LENGTH = 800;
export const REPORT_PARTICIPANT_SCOPE_MAX_TICKET_IDS = 100;
export const REPORT_MAX_TICKETS = 5000;
export const REPORT_MAX_RELATED_ROWS = 25000;
export const REPORT_MAX_ELAPSED_MS = 60000;
export const REPORT_LEASE_MS = 120000;
