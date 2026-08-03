import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type {
  IReportDateRange,
  IReportFilter,
  IReportQuery,
} from "../domain/models/ReportQuery";
import type { IReportSavedFilterEnvelope } from "../domain/models/ReportSavedView";
import ReportSavedViewPolicy from "../domain/policies/ReportSavedViewPolicy";
import ReportFilterOptionService from "./ReportFilterOptionService";
import ReportQueryService, { isSupportedUtcIsoInstant } from "./ReportQueryService";

const FILTER_FIELDS = [
  "regionKeys",
  "customerCodes",
  "projectCodes",
  "teamKeys",
  "assigneeEmails",
  "ticketTypeKeys",
  "severityKeys",
  "statusKeys",
  "slaStatusKeys",
] as const;

export class ReportSavedViewSerializer {
  private readonly policy = new ReportSavedViewPolicy();

  public constructor(
    private readonly queryService: ReportQueryService,
    private readonly optionService: ReportFilterOptionService,
  ) {}

  public serialize(query: IReportQuery): string {
    const normalized = this.queryService.normalize(query);
    return JSON.stringify({
      schemaVersion: 1,
      dateRange: normalized.dateRange,
      filter: normalized.filter,
    });
  }

  public parse(value: string): IReportSavedFilterEnvelope {
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch (_error) {
      this.throwInvalid();
    }

    if (!this.isRecord(parsed) || !this.hasExactKeys(parsed, ["schemaVersion", "dateRange", "filter"]) ||
      parsed.schemaVersion !== 1 || !this.isValidDateRange(parsed.dateRange) ||
      !this.isValidFilter(parsed.filter)) {
      this.throwInvalid();
    }

    return {
      schemaVersion: 1,
      dateRange: parsed.dateRange,
      filter: parsed.filter,
    };
  }

  public restore(filterJson: string, currentOptions: IReportFilterOptionSnapshot): IReportQuery {
    const envelope = this.parse(filterJson);
    const sanitized = this.policy.sanitizeFilter(envelope.filter, currentOptions);
    let normalized: IReportQuery;
    try {
      normalized = this.queryService.normalize({
        dateRange: envelope.dateRange,
        scope: { all: true },
        filter: sanitized,
      });
    } catch (_error) {
      this.throwInvalid();
    }
    this.optionService.resolve(normalized.filter, currentOptions);
    return normalized;
  }

  private isValidDateRange(value: unknown): value is IReportDateRange {
    return this.isRecord(value) && this.hasExactKeys(value, ["fromInclusive", "toExclusive", "timeZone"]) &&
      value.timeZone === "Asia/Ho_Chi_Minh" &&
      isSupportedUtcIsoInstant(value.fromInclusive) &&
      isSupportedUtcIsoInstant(value.toExclusive) &&
      Date.parse(value.fromInclusive) < Date.parse(value.toExclusive);
  }

  private isValidFilter(value: unknown): value is IReportFilter {
    return this.isRecord(value) && this.hasExactKeys(value, FILTER_FIELDS) &&
      FILTER_FIELDS.every((field) => {
        const values = value[field];
        return Array.isArray(values) && this.isDenseArray(values) &&
          values.every((part) => typeof part === "string");
      });
  }

  private hasExactKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
    const keys = Object.keys(value);
    return keys.length === expected.length && expected.every((key) => key in value);
  }

  private isDenseArray(value: readonly unknown[]): boolean {
    for (let index = 0; index < value.length; index += 1) {
      if (!(index in value)) return false;
    }
    return true;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private throwInvalid(): never {
    throw new Error("INVALID_SAVED_VIEW");
  }
}

export default ReportSavedViewSerializer;
