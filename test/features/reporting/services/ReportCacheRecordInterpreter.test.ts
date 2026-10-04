import type { IReportQuery } from "../../../../src/features/reporting/domain/models/ReportQuery";
import type { IReportSummaryRecord } from "../../../../src/features/reporting/domain/models/ReportSummary";
import ReportCacheRecordInterpreter from "../../../../src/features/reporting/services/ReportCacheRecordInterpreter";
import ReportSummarySerializer from "../../../../src/features/reporting/services/ReportSummarySerializer";

const query: IReportQuery = {
  dateRange: {
    fromInclusive: "2026-06-30T17:00:00.000Z",
    toExclusive: "2026-07-31T17:00:00.000Z",
    timeZone: "Asia/Ho_Chi_Minh",
  },
  filter: {
    regionKeys: [], customerCodes: [], projectCodes: [], teamKeys: [],
    assigneeEmails: [], ticketTypeKeys: [], severityKeys: [], statusKeys: [],
    slaStatusKeys: [],
  },
};

const result = {
  generatedAt: "2026-07-31T18:00:00.000Z",
  sourceCounts: { tickets: 1, relatedRows: 2 },
  metrics: {
    new: 1, open: 2, inProgress: 3, waiting: 4, resolved: 5,
    closed: 6, critical: 7, unassigned: 8, atRisk: 9, breached: 10,
  },
  dataQuality: {
    status: "partial" as const,
    candidateTicketCount: 100,
    excludedTicketCount: 1,
    validTicketCount: 99,
    excludedRatioPercent: 1,
    severity: "moderate" as const,
    reasonCounts: { INVALID_DATE: 1 },
  },
};

const record = (
  buildStatus: IReportSummaryRecord["buildStatus"],
  cachedResult: IReportSummaryRecord["envelope"]["result"],
): IReportSummaryRecord => ({
  id: 8,
  etag: '"2"',
  cacheKey: `REP1:${"a".repeat(64)}`,
  periodKey: "2026-07",
  buildStatus,
  envelope: { schemaVersion: 1, query, result: cachedResult },
});

describe("ReportCacheRecordInterpreter", () => {
  const interpreter = new ReportCacheRecordInterpreter(
    new ReportSummarySerializer(),
  );

  it.each([
    ["Ready", "ready"],
    ["Calculating", "calculating"],
    ["Failed", "failed-stale"],
  ] as const)("maps a validated %s record to %s metrics", (buildStatus, state) => {
    const cached = record(buildStatus, result);

    expect(interpreter.interpret(cached, query)).toEqual({
      state,
      metrics: result.metrics,
      dataQuality: result.dataQuality,
      record: cached,
    });
  });

  it("returns invalid for malformed cached metrics", () => {
    const malformed = record("Calculating", {
      ...result,
      metrics: { ...result.metrics, open: -1 },
    });

    expect(interpreter.interpret(malformed, query)).toEqual({
      state: "invalid",
      error: "CACHE_INVALID",
      record: malformed,
    });
  });

  it("prefers a valid current stale record and preserves the rebuild error", () => {
    const leased = record("Calculating", result);
    const current = {
      ...record("Failed", result),
      etag: '"3"',
    };

    expect(interpreter.interpretFailure(
      new Error("SOURCE_PAGE_FAILED"),
      current,
      leased,
      query,
    )).toEqual({
      state: "failed-stale",
      metrics: result.metrics,
      dataQuality: result.dataQuality,
      error: "SOURCE_PAGE_FAILED",
      record: current,
    });
  });

  it("returns an empty AbortError state when neither cache record is valid", () => {
    const abortError = new Error("cancelled");
    abortError.name = "AbortError";
    const leased = record("Calculating", null);

    expect(interpreter.interpretFailure(
      abortError,
      undefined,
      leased,
      query,
    )).toEqual({
      state: "empty",
      error: "AbortError",
      record: leased,
    });
  });
});
