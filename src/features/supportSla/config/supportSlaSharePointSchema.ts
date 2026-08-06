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
} as const;

export const TICKET_SLA_FIELDS = {
  ticketLookup: "TicketId",
  responseDueAt: "ResponseDueAt",
  onsiteDueAt: "OnsiteDueAt",
  workaroundDueAt: "WorkaroundDueAt",
  resolutionDueAt: "ResolutionDueAt",
  status: "SlaStatus",
  responseMinutesActual: "ResponseMinutesActual",
  resolutionMinutesActual: "ResolutionMinutesActual",
} as const;

export const TICKET_SLA_EVENT_FIELDS = {
  ticketLookup: "TicketId",
  ticketSlaLookup: "TicketSLAId",
  eventType: "EventType",
  idempotencyKey: "IdempotencyKey",
  previousValueJson: "PreviousValueJson",
  newValueJson: "NewValueJson",
  occurredAt: "OccurredAt",
} as const;

export const SLA_NOTIFICATION_LOG_FIELDS = {
  entityKey: "EntityKey",
  channel: "Channel",
} as const;

/**
 * Read-only schema evidence from `.agent/chema/tss-sharepoint-schema-current.json`
 * (captured 2026-07-30). Production adapters may only use these fields until
 * the SharePoint owner refreshes and approves a newer inspection result.
 */
export const SLA_VERIFIED_SHAREPOINT_FIELDS = {
  definitions: ["SlaCode", "VersionSLA", "SlaCodeVersion", "CalendarId", "SeverityId", "ResponseMinutes", "OnsiteMinutes", "WorkaroundMinutes", "ResolutionMinutes"],
  warnings: ["ThresholdPercent", "ActionType"],
  calendars: ["TimeZoneId"],
  calendarDays: ["Date"],
  mappings: ["ProjectId", "SeverityId", "SlaDefinitionId"],
  ticketSla: ["TicketId", "ResponseDueAt", "OnsiteDueAt", "WorkaroundDueAt", "ResolutionDueAt", "SlaStatus", "ResponseMinutesActual", "ResolutionMinutesActual"],
  ticketSlaEvents: ["TicketSLAId", "EventType"],
  notificationLogs: ["EntityKey", "Channel"],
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
  schemaBaselineDate: "2026-07-30",
  ownerConfirmedCriticalFieldsAdded: true,
  phaseOneSchemaGateComplete: true,
  requiresRuntimeLookupValidationBeforeProductionWrites: true,
} as const;
