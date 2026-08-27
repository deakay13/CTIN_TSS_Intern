export const SLA_POLICY_FIELDS = {
  id: "Id",
  code: "Code",
  supportProjectId: "SupportProjectId",
  severityLookup: "SeverityId",
  calendarType: "CalendarType",
  responseMinutes: "ResponseMinutes",
  onsiteMinutes: "OnsiteHours",
  workaroundMinutes: "WorkaroundHours",
  resolutionMinutes: "ResolutionDays",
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
  calendarLookup: "CalendarId",
  severityLookup: "SeverityId",
  description: "Description",
  responseMinutes: "ResponseMinutes",
  onsiteHours: "OnsiteHours",
  workaroundHours: "WorkaroundHours",
  resolutionDays: "ResolutionDays",
} as const;

export const BUSINESS_CALENDAR_FIELDS = {
  id: "Id",
  title: "Title",
  code: "CalendarCode",
  name: "CalendarName",
  timeZoneId: "TimeZoneId",
  status: "Status",
} as const;

export const BUSINESS_CALENDAR_DAY_FIELDS = {
  id: "Id",
  title: "Title",
  date: "Date",
  endDate: "EndDate",
  dayType: "DayType",
  calendarLookup: "CalendarId",
  exceptionLookup: "ExceptionId",
  exceptionKey: "CalendarExceptionKey",
  dateKey: "CalendarDateKey",
} as const;

export const CALENDAR_EXCEPTION_FIELDS = {
  id: "Id",
  title: "Title",
  code: "ExceptionCode",
  name: "ExceptionName",
  dayType: "DayType",
  date: "Date",
  endDate: "EndDate",
  dateKey: "ExceptionDateKey",
  status: "Status",
  description: "Description",
} as const;

export const BUSINESS_CALENDAR_PERIOD_FIELDS = {
  id: "Id",
  title: "Title",
  calendarLookup: "CalendarId",
  weekday: "Weekday",
  startMinuteOfDay: "StartMinuteOfDay",
  endMinuteOfDay: "EndMinuteOfDay",
  periodOrder: "PeriodOrder",
  periodKey: "PeriodKey",
} as const;

export interface IBusinessCalendarSchemaColumnChange {
  listTitle:
    | "TSS_BusinessCalendars"
    | "TSS_BusinessCalendarDays"
    | "TSS_BusinessCalendarPeriods"
    | "TSS_CalendarExceptions";
  internalName: string;
  fieldType: "Text" | "Number" | "DateTime" | "Choice" | "Lookup" | "Note";
  required: boolean;
  indexed: boolean;
  unique: boolean;
  lookupDisplayField?: string;
  note: string;
}

