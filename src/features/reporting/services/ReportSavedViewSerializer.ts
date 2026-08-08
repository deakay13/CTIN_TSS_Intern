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
    } catch (jsonErr) {
      console.error("[TSS_SAVED_VIEW_PARSE_JSON_INVALID]", JSON.stringify({
        rawFilterJson: value,
        error: jsonErr instanceof Error ? jsonErr.message : String(jsonErr),
      }, null, 2));
      this.throwInvalid();
    }

    const isRec = this.isRecord(parsed);
    const expectedKeys = ["schemaVersion", "dateRange", "filter"];
    const actualKeys = isRec ? Object.keys(parsed as Record<string, unknown>) : [];
    const exactKeysOk = isRec && this.hasExactKeys(parsed as Record<string, unknown>, expectedKeys);
    const schemaVersionOk = isRec && (parsed as Record<string, unknown>).schemaVersion === 1;
    const dateRangeOk = isRec && this.isValidDateRange((parsed as Record<string, unknown>).dateRange);
    const filterOk = isRec && this.isValidFilter((parsed as Record<string, unknown>).filter);

    if (!isRec || !exactKeysOk || !schemaVersionOk || !dateRangeOk || !filterOk) {
      console.error("[TSS_SAVED_VIEW_PARSE_VALIDATION_FAILED]", JSON.stringify({
        rawFilterJson: value,
        parsedObject: parsed,
        validation: {
          isRecord: isRec,
          exactKeysOk,
          expectedKeys,
          actualKeys,
          schemaVersionOk,
          dateRangeOk,
          filterOk,
        },
      }, null, 2));
      this.throwInvalid();
    }

    return {
      schemaVersion: 1,
      dateRange: (parsed as Record<string, unknown>).dateRange as IReportDateRange,
      filter: (parsed as Record<string, unknown>).filter as IReportFilter,
    };
  }

  public restore(filterJson: string, currentOptions: IReportFilterOptionSnapshot): IReportQuery {
    console.log("[TSS_SAVED_VIEW_RESTORE_START]", JSON.stringify({
      filterJson,
      currentOptionsKeys: Object.keys(currentOptions || {}),
    }, null, 2));

    const envelope = this.parse(filterJson);
    console.log("[TSS_SAVED_VIEW_PARSED_ENVELOPE]", JSON.stringify(envelope, null, 2));

    const sanitized = this.policy.sanitizeFilter(envelope.filter, currentOptions);
    console.log("[TSS_SAVED_VIEW_SANITIZED_FILTER]", JSON.stringify(sanitized, null, 2));

    let normalized: IReportQuery;
    try {
      normalized = this.queryService.normalize({
        dateRange: envelope.dateRange,
        filter: sanitized,
      });
    } catch (normErr) {
      console.error("[TSS_SAVED_VIEW_NORMALIZE_ERROR]", JSON.stringify({
        envelope,
        sanitized,
        error: normErr instanceof Error ? normErr.message : String(normErr),
      }, null, 2));
      this.throwInvalid();
    }

    this.optionService.resolve(normalized.filter, currentOptions);
    console.log("[TSS_SAVED_VIEW_RESTORE_SUCCESS]", JSON.stringify(normalized, null, 2));
    return normalized;
  }

  private isValidDateRange(value: unknown): value is IReportDateRange {
    const isRec = this.isRecord(value);
    const keys = isRec ? Object.keys(value as Record<string, unknown>) : [];
    const hasKeys = isRec && this.hasExactKeys(value as Record<string, unknown>, ["fromInclusive", "toExclusive", "timeZone"]);
    const tzOk = isRec && (value as Record<string, unknown>).timeZone === "Asia/Ho_Chi_Minh";
    const fromOk = isRec && isSupportedUtcIsoInstant((value as Record<string, unknown>).fromInclusive);
    const toOk = isRec && isSupportedUtcIsoInstant((value as Record<string, unknown>).toExclusive);
    const orderOk = fromOk && toOk && Date.parse((value as Record<string, unknown>).fromInclusive as string) < Date.parse((value as Record<string, unknown>).toExclusive as string);

    const valid = isRec && hasKeys && tzOk && fromOk && toOk && orderOk;
    if (!valid) {
      console.error("[TSS_SAVED_VIEW_INVALID_DATE_RANGE]", JSON.stringify({
        value,
        isRecord: isRec,
        keys,
        hasExactKeys: hasKeys,
        timeZoneOk: tzOk,
        fromInclusiveOk: fromOk,
        toExclusiveOk: toOk,
        dateOrderOk: orderOk,
      }, null, 2));
    }
    return valid;
  }

  private isValidFilter(value: unknown): value is IReportFilter {
    const isRec = this.isRecord(value);
    const keys = isRec ? Object.keys(value as Record<string, unknown>) : [];
    const hasKeys = isRec && this.hasExactKeys(value as Record<string, unknown>, FILTER_FIELDS);
    if (!isRec || !hasKeys) {
      console.error("[TSS_SAVED_VIEW_INVALID_FILTER_KEYS]", JSON.stringify({
        value,
        isRecord: isRec,
        actualKeys: keys,
        expectedKeys: FILTER_FIELDS,
      }, null, 2));
      return false;
    }

    const fieldValidations: Record<string, { isArray: boolean; isDense: boolean; allStrings: boolean }> = {};
    let allValid = true;

    FILTER_FIELDS.forEach((field) => {
      const values = (value as Record<string, unknown>)[field];
      const isArr = Array.isArray(values);
      const dense = isArr && this.isDenseArray(values as readonly unknown[]);
      const strings = isArr && (values as readonly unknown[]).every((part) => typeof part === "string");
      if (!isArr || !dense || !strings) {
        allValid = false;
      }
      fieldValidations[field] = { isArray: isArr, isDense: dense, allStrings: strings };
    });

    if (!allValid) {
      console.error("[TSS_SAVED_VIEW_INVALID_FILTER_FIELDS]", JSON.stringify({
        value,
        fieldValidations,
      }, null, 2));
    }

    return allValid;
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
