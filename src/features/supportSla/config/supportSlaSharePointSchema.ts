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
  revisionLabel: "OData__UIVersionString",
  effectiveFrom: "EffectiveFrom",
  effectiveTo: "EffectiveTo",
  legacyVersion: "VersionSLA",
  legacyVersionKey: "SlaCodeVersion",
  severityLookup: "SeverityId",
  calendarLookup: "CalendarId",
  responseMinutes: "ResponseMinutes",
  onsiteMinutes: "OnsiteMinutes",
  workaroundMinutes: "WorkaroundMinutes",
  resolutionMinutes: "ResolutionMinutes",
} as const;

export type SlaSchemaChangeAction = "Add" | "Alter";

export interface ISlaSchemaColumnChange {
  listTitle: "TSS_SLADefinitions" | "TSS_TicketSLA";
  internalName: string;
  action: SlaSchemaChangeAction;
  fieldType: "Text" | "Number" | "DateTime";
  /** Target schema after backfill, not the nullable migration bootstrap. */
  required: boolean;
  indexed: boolean;
  unique: boolean;
  note: string;
}

/**
 * Approved Phase 0 target schema. Provision new required fields as nullable,
 * backfill and validate first, then apply the target Required value.
 */
export const SLA_PHASE_ZERO_SCHEMA_DELTA:
readonly ISlaSchemaColumnChange[] = [
  {
    listTitle: "TSS_SLADefinitions",
    internalName: "SlaCode",
    action: "Alter",
    fieldType: "Text",
    required: true,
    indexed: true,
    unique: true,
    note: "Một mã SLA tương ứng một item ổn định; phải xử lý mã trùng trước khi bật unique.",
  },
  {
    listTitle: "TSS_SLADefinitions",
    internalName: "EffectiveFrom",
    action: "Add",
    fieldType: "DateTime",
    required: true,
    indexed: true,
    unique: false,
    note: "Lưu UTC; tạo nullable, backfill dữ liệu hợp lệ rồi mới bật Required.",
  },
  {
    listTitle: "TSS_SLADefinitions",
    internalName: "EffectiveTo",
    action: "Add",
    fieldType: "DateTime",
    required: false,
    indexed: true,
    unique: false,
    note: "Nullable nghĩa là vô thời hạn; khoảng hiệu lực dùng quy tắc [from, to).",
  },
  {
    listTitle: "TSS_SLADefinitions",
    internalName: "VersionSLA",
    action: "Alter",
    fieldType: "Number",
    required: false,
    indexed: false,
    unique: false,
    note: "Legacy read-only trong migration; luồng mới không ghi và không dùng để tính version.",
  },
  {
    listTitle: "TSS_SLADefinitions",
    internalName: "SlaCodeVersion",
    action: "Alter",
    fieldType: "Text",
    required: false,
    indexed: false,
    unique: false,
    note: "Legacy read-only; bỏ Required/Unique trước khi luồng mới tạo item không có giá trị này.",
  },
  {
    listTitle: "TSS_TicketSLA",
    internalName: "PolicyRevisionLabel",
    action: "Add",
    fieldType: "Text",
    required: false,
    indexed: false,
    unique: false,
    note: "Bắt buộc theo nghiệp vụ khi ticket đã resolve SLA; để nullable cho ticket legacy/NotConfigured.",
  },
  {
    listTitle: "TSS_TicketSLA",
    internalName: "ResponseMinutesSnapshot",
    action: "Add",
    fieldType: "Number",
    required: false,
    indexed: false,
    unique: false,
    note: "Bắt buộc theo nghiệp vụ khi policy có response target; triển khai ghi/đọc ở Phase 3.",
  },
  {
    listTitle: "TSS_TicketSLA",
    internalName: "WorkaroundMinutesSnapshot",
    action: "Add",
    fieldType: "Number",
    required: false,
    indexed: false,
    unique: false,
    note: "Nullable khi policy không có workaround target; triển khai ghi/đọc ở Phase 3.",
  },
  {
    listTitle: "TSS_TicketSLA",
    internalName: "ResolutionMinutesSnapshot",
    action: "Add",
    fieldType: "Number",
    required: false,
    indexed: false,
    unique: false,
    note: "Bắt buộc theo nghiệp vụ khi policy có resolution target; triển khai ghi/đọc ở Phase 3.",
  },
] as const;

export const SLA_PHASE_ZERO_VERSIONING_REQUIREMENT = {
  listTitle: "TSS_SLADefinitions",
  enableVersioning: true,
  enableMinorVersions: false,
  revisionSource: "VersionLabel",
  updateStrategy: "StableItemWithEtag",
} as const;

export const PROJECT_SLA_MAPPING_FIELDS = {
  id: "Id",
  projectLookup: "ProjectId",
  severityLookup: "SeverityId",
  slaDefinitionLookup: "SlaDefinitionId",
} as const;

export const TICKET_SLA_FIELDS = {
  ticketLookup: "TicketId",
  policyRevisionLabel: "PolicyRevisionLabel",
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
  phaseZeroTargetSchemaDefined: true,
  phaseZeroMigrationApplied: false,
  phaseOneEffectiveFieldsVerified: false,
  requiresRuntimeLookupValidationBeforeProductionWrites: true,
} as const;
