import { REPORT_STATUS_ACTIVITY_TYPES } from "../config/reportSharePointSchema";
import type {
  IReportSlaEventFact,
  IReportStatusActivityFact,
  IReportTicketFact,
  IReportTicketSlaFact,
  ReportSlaStatus,
  ReportScopeResolutionState,
  ReportTicketStatus,
  ReportTicketType,
} from "../domain/models/ReportFacts";
import type {
  IReportSummaryEnvelope,
  IReportSummaryRecord,
  ReportBuildStatus,
} from "../domain/models/ReportSummary";
import type { IReportQuery } from "../domain/models/ReportQuery";
import ReportSummarySerializer from "../services/ReportSummarySerializer";
import { mapSharePointTicketStatus } from "./ReportTicketStatusChoiceMapper";
import ReportSourceRowValidationError, {
  isReportSourceRowValidationError,
} from "./ReportSourceRowValidationError";
import type {
  IReportSourceValidationDiagnostic,
  ReportSourceValidationReason,
} from "../domain/models/ReportDataQuality";

const SLA_STATUSES: readonly ReportSlaStatus[] = [
  "Not Started",
  "On Track",
  "At Risk",
  "Breached",
  "Met",
];

const TICKET_TYPES: readonly ReportTicketType[] = [
  "Incident",
  "Software",
  "Service Request",
];
const SCOPE_RESOLUTION_STATES: readonly ReportScopeResolutionState[] = [
  "Matched",
  "NeedsReview",
  "OutOfScope",
  "Corrected",
];

const SLA_EVENT_TYPES: readonly IReportSlaEventFact["eventType"][] = [
  "START",
  "WARN",
  "PAUSE",
  "RESUME",
  "BREACH",
  "MET",
];

const BUILD_STATUSES: readonly ReportBuildStatus[] = [
  "Ready",
  "Calculating",
  "Failed",
];

const UTC_ISO_INSTANT_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

export class ReportSharePointMapper {
  public mapTicket(row: Record<string, unknown>): IReportTicketFact {
    const ticketId = this.rawPositiveId(row.Id);
    return this.withRowIdentity(row, ticketId, () => {
      const severity = this.requiredRecord(
        row.SeverityId,
        "TSS_Tickets.SeverityId",
      );
      const closedAt = this.optionalIsoDate(
        row.ClosedAt,
        "TSS_Tickets.ClosedAt",
      );
      const resolvedAt = this.optionalIsoDate(
        row.ResolvedAt,
        "TSS_Tickets.ResolvedAt",
      );
      const createdAt = this.requiredIsoDate(
        row.Created,
        "TSS_Tickets.Created",
      );
      const currentStatus = this.requiredTicketStatus(
        row.Status,
        "TSS_Tickets.Status",
      );
      const customer = this.isRecord(row.CustomerId) ? row.CustomerId : undefined;
      const project = this.isRecord(row.ProjectId) ? row.ProjectId : undefined;
      const subject = this.optionalString(row.Subject);
      const priority = this.optionalString(row.Priority);
      const requesterName = this.optionalString(row.RequesterName);
      const requesterEmail = this.optionalString(row.RequesterEmail);
      const firstResponseAt = this.optionalIsoDate(
        row.FirstResponseAt,
        "TSS_Tickets.FirstResponseAt",
      );
      const resolution = this.optionalRichText(row.Resolution);
      const customerName = customer
        ? this.optionalString(customer.CustomerName) ?? this.optionalString(customer.Title)
        : undefined;
      const projectName = project
        ? this.optionalString(project.ProjectName) ?? this.optionalString(project.Title)
        : undefined;
      const scopeResolutionState = row.ScopeResolutionState === undefined || row.ScopeResolutionState === null || row.ScopeResolutionState === ""
        ? undefined
        : this.requiredChoice(
          row.ScopeResolutionState,
          SCOPE_RESOLUTION_STATES,
          "TSS_Tickets.ScopeResolutionState",
        );
      const customerId = scopeResolutionState === "OutOfScope"
        ? this.optionalLookupId(row, "CustomerId", "TSS_Tickets")
        : this.requiredLookupId(row, "CustomerId", "TSS_Tickets");
      const projectId = scopeResolutionState === "OutOfScope"
        ? this.optionalLookupId(row, "ProjectId", "TSS_Tickets")
        : this.requiredLookupId(row, "ProjectId", "TSS_Tickets");

      const assignee = row.PrimaryAssignee;
      const primaryAssigneeEmail =
        assignee === undefined || assignee === null
          ? undefined
          : this.requiredString(
            this.requiredRecord(
              assignee,
              "TSS_Tickets.PrimaryAssignee",
            ).EMail,
            "TSS_Tickets.PrimaryAssignee.EMail",
          );

      return {
        id: this.requiredNumber(row.Id, "TSS_Tickets.Id"),
        ticketCode: this.requiredString(
          row.TicketCode,
          "TSS_Tickets.TicketCode",
        ),
        ...(subject ? { subject } : {}),
        ...(priority ? { priority } : {}),
        ...(requesterName ? { requesterName } : {}),
        ...(requesterEmail ? { requesterEmail } : {}),
        createdAt,
        ...(firstResponseAt ? { firstResponseAt } : {}),
        resolvedAt,
        closedAt,
        ...(resolution ? { resolution } : {}),
        currentStatus,
        customerId,
        customerCode: customer ? this.optionalString(customer.CustomerCode) : undefined,
        ...(customerName ? { customerName } : {}),
        projectId,
        projectCode: project ? this.optionalString(project.ProjectCode) : undefined,
        ...(projectName ? { projectName } : {}),
        serialNumber: this.optionalString(row.SerialNumber),
        scopeResolutionState,
        assignedTeamId: this.optionalLookupId(
          row,
          "AssignedTeamId",
          "TSS_Tickets",
        ),
        ticketType: this.requiredChoice(
          row.TicketType,
          TICKET_TYPES,
          "TSS_Tickets.TicketType",
        ),
        severityCode: this.optionalString(severity.SeverityCode) ?? "UNKNOWN",
        ...(this.optionalPositiveNumber(severity.Level) === undefined
          ? {}
          : { severityLevel: this.optionalPositiveNumber(severity.Level) }),
        primaryAssigneeId: this.optionalLookupId(
          row,
          "PrimaryAssignee",
          "TSS_Tickets",
        ),
        primaryAssigneeEmail,
      };
    });
  }

