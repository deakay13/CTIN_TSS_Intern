export const SLA_POLICY_FIELDS = {
  id: "Id",
  code: "Code",
  supportProjectId: "SupportProjectId",
  severityLookup: "SeverityId",
  calendarType: "CalendarType",
  responseMinutes: "ResponseMinutes",
  onsiteMinutes: "OnsiteMinutes",
  workaroundMinutes: "WorkaroundMinutes",
  resolutionMinutes: "ResolutionMinutes",
  updateMinutes: "UpdateMinutes",
  warningPercent: "WarningPercent",
  riskPercent: "RiskPercent",
  version: "Version",
  isActive: "IsActive",
} as const;

export const SLA_DEFINITION_FIELDS = {
  id: "Id",
  code: "SlaCode",
  version: "VersionSLA",
  versionKey: "SlaCodeVersion",
  severityLookup: "SeverityId",
  calendarLookup: "CalendarId",
  responseMinutes: "ResponseMinutes",
  onsiteMinutes: "OnsiteMinutes",
  workaroundMinutes: "WorkaroundMinutes",
  resolutionMinutes: "ResolutionMinutes",
} as const;

export const PROJECT_SLA_MAPPING_FIELDS = {
  id: "Id",
  projectLookup: "ProjectId",
  severityLookup: "SeverityId",
  slaDefinitionLookup: "SlaDefinitionId",
  priority: "Priority",
  effectiveFrom: "EffectiveFrom",
  effectiveTo: "EffectiveTo",
} as const;

export const TICKET_SLA_FIELDS = {
  ticketLookup: "TicketId",
  definitionLookup: "SLADefinitionId",
  responseDueAt: "ResponseDueAt",
  onsiteDueAt: "OnsiteDueAt",
  workaroundDueAt: "WorkaroundDueAt",
  resolutionDueAt: "ResolutionDueAt",
  status: "SlaStatus",
  responseMinutesActual: "ResponseMinutesActual",
  resolutionMinutesActual: "ResolutionMinutesActual",
} as const;

export const TICKET_SLA_EVENT_FIELDS = {
  ticketSlaLookup: "TicketSLAId",
  ticketLookup: "TicketId",
  eventType: "EventType",
  occurredAt: "OccurredAt",
  idempotencyKey: "IdempotencyKey",
  previousValueJson: "PreviousValueJson",
  newValueJson: "NewValueJson",
} as const;

export const SLA_NOTIFICATION_LOG_FIELDS = {
  entityKey: "EntityKey",
  channel: "Channel",
  sourceModule: "SourceModule",
  idempotencyKey: "IdempotencyKey",
  ticketLookup: "TicketId",
  ticketSlaLookup: "TicketSLAId",
  projectLookup: "ProjectId",
  slaDefinitionLookup: "SLADefinitionId",
  warningRuleLookup: "WarningRuleId",
  target: "Target",
  actionType: "ActionType",
  status: "Status",
  recipientsJson: "RecipientsJson",
  retryCount: "RetryCount",
  maxRetries: "MaxRetries",
  nextAttemptAt: "NextAttemptAt",
  sentAt: "SentAt",
  lastError: "LastError",
} as const;

/** P0 SharePoint schema baseline confirmed by the system owner on 2026-08-03. */
export const SLA_VERIFIED_SHAREPOINT_FIELDS = {
  definitions: ["SlaCode", "VersionSLA", "SlaCodeVersion", "CalendarId", "SeverityId", "ResponseMinutes", "OnsiteMinutes", "WorkaroundMinutes", "ResolutionMinutes"],
  warnings: ["ThresholdPercent", "ActionType"],
  calendars: ["TimeZoneId"],
  calendarDays: ["Date"],
  mappings: ["ProjectId", "SeverityId", "SlaDefinitionId", "Priority", "EffectiveFrom", "EffectiveTo"],
  ticketSla: ["TicketId", "SLADefinitionId", "ResponseDueAt", "OnsiteDueAt", "WorkaroundDueAt", "ResolutionDueAt", "SlaStatus", "ResponseMinutesActual", "ResolutionMinutesActual"],
  ticketSlaEvents: ["TicketSLAId", "TicketId", "EventType", "OccurredAt", "IdempotencyKey", "PreviousValueJson", "NewValueJson"],
  notificationLogs: ["EntityKey", "Channel", "SourceModule", "IdempotencyKey", "TicketId", "TicketSLAId", "ProjectId", "SLADefinitionId", "WarningRuleId", "Target", "ActionType", "Status", "RecipientsJson", "RetryCount", "MaxRetries", "NextAttemptAt", "SentAt", "LastError"],
} as const;

/** Critical fields confirmed by the 2026-07-30 schema checklist. */
export const SLA_CONFIRMED_SHAREPOINT_SCHEMA_FIELDS = [
  "TSS_BusinessCalendarDays.CalendarId",
  "TSS_BusinessCalendarDays.DayType",
  "TSS_SLADefinitions.Status",
  "TSS_SLAWarnings.SlaDefinitionId",
  "TSS_SLAWarnings.MilestoneType",
  "TSS_TicketSLA.OnsiteDueAt",
  "TSS_TicketSLA.WorkaroundDueAt",
  "TSS_TicketSLAEvents.TicketSLAId",
] as const;

export const SLA_SHAREPOINT_SCHEMA_STATUS = {
  schemaBaselineDate: "2026-08-03",
  ownerConfirmedCriticalFieldsAdded: true,
  phaseOneSchemaGateComplete: true,
  requiresRuntimeLookupValidationBeforeProductionWrites: true,
} as const;