/** Target contract for the calendar lists used by SLA Definitions. */
export const BUSINESS_CALENDAR_SCHEMA_CONTRACT:
  readonly IBusinessCalendarSchemaColumnChange[] = [
  {
    listTitle: "TSS_BusinessCalendars",
    internalName: "CalendarCode",
    fieldType: "Text",
    required: true,
    indexed: true,
    unique: true,
    note: "Business key; do not use SharePoint Title as the calendar code.",
  },
  {
    listTitle: "TSS_BusinessCalendars",
    internalName: "CalendarName",
    fieldType: "Text",
    required: true,
    indexed: true,
    unique: false,
    note: "Display name; Title is a system compatibility field only.",
  },
  {
    listTitle: "TSS_BusinessCalendars",
    internalName: "TimeZoneId",
    fieldType: "Text",
    required: true,
    indexed: true,
    unique: false,
    note: "Canonical IANA timezone identifier, for example Asia/Ho_Chi_Minh or UTC.",
  },
  {
    listTitle: "TSS_BusinessCalendars",
    internalName: "Status",
    fieldType: "Choice",
    required: true,
    indexed: true,
    unique: false,
    note: "Allowed values: Draft, Published, Archived.",
  },
  {
    listTitle: "TSS_BusinessCalendarDays",
    internalName: "CalendarId",
    fieldType: "Lookup",
    required: true,
    indexed: true,
    unique: false,
    lookupDisplayField: "CalendarCode",
    note: "Lookup to TSS_BusinessCalendars; display field should be CalendarCode.",
  },
  {
    listTitle: "TSS_BusinessCalendarDays",
    internalName: "ExceptionId",
    fieldType: "Lookup",
    required: true,
    indexed: true,
    unique: false,
    lookupDisplayField: "ExceptionName",
    note: "Lookup to TSS_CalendarExceptions; the calendar exception catalog is the source of truth.",
  },
  {
    listTitle: "TSS_BusinessCalendarDays",
    internalName: "CalendarExceptionKey",
    fieldType: "Text",
    required: true,
    indexed: true,
    unique: true,
    note: "System key: {CalendarItemId}|{ExceptionItemId}; prevents assigning one exception twice to the same calendar.",
  },
  {
    listTitle: "TSS_BusinessCalendarDays",
    internalName: "Date",
    fieldType: "DateTime",
    required: true,
    indexed: true,
    unique: false,
    note: "Date-only exception date.",
  },
  {
    listTitle: "TSS_BusinessCalendarDays",
    internalName: "EndDate",
    fieldType: "DateTime",
    required: true,
    indexed: true,
    unique: false,
    note: "Inclusive date-only exception end date; legacy single-day rows use the same value as Date.",
  },
  {
    listTitle: "TSS_BusinessCalendarDays",
    internalName: "DayType",
    fieldType: "Choice",
    required: true,
    indexed: true,
    unique: false,
    note: "Allowed values: Holiday, SpecialWorkday.",
  },
  {
    listTitle: "TSS_BusinessCalendarDays",
    internalName: "CalendarDateKey",
    fieldType: "Text",
    required: true,
    indexed: true,
    unique: true,
    note: "System key: {CalendarItemId}|{yyyy-MM-dd}, where yyyy-MM-dd is Date (range start).",
  },
  {
    listTitle: "TSS_BusinessCalendarPeriods",
    internalName: "CalendarId",
    fieldType: "Lookup",
    required: true,
    indexed: true,
    unique: false,
    lookupDisplayField: "CalendarCode",
    note: "Lookup to TSS_BusinessCalendars; display as CalendarCode. Runtime resolves the actual lookup internal name because the display name may have been renamed.",
  },
  {
    listTitle: "TSS_BusinessCalendarPeriods",
    internalName: "Weekday",
    fieldType: "Choice",
    required: true,
    indexed: true,
    unique: false,
    note: "Monday through Sunday.",
  },
  {
    listTitle: "TSS_BusinessCalendarPeriods",
    internalName: "StartMinuteOfDay",
    fieldType: "Number",
    required: true,
    indexed: false,
    unique: false,
    note: "Integer from 0 through 1439.",
  },
  {
    listTitle: "TSS_BusinessCalendarPeriods",
    internalName: "EndMinuteOfDay",
    fieldType: "Number",
    required: true,
    indexed: false,
    unique: false,
    note: "Integer from 1 through 1440 and greater than StartMinuteOfDay.",
  },
  {
    listTitle: "TSS_BusinessCalendarPeriods",
    internalName: "PeriodOrder",
    fieldType: "Number",
    required: true,
    indexed: true,
    unique: false,
    note: "Integer order within a weekday; required even when a weekday has one period.",
  },
  {
    listTitle: "TSS_BusinessCalendarPeriods",
    internalName: "PeriodKey",
    fieldType: "Text",
    required: true,
    indexed: true,
    unique: true,
    note: "System key: {CalendarItemId}|{Weekday}|{PeriodOrder}.",
  },
  {
    listTitle: "TSS_CalendarExceptions",
    internalName: "ExceptionCode",
    fieldType: "Text",
    required: true,
    indexed: true,
    unique: true,
    note: "Stable reusable exception business key.",
  },
  {
    listTitle: "TSS_CalendarExceptions",
    internalName: "ExceptionName",
    fieldType: "Text",
    required: true,
    indexed: true,
    unique: false,
    note: "Business display name; do not use SharePoint Title as the name.",
  },
  {
    listTitle: "TSS_CalendarExceptions",
    internalName: "DayType",
    fieldType: "Choice",
    required: true,
    indexed: true,
    unique: false,
    note: "Allowed values: Holiday, SpecialWorkday.",
  },
  {
    listTitle: "TSS_CalendarExceptions",
    internalName: "Date",
    fieldType: "DateTime",
    required: true,
    indexed: true,
    unique: false,
    note: "Date-only range start.",
  },
  {
    listTitle: "TSS_CalendarExceptions",
    internalName: "EndDate",
    fieldType: "DateTime",
    required: true,
    indexed: true,
    unique: false,
    note: "Inclusive date-only range end.",
  },
  {
    listTitle: "TSS_CalendarExceptions",
    internalName: "ExceptionDateKey",
    fieldType: "Text",
    required: true,
    indexed: true,
    unique: true,
    note: "System key: {DayType}|{yyyy-MM-dd}|{yyyy-MM-dd}.",
  },
  {
    listTitle: "TSS_CalendarExceptions",
    internalName: "Status",
    fieldType: "Choice",
    required: true,
    indexed: true,
    unique: false,
    note: "Allowed values: Draft, Published, Archived.",
  },
  {
    listTitle: "TSS_CalendarExceptions",
    internalName: "Description",
    fieldType: "Note",
    required: false,
    indexed: false,
    unique: false,
    note: "Optional exception notes.",
  },
] as const;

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
  priority: "Priority",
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
  nextSlaActionAt: "NextSlaActionAt",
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
  idempotencyKey: "IdempotencyKey",
  channel: "Channel",
  status: "Status",
  nextAttemptAt: "NextAttemptAt",
} as const;