  public mapTicketSla(
    row: Record<string, unknown>,
  ): IReportTicketSlaFact {
    return this.withRowIdentity(row, this.rawLookupId(row, "TicketId"), () => {
      const resolutionDueAt = this.optionalIsoDate(
        row.ResolutionDueAt,
        "TSS_TicketSLA.ResolutionDueAt",
      );
      return {
        id: this.requiredNumber(row.Id, "TSS_TicketSLA.Id"),
        ticketId: this.requiredLookupId(
          row,
          "TicketId",
          "TSS_TicketSLA",
        ),
        currentStatus: this.requiredChoice(
          row.SlaStatus,
          SLA_STATUSES,
          "TSS_TicketSLA.SlaStatus",
        ),
        ...(resolutionDueAt ? { resolutionDueAt } : {}),
      };
    });
  }

  public mapSlaEvent(
    row: Record<string, unknown>,
  ): IReportSlaEventFact {
    return this.withRowIdentity(row, this.rawLookupId(row, "TicketId"), () => {
      this.requiredLookupId(
        row,
        "TicketSLAId",
        "TSS_TicketSLAEvents",
      );
      return {
        id: this.requiredNumber(row.Id, "TSS_TicketSLAEvents.Id"),
        ticketId: this.requiredLookupId(
          row,
          "TicketId",
          "TSS_TicketSLAEvents",
        ),
        occurredAt: this.requiredIsoDate(
          row.OccurredAt,
          "TSS_TicketSLAEvents.OccurredAt",
        ),
        eventType: this.requiredChoice(
          row.EventType,
          SLA_EVENT_TYPES,
          "TSS_TicketSLAEvents.EventType",
        ),
      };
    });
  }

  public mapStatusActivity(
    row: Record<string, unknown>,
  ): IReportStatusActivityFact | undefined {
    return this.withRowIdentity(row, this.rawLookupId(row, "TicketId"), () => {
      this.requiredChoice(
        row.ActivityType,
        REPORT_STATUS_ACTIVITY_TYPES,
        "TSS_TicketActivities.ActivityType",
      );
      if (this.isStatusTransitionAudit(row.NewValueJson, row.ActivityType)) return undefined;
      const previous = this.parseStatusJson(
        row.PreviousValueJson,
        "PreviousValueJson",
      );
      const next = this.parseStatusJson(
        row.NewValueJson,
        "NewValueJson",
      );
      return {
        id: this.requiredNumber(
          row.Id,
          "TSS_TicketActivities.Id",
        ),
        ticketId: this.requiredLookupId(
          row,
          "TicketId",
          "TSS_TicketActivities",
        ),
        occurredAt: this.requiredIsoDate(
          row.OccurredAt,
          "TSS_TicketActivities.OccurredAt",
        ),
        previousStatus: previous,
        newStatus: next,
      };
    });
  }

