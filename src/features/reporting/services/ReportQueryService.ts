import type {
  IReportDateRange,
  IReportFilter,
  IReportQuery,
} from "../domain/models/ReportQuery";

export const REPORT_CACHE_KEY_ALGORITHM_VERSION = 2;

export interface IReportHashProvider {
  sha256Hex(value: string): Promise<string>;
}

export class BrowserSha256HashProvider implements IReportHashProvider {
  public async sha256Hex(value: string): Promise<string> {
    const bytes = new TextEncoder().encode(value);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((part) => part.toString(16).padStart(2, "0"))
      .join("");
  }
}

const REPORT_TIME_ZONE = "Asia/Ho_Chi_Minh";
const UTC_PLUS_SEVEN_MS = 7 * 60 * 60 * 1000;
const UTC_ISO_INSTANT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const FILTER_FIELDS: readonly (keyof IReportFilter)[] = [
  "regionKeys",
  "customerCodes",
  "projectCodes",
  "teamKeys",
  "assigneeEmails",
  "ticketTypeKeys",
  "severityKeys",
  "statusKeys",
  "slaStatusKeys",
];

export function isSupportedUtcIsoInstant(value: unknown): value is string {
  if (typeof value !== "string" || !UTC_ISO_INSTANT_PATTERN.test(value)) return false;

  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

export class ReportQueryService {
  public createDefaultQuery(now: Date): IReportQuery {
    if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
      this.throwInvalid();
    }

    const localNow = new Date(now.getTime() + UTC_PLUS_SEVEN_MS);
    const currentDayStartLocal = new Date(Date.UTC(
      localNow.getUTCFullYear(),
      localNow.getUTCMonth(),
      localNow.getUTCDate(),
    ));
    const firstIncludedDayStartLocal = new Date(currentDayStartLocal.getTime());
    firstIncludedDayStartLocal.setUTCDate(firstIncludedDayStartLocal.getUTCDate() - 29);

    return this.normalize({
      dateRange: {
        fromInclusive: new Date(firstIncludedDayStartLocal.getTime() - UTC_PLUS_SEVEN_MS).toISOString(),
        toExclusive: now.toISOString(),
        timeZone: REPORT_TIME_ZONE,
      },
      filter: this.createEmptyFilter(),
    });
  }

  public normalize(query: IReportQuery): IReportQuery {
    if (!this.isRecord(query)) {
      this.throwInvalid();
    }
    if (Object.prototype.hasOwnProperty.call(query, "scope")) this.throwInvalid();

    return {
      dateRange: this.normalizeDateRange(query.dateRange),
      filter: this.normalizeFilter(query.filter),
    };
  }

  public async createCacheKey(
    query: IReportQuery,
    hashProvider: IReportHashProvider = new BrowserSha256HashProvider(),
    schemaVersion = REPORT_CACHE_KEY_ALGORITHM_VERSION,
    scopeFingerprint = "all",
  ): Promise<string> {
    if (!Number.isInteger(schemaVersion) || schemaVersion <= 0 || !hashProvider ||
      typeof hashProvider.sha256Hex !== "function") {
      this.throwInvalid();
    }

    const normalized = this.normalize(query);
    if (typeof scopeFingerprint !== "string" || scopeFingerprint.trim().length === 0) this.throwInvalid();
    const hash = await hashProvider.sha256Hex(this.createCanonicalPayload(
      normalized,
      schemaVersion,
      scopeFingerprint.trim(),
    ));
    if (!/^[a-f0-9]{64}$/i.test(hash)) this.throwInvalid();

    return `REP${schemaVersion}:${hash.toLowerCase()}`;
  }

  private normalizeDateRange(value: unknown): IReportDateRange {
    if (!this.isRecord(value) || value.timeZone !== REPORT_TIME_ZONE ||
      !isSupportedUtcIsoInstant(value.fromInclusive) || !isSupportedUtcIsoInstant(value.toExclusive) ||
      Date.parse(value.fromInclusive) >= Date.parse(value.toExclusive)) {
      this.throwInvalid();
    }

    return {
      fromInclusive: value.fromInclusive,
      toExclusive: value.toExclusive,
      timeZone: REPORT_TIME_ZONE,
    };
  }

  private normalizeFilter(value: unknown): IReportFilter {
    if (!this.isRecord(value)) this.throwInvalid();

    const normalized = {} as Record<keyof IReportFilter, readonly string[]>;
    FILTER_FIELDS.forEach((field) => {
      const values = value[field];
      if (!Array.isArray(values) || values.some((part) => typeof part !== "string")) {
        this.throwInvalid();
      }

      normalized[field] = Array.from(new Set(values
        .map((part) => part.trim())
        .filter((part) => part.length > 0)
        .map((part) => field === "assigneeEmails" ? part.toLowerCase() : part)))
        .sort(this.compareStrings);
    });

    return normalized as IReportFilter;
  }

  private createCanonicalPayload(
    query: IReportQuery,
    schemaVersion: number,
    scopeFingerprint: string,
  ): string {
    return JSON.stringify({
      schemaVersion,
      query: {
        dateRange: {
          fromInclusive: query.dateRange.fromInclusive,
          toExclusive: query.dateRange.toExclusive,
          timeZone: query.dateRange.timeZone,
        },
        scopeFingerprint,
        filter: {
          regionKeys: query.filter.regionKeys,
          customerCodes: query.filter.customerCodes,
          projectCodes: query.filter.projectCodes,
          teamKeys: query.filter.teamKeys,
          assigneeEmails: query.filter.assigneeEmails,
          ticketTypeKeys: query.filter.ticketTypeKeys,
          severityKeys: query.filter.severityKeys,
          statusKeys: query.filter.statusKeys,
          slaStatusKeys: query.filter.slaStatusKeys,
        },
      },
    });
  }

  private createEmptyFilter(): IReportFilter {
    return {
      regionKeys: [], customerCodes: [], projectCodes: [], teamKeys: [], assigneeEmails: [],
      ticketTypeKeys: [], severityKeys: [], statusKeys: [], slaStatusKeys: [],
    };
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private compareStrings(left: string, right: string): number {
    return left < right ? -1 : left > right ? 1 : 0;
  }

  private throwInvalid(): never {
    throw new Error("REPORT_QUERY_INVALID");
  }
}

export default ReportQueryService;