/**
 * Read-only schema evidence from the live SharePoint inspection captured at
 * `.agent/schema/tss-sharepoint-all-columns-live-2026-08-24T03-20-30-068Z.json`.
 */
export const SLA_VERIFIED_SHAREPOINT_FIELDS = {
  definitions: ["SlaCode", "Description", "CalendarId", "SeverityId", "ResponseMinutes", "OnsiteHours", "WorkaroundHours", "ResolutionDays", "Status", "EffectiveFrom", "EffectiveTo"],
  warnings: ["MilestoneType", "ThresholdMinutes", "ActionType", "RecipientTargets"],
  calendars: ["CalendarCode", "CalendarName", "TimeZoneId", "Status"],
  calendarDays: ["CalendarId", "ExceptionId", "CalendarExceptionKey", "Date", "EndDate", "DayType", "CalendarDateKey"],
  calendarExceptions: ["ExceptionCode", "ExceptionName", "DayType", "Date", "EndDate", "ExceptionDateKey", "Status", "Description"],
  calendarPeriods: ["CalendarId", "Weekday", "StartMinuteOfDay", "EndMinuteOfDay", "PeriodOrder", "PeriodKey"],
  mappings: ["ProjectId", "SeverityId", "SlaDefinitionId", "Priority"],
  ticketSla: ["TicketId", "ResponseDueAt", "OnsiteDueAt", "WorkaroundDueAt", "ResolutionDueAt", "SlaStatus", "ResponseMinutesActual", "ResolutionMinutesActual", "NextSlaActionAt"],
  ticketSlaEvents: ["TicketSLAId", "EventType"],
  notificationLogs: ["EntityKey", "IdempotencyKey", "TicketId", "TicketSLAId", "ProjectId", "SLADefinitionId", "WarningRuleId", "Target", "ActionType", "Channel", "RecipientsJson", "Status", "RetryCount", "MaxRetries", "NextAttemptAt", "SentAt", "LastError", "SourceModule"],
} as const;

/** Critical fields confirmed by the 2026-07-30 schema checklist. */
export const SLA_CONFIRMED_SHAREPOINT_SCHEMA_FIELDS = [
  "TSS_BusinessCalendars.CalendarCode",
  "TSS_BusinessCalendars.CalendarName",
  "TSS_BusinessCalendars.TimeZoneId",
  "TSS_BusinessCalendars.Status",
  "TSS_BusinessCalendarDays.CalendarId",
  "TSS_BusinessCalendarDays.ExceptionId",
  "TSS_BusinessCalendarDays.CalendarExceptionKey",
  "TSS_BusinessCalendarDays.CalendarDateKey",
  "TSS_BusinessCalendarDays.DayType",
  "TSS_BusinessCalendarPeriods.CalendarId",
  "TSS_BusinessCalendarPeriods.Weekday",
  "TSS_BusinessCalendarPeriods.StartMinuteOfDay",
  "TSS_BusinessCalendarPeriods.EndMinuteOfDay",
  "TSS_BusinessCalendarPeriods.PeriodOrder",
  "TSS_BusinessCalendarPeriods.PeriodKey",
  "TSS_CalendarExceptions.ExceptionCode",
  "TSS_CalendarExceptions.ExceptionName",
  "TSS_CalendarExceptions.DayType",
  "TSS_CalendarExceptions.Date",
  "TSS_CalendarExceptions.EndDate",
  "TSS_CalendarExceptions.ExceptionDateKey",
  "TSS_CalendarExceptions.Status",
  "TSS_CalendarExceptions.Description",
  "TSS_SLADefinitions.Status",
  "TSS_SLAWarnings.SlaDefinitionId",
  "TSS_SLAWarnings.MilestoneType",
  "TSS_TicketSLA.OnsiteDueAt",
  "TSS_TicketSLA.WorkaroundDueAt",
  "TSS_TicketSLA.NextSlaActionAt",
  "TSS_TicketSLAEvents.TicketSLAId",
  "TSS_NotificationLogs.IdempotencyKey",
  "TSS_NotificationLogs.Status",
  "TSS_NotificationLogs.NextAttemptAt",
] as const;

export const SLA_SHAREPOINT_SCHEMA_STATUS = {
  schemaBaselineDate: "2026-07-30",
  ownerConfirmedCriticalFieldsAdded: true,
  phaseZeroTargetSchemaDefined: true,
  phaseZeroMigrationApplied: false,
  phaseOneEffectiveFieldsVerified: false,
  requiresRuntimeLookupValidationBeforeProductionWrites: true,
} as const;