  public mapSummary(
    row: Record<string, unknown>,
  ): IReportSummaryRecord {
    const buildStatus = this.requiredChoice(
      row.BuildStatus,
      BUILD_STATUSES,
      "TSS_ReportSummary.BuildStatus",
    );
    const metricJson = this.requiredString(
      row.MetricJson,
      "TSS_ReportSummary.MetricJson",
    );
    let envelope: IReportSummaryEnvelope;
    try {
      const parsed: unknown = JSON.parse(metricJson);
      if (!this.isRecord(parsed) || parsed.schemaVersion !== 1) {
        throw new Error("invalid");
      }
      const result = new ReportSummarySerializer().deserialize(
        metricJson,
        {
          expectedQuery: parsed.query as IReportQuery,
          buildStatus,
        },
      );
      if (result.ok === false) {
        throw new Error(result.message);
      }
      envelope = result.value;
    } catch (error) {
      throw new Error("TSS_ReportSummary.MetricJson is invalid.");
    }

    const metadata = this.isRecord(row.__metadata)
      ? row.__metadata
      : undefined;
    const etag = row["@odata.etag"] ?? metadata?.etag;
    const editor = this.isRecord(row.Editor) ? row.Editor : undefined;

    return {
      id: this.requiredNumber(row.Id, "TSS_ReportSummary.Id"),
      etag: this.requiredString(etag, "TSS_ReportSummary.ETag"),
      cacheKey: this.requiredString(
        row.CacheKey,
        "TSS_ReportSummary.CacheKey",
      ),
      periodKey: this.requiredString(
        row.PeriodKey,
        "TSS_ReportSummary.PeriodKey",
      ),
      buildStatus,
      buildLeaseUntil: this.optionalIsoDate(
        row.BuildLeaseUntil,
        "TSS_ReportSummary.BuildLeaseUntil",
      ),
      buildOwnerEmail: this.optionalString(row.BuildOwnerEmail),
      modified: this.optionalIsoDate(
        row.Modified,
        "TSS_ReportSummary.Modified",
      ),
      editorDisplayName: editor
        ? this.optionalString(editor.Title)
        : undefined,
      envelope,
    };
  }

