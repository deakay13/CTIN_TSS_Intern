export const TICKET_FIELDS = {
  id: "Id",
  ticketNumber: "TicketCode",
  source: "Channel",
  status: "Status",
  subject: "Subject",
  description: "Description",
  requesterEmail: "RequesterEmail",
  requesterName: "RequesterName",
  customerLookup: "CustomerId",
  customerLookupId: "CustomerIdId",
  customerCode: "CustomerCode",
  projectLookup: "ProjectId",
  projectLookupId: "ProjectIdId",
  projectCode: "ProjectCode",
  deviceLookup: "DeviceId",
  deviceLookupId: "DeviceIdId",
  deviceCode: "DeviceCode",
  serialNumber: "SerialNumber",
  severityLookup: "SeverityId",
  severityLookupId: "SeverityIdId",
  priority: "Priority",
  ticketType: "TicketType",
  technologyKey: "TechnologyKey",
  assignedTeamLookup: "AssignedTeamId",
  assignedTeamLookupId: "AssignedTeamIdId",
  primaryAssignee: "PrimaryAssignee",
  primaryAssigneeId: "PrimaryAssigneeId",
  approvalStatus: "ApprovalStatus",
  waitingReason: "WaitingReason",
  customerSnapshotJson: "CustomerSnapshotJson",
  projectSnapshotJson: "ProjectSnapshotJson",
  deviceSnapshotJson: "DeviceSnapshotJson",
  slaSnapshotJson: "SlaSnapshotJson",
  rootCause: "RootCause",
  workaround: "Workaround",
  resolution: "Resolution",
  // Live SharePoint metadata (2026-08-06) uses the lower-case internal name.
  // The REST write property is the generated `<internalName>Id` lookup key.
  closureFormResponseLookup: "closureFormResponseId",
  closureFormResponseLookupId: "closureFormResponseIdId",
  firstResponseAt: "FirstResponseAt",
  onsiteAt: "OnsiteAt",
  workaroundAt: "WorkaroundAt",
  resolvedAt: "ResolvedAt",
  closedAt: "ClosedAt",
  createdAt: "Created",
  modifiedAt: "Modified",
  /** Compatibility aliases for the retired repository path. TKT uses the canonical fields above. */
  region: "Region",
  summary: "Subject",
  supportProjectId: "ProjectIdId",
  assetId: "DeviceIdId",
  slaPolicyId: "SLADefinitionIdId",
  slaJson: "SlaSnapshotJson",
  assigneeEmail: "PrimaryAssignee",
  serial: "SerialNumber",
} as const;

export const TICKET_EVENT_FIELDS = {
  ticketId: "TicketId",
  ticketIdLookupId: "TicketIdId",
  type: "ActivityType",
  content: "Content",
  durationMinutes: "DurationMinutes",
  occurredAt: "OccurredAt",
  previousValueJson: "PreviousValueJson",
  newValueJson: "NewValueJson",
  actorEmail: "ActorEmail",
  idempotencyKey: "IdempotencyKey",
  linksJson: "LinksJson",
  persistenceState: "PersistenceState",
} as const;

/**
 * Deploy-time contract for the durable Worklog extension. This is intentionally
 * metadata only: the SPFx runtime must not mutate SharePoint schema implicitly.
 * Run the approved migration/backfill before enabling these fields in production.
 */
export const TICKET_ACTIVITY_SCHEMA_MIGRATION = {
  listTitle: "TSS_TicketActivities",
  nativeAttachments: true,
  fields: {
    idempotencyKey: { internalName: "IdempotencyKey", type: "Text", required: true, unique: true, indexed: true, legacyValue: "legacy:<Id>" },
    linksJson: { internalName: "LinksJson", type: "NotePlainText", required: false, indexed: false },
    persistenceState: { internalName: "PersistenceState", type: "Choice", choices: ["Pending", "Completed"] as const, required: true, indexed: true, legacyValue: "Completed" },
  },
  activityTypeChoices: ["WorklogCorrection"] as const,
  rbacAction: "ticket.worklog.correct",
} as const;

/** Deploy-time contract for the Ticket–SLA saga ledger. The runtime must not
 * create this list implicitly; provision it and its indexes before wiring the
 * SharePoint operation adapter. */
export const TICKET_WORKFLOW_OPERATION_SCHEMA_MIGRATION = {
  listTitle: "TSS_TicketWorkflowOperations",
  fields: {
    operationKey: { internalName: "OperationKey", type: "Text", required: true, unique: true, indexed: true },
    correlationId: { internalName: "CorrelationId", type: "Text", required: true, indexed: true },
    ticketLookup: { internalName: "TicketId", type: "Lookup", required: true, indexed: true },
    operationType: { internalName: "OperationType", type: "Choice", required: true },
    payloadJson: { internalName: "PayloadJson", type: "NotePlainText", required: true },
    status: { internalName: "Status", type: "Choice", required: true, indexed: true },
    attemptCount: { internalName: "AttemptCount", type: "Number", required: true },
    nextRetryAt: { internalName: "NextRetryAt", type: "DateTime", required: false, indexed: true },
    lastError: { internalName: "LastError", type: "NotePlainText", required: false },
    startedAt: { internalName: "StartedAt", type: "DateTime", required: false },
    completedAt: { internalName: "CompletedAt", type: "DateTime", required: false },
  },
  statuses: ["Pending", "Running", "Completed", "RetryPending", "Failed", "DeadLetter"] as const,
} as const;

export const TICKET_SLA_FIELDS = {
  id: "Id",
  ticketId: "TicketId",
  ticketIdLookupId: "TicketIdId",
  slaDefinitionId: "SLADefinitionId",
  slaDefinitionIdLookupId: "SLADefinitionIdId",
  responseDueAt: "ResponseDueAt",
  onsiteDueAt: "OnsiteDueAt",
  workaroundDueAt: "WorkaroundDueAt",
  resolutionDueAt: "ResolutionDueAt",
  status: "SlaStatus",
  responseMinutesActual: "ResponseMinutesActual",
  resolutionMinutesActual: "ResolutionMinutesActual",
} as const;

export const TICKET_SLA_EVENT_FIELDS = {
  id: "Id",
  ticketId: "TicketId",
  ticketIdLookupId: "TicketIdId",
  ticketSlaId: "TicketSLAId",
  ticketSlaIdLookupId: "TicketSLAIdId",
  type: "EventType",
  occurredAt: "OccurredAt",
  idempotencyKey: "IdempotencyKey",
  previousValueJson: "PreviousValueJson",
  newValueJson: "NewValueJson",
} as const;
