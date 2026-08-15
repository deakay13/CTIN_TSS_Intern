export const REPORT_SOURCE_VALIDATION_REASONS = [
  "REQUIRED_FIELD_MISSING",
  "INVALID_FIELD_TYPE",
  "UNSUPPORTED_CHOICE",
  "INVALID_DATE",
  "INVALID_LOOKUP",
  "DUPLICATE_RELATION",
] as const;

export type ReportSourceValidationReason = typeof REPORT_SOURCE_VALIDATION_REASONS[number];
export type ReportDataQualityStatus = "complete" | "partial" | "notEvaluated";
export type ReportDataQualitySeverity = "none" | "moderate" | "significant";

export interface IReportDataQuality {
  readonly status: ReportDataQualityStatus;
  readonly candidateTicketCount: number;
  readonly excludedTicketCount: number;
  readonly validTicketCount: number;
  readonly excludedRatioPercent: number;
  readonly severity: ReportDataQualitySeverity;
  readonly reasonCounts: Readonly<Partial<Record<ReportSourceValidationReason, number>>>;
}

/** Repository/service-only evidence. Never persist this object or expose it to React. */
export interface IReportQuarantineEvidence {
  readonly ticketIds: readonly number[];
  readonly reasonCounts: Readonly<Partial<Record<ReportSourceValidationReason, number>>>;
  readonly listCounts: Readonly<Record<string, number>>;
}

export interface IReportRowsResult<T> {
  readonly rows: readonly T[];
  readonly dataQuality: IReportDataQuality;
}

export const createNotEvaluatedReportDataQuality = (): IReportDataQuality => ({
  status: "notEvaluated",
  candidateTicketCount: 0,
  excludedTicketCount: 0,
  validTicketCount: 0,
  excludedRatioPercent: 0,
  severity: "none",
  reasonCounts: {},
});

export const readReportDataQuality = (value: unknown): IReportDataQuality => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("REPORT_DATA_QUALITY_INVALID");
  }
  const record = value as Record<string, unknown>;
  const status = record.status;
  const candidateTicketCount = record.candidateTicketCount;
  const excludedTicketCount = record.excludedTicketCount;
  const rawReasons = record.reasonCounts;
  if ((status !== "complete" && status !== "partial" && status !== "notEvaluated") ||
    !Number.isInteger(candidateTicketCount) || (candidateTicketCount as number) < 0 ||
    !Number.isInteger(excludedTicketCount) || (excludedTicketCount as number) < 0 ||
    typeof rawReasons !== "object" || rawReasons === null || Array.isArray(rawReasons)) {
    throw new Error("REPORT_DATA_QUALITY_INVALID");
  }
  const reasonCounts: Partial<Record<ReportSourceValidationReason, number>> = {};
  Object.keys(rawReasons).forEach((key) => {
    if ((REPORT_SOURCE_VALIDATION_REASONS as readonly string[]).indexOf(key) < 0) {
      throw new Error("REPORT_DATA_QUALITY_INVALID");
    }
    const count = (rawReasons as Record<string, unknown>)[key];
    if (!Number.isInteger(count) || (count as number) < 0) {
      throw new Error("REPORT_DATA_QUALITY_INVALID");
    }
    reasonCounts[key as ReportSourceValidationReason] = count as number;
  });
  const candidates = candidateTicketCount as number;
  const excluded = excludedTicketCount as number;
  if (status === "notEvaluated") {
    if (candidates !== 0 || excluded !== 0 || Object.keys(reasonCounts).length > 0) {
      throw new Error("REPORT_DATA_QUALITY_INVALID");
    }
  } else if (excluded > candidates ||
    (status === "complete" && excluded !== 0) ||
    (status === "partial" && excluded === 0)) {
    throw new Error("REPORT_DATA_QUALITY_INVALID");
  }

  const validTicketCount = Math.max(0, candidates - excluded);
  const excludedRatioPercent = candidates > 0
    ? Math.round((excluded / candidates) * 1000) / 10
    : 0;
  const severity: ReportDataQualitySeverity = (status === "complete" || excluded === 0)
    ? "none"
    : (excludedRatioPercent >= 5 || excluded > 50 ? "significant" : "moderate");

  return {
    status,
    candidateTicketCount: candidates,
    excludedTicketCount: excluded,
    validTicketCount,
    excludedRatioPercent,
    severity,
    reasonCounts,
  };
};