  private parseStatusJson(
    value: unknown,
    field: string,
  ): ReportTicketStatus {
    const context = `TSS_TicketActivities.${field}`;
    try {
      let rawStatus: unknown = value;
      if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed.startsWith("{") || trimmed.startsWith('"')) {
          try {
            const parsed: unknown = JSON.parse(trimmed);
            if (this.isRecord(parsed)) {
              rawStatus = this.statusFromRecord(parsed) ?? trimmed;
            } else if (typeof parsed === "string") {
              rawStatus = parsed;
            } else {
              rawStatus = trimmed;
            }
          } catch (_e) {
            rawStatus = trimmed;
          }
        } else {
          rawStatus = trimmed;
        }
      } else if (this.isRecord(value)) {
        rawStatus = this.statusFromRecord(value) ?? value;
      }
      const mapped = mapSharePointTicketStatus(rawStatus);
      if (!mapped && field === "PreviousValueJson") {
        return "New";
      }
      return this.requiredTicketStatus(rawStatus, context);
    } catch (error) {
      if (field === "PreviousValueJson") {
        return "New";
      }
      if (isReportSourceRowValidationError(error)) {
        throw error.withDiagnostic(this.describeStatusValue(value));
      }
      throw error;
    }
  }

  private describeStatusValue(value: unknown): IReportSourceValidationDiagnostic {
    if (value === undefined || value === null) {
      return { valueShape: "empty" };
    }
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) return { valueShape: "empty" };
      if (!trimmed.startsWith("{") && !trimmed.startsWith('"')) {
        return { valueShape: "plainText" };
      }
      try {
        return this.describeParsedStatusValue(JSON.parse(trimmed));
      } catch (_error) {
        return { valueShape: "invalidJson" };
      }
    }
    if (this.isRecord(value)) return this.describeParsedStatusValue(value);
    return { valueShape: "invalidType" };
  }

  private describeParsedStatusValue(value: unknown): IReportSourceValidationDiagnostic {
    if (typeof value === "string") return { valueShape: "jsonString" };
    if (!this.isRecord(value)) return { valueShape: "jsonObject" };

    if (typeof value.status === "string") {
      return {
        valueShape: "statusEnvelope",
        statusSource: "status",
        statusCandidate: this.statusCandidate(value.status),
      };
    }
    const changes = value.changes;
    if (this.isRecord(changes) && typeof changes.status === "string") {
      return {
        valueShape: "transitionJournal",
        statusSource: "changes.status",
        statusCandidate: this.statusCandidate(changes.status),
      };
    }
    if (typeof value.targetStatus === "string") {
      return {
        valueShape: "transitionJournal",
        statusSource: "targetStatus",
        statusCandidate: this.statusCandidate(value.targetStatus),
      };
    }
    return { valueShape: "jsonObject" };
  }

  private statusFromRecord(value: Record<string, unknown>): string | undefined {
    if (typeof value.status === "string") return value.status;
    if (typeof value.Value === "string") return value.Value;
    const changes = value.changes;
    if (this.isRecord(changes) && typeof changes.status === "string") {
      return changes.status;
    }
    return typeof value.targetStatus === "string" ? value.targetStatus : undefined;
  }

  public isStatusTransitionAudit(value: unknown, activityType: unknown = "Status"): boolean {
    let parsed: unknown = value;
    if (typeof value === "string") {
      try {
        parsed = JSON.parse(value);
      } catch (_error) {
        return false;
      }
    }
    if (!this.isRecord(parsed)) return false;
    if (typeof parsed.operationKey === "string" &&
      (parsed.outcome === "RetryRequired" || parsed.outcome === "Superseded")) {
      return true;
    }
    const slaStep = parsed.slaStep;
    const hasStatus = this.statusFromRecord(parsed) !== undefined;
    if (hasStatus) return false;
    // Assignment/approval audits without a status change are not transitions.
    if (activityType === "Assign" || activityType === "Approval") return true;

    const isOutOfScopeSlaStart = parsed.operationType === "CreateOutOfScopeSla" &&
      this.isRecord(slaStep) && slaStep.kind === "startOutOfScope";
    const isScopeCorrection = parsed.operationType === "ScopeCorrection" &&
      parsed.actionCode === "ticket.status.update";
    return (this.isRecord(slaStep) && slaStep.kind === "milestone") ||
      isOutOfScopeSlaStart ||
      isScopeCorrection;
  }

  private statusCandidate(value: string): string | undefined {
    const candidate = value.trim();
    return candidate.length > 0 && candidate.length <= 64
      ? candidate
      : undefined;
  }


  private requiredLookupId(
    row: Record<string, unknown>,
    field: string,
    list: string,
  ): number {
    const expanded = row[field];
    if (this.isRecord(expanded)) {
      return this.requiredLookupNumber(
        expanded.Id,
        `${list}.${field}`,
      );
    }
    return this.requiredLookupNumber(
      row[`${field}Id`],
      `${list}.${field}`,
    );
  }

  private optionalLookupId(
    row: Record<string, unknown>,
    field: string,
    list: string,
  ): number | undefined {
    const expanded = row[field];
    const fallback = row[`${field}Id`];
    if (
      (expanded === undefined || expanded === null) &&
      (fallback === undefined || fallback === null)
    ) {
      return undefined;
    }
    if (this.isRecord(expanded)) {
      return this.requiredLookupNumber(expanded.Id, `${list}.${field}`);
    }
    if (expanded !== undefined && expanded !== null) {
      this.failField(`${list}.${field}`, "INVALID_LOOKUP", "required");
    }
    return this.requiredLookupNumber(fallback, `${list}.${field}`);
  }

  private requiredIsoDate(value: unknown, field: string): string {
    if (value === undefined || value === null || value === "") {
      this.failField(field, "REQUIRED_FIELD_MISSING", "invalid");
    }
    if (typeof value !== "string") this.failField(field, "INVALID_FIELD_TYPE", "invalid");
    if (!UTC_ISO_INSTANT_PATTERN.test(value)) this.failField(field, "INVALID_DATE", "invalid");
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) {
      this.failField(field, "INVALID_DATE", "invalid");
    }
    return date.toISOString();
  }

  private optionalIsoDate(
    value: unknown,
    field: string,
  ): string | undefined {
    return value === undefined || value === null
      ? undefined
      : this.requiredIsoDate(value, field);
  }

  private requiredNumber(value: unknown, field: string): number {
    if (value === undefined || value === null) {
      this.failField(field, "REQUIRED_FIELD_MISSING", "required");
    }
    if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
      this.failField(field, "INVALID_FIELD_TYPE", "required");
    }
    return value;
  }

  private requiredLookupNumber(value: unknown, field: string): number {
    if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
      this.failField(field, "INVALID_LOOKUP", "required");
    }
    return value;
  }

  private requiredString(value: unknown, field: string): string {
    if (value === undefined || value === null || value === "") {
      this.failField(field, "REQUIRED_FIELD_MISSING", "required");
    }
    if (typeof value !== "string") this.failField(field, "INVALID_FIELD_TYPE", "required");
    if (value.trim().length === 0) this.failField(field, "REQUIRED_FIELD_MISSING", "required");
    return value;
  }

  private optionalString(value: unknown): string | undefined {
    return typeof value === "string" && value.trim().length > 0
      ? value
      : undefined;
  }

  private optionalRichText(value: unknown): string | undefined {
    const richText = this.optionalString(value);
    if (!richText) return undefined;

    const plainText = richText
      .replace(/<\s*br\s*\/?\s*>/gi, "\n")
      .replace(/<\s*\/\s*(?:div|p|li)\s*>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;|&#160;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, "\"")
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&#(\d+);/g, (_match, code: string) => String.fromCharCode(Number(code)))
      .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) => String.fromCharCode(parseInt(code, 16)))
      .replace(/\r\n?/g, "\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n[ \t]+/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim();

    return plainText || undefined;
  }

  private requiredChoice<T extends string>(
    value: unknown,
    choices: readonly T[],
    field: string,
  ): T {
    if (value === undefined || value === null || value === "") {
      this.failField(field, "REQUIRED_FIELD_MISSING", "invalid");
    }
    if (typeof value !== "string") this.failField(field, "INVALID_FIELD_TYPE", "invalid");
    if (choices.indexOf(value as T) < 0) this.failField(field, "UNSUPPORTED_CHOICE", "invalid");
    return value as T;
  }

  private requiredTicketStatus(
    value: unknown,
    field: string,
  ): ReportTicketStatus {
    const status = mapSharePointTicketStatus(value);
    if (!status) {
      const reason = value === undefined || value === null || value === ""
        ? "REQUIRED_FIELD_MISSING"
        : typeof value === "string"
          ? "UNSUPPORTED_CHOICE"
          : "INVALID_FIELD_TYPE";
      this.failField(field, reason, "invalid");
    }
    return status;
  }

  private requiredRecord(
    value: unknown,
    field: string,
  ): Record<string, unknown> {
    if (!this.isRecord(value)) {
      this.failField(field, "INVALID_LOOKUP", "required");
    }
    return value;
  }

  private optionalPositiveNumber(value: unknown): number | undefined {
    return typeof value === "number" && Number.isInteger(value) && value > 0
      ? value
      : undefined;
  }

  private withRowIdentity<T>(
    row: Record<string, unknown>,
    ticketId: number | undefined,
    map: () => T,
  ): T {
    try {
      return map();
    } catch (error) {
      if (!isReportSourceRowValidationError(error)) throw error;
      throw error.withIdentity(this.rawPositiveId(row.Id), ticketId);
    }
  }

  private rawLookupId(row: Record<string, unknown>, field: string): number | undefined {
    const expanded = row[field];
    return this.isRecord(expanded)
      ? this.rawPositiveId(expanded.Id)
      : this.rawPositiveId(row[`${field}Id`]);
  }

  private rawPositiveId(value: unknown): number | undefined {
    return typeof value === "number" && Number.isInteger(value) && value > 0
      ? value
      : undefined;
  }

  private failField(
    field: string,
    reason: ReportSourceValidationReason,
    summaryFailure: "required" | "invalid",
  ): never {
    const separator = field.indexOf(".");
    const listCode = separator > 0 ? field.slice(0, separator) : "REP";
    if (listCode === "TSS_ReportSummary") {
      throw new Error(`${field} is ${summaryFailure}.`);
    }
    const fieldCode = separator > 0 ? field.slice(separator + 1) : field;
    throw new ReportSourceRowValidationError(listCode, fieldCode, reason);
  }

  private isRecord(
    value: unknown,
  ): value is Record<string, unknown> {
    return (
      typeof value === "object" &&
      value !== null &&
      !Array.isArray(value)
    );
  }
}

export default ReportSharePointMapper;
