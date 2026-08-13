import type { IReportMetrics } from "../../../../src/features/reporting/domain/models/ReportMetrics";
import type { IReportQuery } from "../../../../src/features/reporting/domain/models/ReportQuery";
import type { IReportSummaryRecord } from "../../../../src/features/reporting/domain/models/ReportSummary";
import type { IReportRepository } from "../../../../src/features/reporting/repositories/interfaces/IReportRepository";
import ReportDashboardService from "../../../../src/features/reporting/services/ReportDashboardService";
import ReportQueryService, { type IReportHashProvider } from "../../../../src/features/reporting/services/ReportQueryService";
import { completeDataQuality } from "../helpers/reportDataQualityFixtures";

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

const metrics: IReportMetrics = {
  new: 1, open: 2, inProgress: 3, waiting: 4, resolved: 5,
  closed: 6, critical: 7, unassigned: 8, atRisk: 9, breached: 10,
};

const record = (
  buildStatus: IReportSummaryRecord["buildStatus"],
  result: IReportSummaryRecord["envelope"]["result"],
): IReportSummaryRecord => ({
  id: 8,
  etag: '"2"',
  cacheKey: `REP2:${"a".repeat(64)}`,
  periodKey: "2026-07",
  buildStatus,
  envelope: { schemaVersion: 1, query, result },
});

const previousResult = {
  generatedAt: "2026-07-31T18:01:00.000Z",
  sourceCounts: { tickets: 20, relatedRows: 30 },
  metrics,
  dataQuality: completeDataQuality(20),
};

const hashProvider: IReportHashProvider = {
  sha256Hex: async () => "a".repeat(64),
};

const createRepository = (
  cached: IReportSummaryRecord | undefined,
): IReportRepository => ({
  findSummary: jest.fn().mockResolvedValue(cached),
  acquireLease: jest.fn(),
  loadSourceData: jest.fn(),
  commitReady: jest.fn(),
  markFailed: jest.fn(),
});

const createService = (cached: IReportSummaryRecord | undefined) =>
  new ReportDashboardService(
    createRepository(cached),
    new ReportQueryService(),
    hashProvider,
  );

describe("ReportDashboardService", () => {
  it("loads a filtered dashboard only from its exact cache identity", async () => {
    const filteredQuery: IReportQuery = {
      ...query,
      filter: { ...query.filter, teamKeys: [" L1 ", "L1"] },
    };
    const normalizedQuery: IReportQuery = {
      ...query,
      filter: { ...query.filter, teamKeys: ["L1"] },
    };
    const cached = {
      ...record("Ready", previousResult),
      envelope: { schemaVersion: 1 as const, query: normalizedQuery, result: previousResult },
    };
    const repository = createRepository(cached);
    const service = new ReportDashboardService(
      repository,
      new ReportQueryService(),
      hashProvider,
    );

    await expect(service.load(filteredQuery)).resolves.toMatchObject({
      state: "ready",
      metrics,
    });

    expect(repository.findSummary).toHaveBeenCalledWith(`REP2:${"a".repeat(64)}`, undefined);
    expect(repository.acquireLease).not.toHaveBeenCalled();
    expect(repository.loadSourceData).not.toHaveBeenCalled();
    expect(repository.commitReady).not.toHaveBeenCalled();
    expect(repository.markFailed).not.toHaveBeenCalled();
  });

  it("returns ready metrics from a validated Ready cache", async () => {
    const result = await createService(record("Ready", previousResult)).load(query);

    expect(result).toEqual({
      state: "ready",
      metrics,
      dataQuality: previousResult.dataQuality,
      record: record("Ready", previousResult),
    });
  });

  it("returns calculating with previous metrics when a rebuild is active", async () => {
    const result = await createService(record("Calculating", previousResult)).load(query);

    expect(result).toMatchObject({ state: "calculating", metrics });
  });

  it("returns calculating without manufacturing metrics for a first build", async () => {
    const result = await createService(record("Calculating", null)).load(query);

    expect(result).toMatchObject({ state: "calculating" });
    expect(result).not.toHaveProperty("metrics");
  });

  it("returns failed-stale with the last valid metrics", async () => {
    const result = await createService(record("Failed", previousResult)).load(query);

    expect(result).toMatchObject({ state: "failed-stale", metrics });
  });

  it("returns empty when no cache record exists", async () => {
    await expect(createService(undefined).load(query)).resolves.toEqual({ state: "empty" });
  });

  it("returns empty with an error for a first failed build, never zero metrics", async () => {
    const result = await createService(record("Failed", null)).load(query);

    expect(result).toEqual({
      state: "empty",
      error: "REPORT_REBUILD_FAILED",
      record: record("Failed", null),
    });
    expect(result).not.toHaveProperty("metrics");
  });

  it("returns invalid for a malformed cache instead of zero metrics", async () => {
    const malformed = record("Ready", {
      ...previousResult,
      metrics: { ...metrics, open: -1 },
    });
    const result = await createService(malformed).load(query);

    expect(result).toEqual({
      state: "invalid",
      error: "CACHE_INVALID",
      record: malformed,
    });
    expect(result).not.toHaveProperty("metrics");
  });

  it("propagates AbortError instead of presenting cancellation as invalid cache", async () => {
    const repository = createRepository(undefined);
    const abortError = new Error("Aborted");
    abortError.name = "AbortError";
    (repository.findSummary as jest.Mock).mockRejectedValue(abortError);
    const service = new ReportDashboardService(
      repository,
      new ReportQueryService(),
      hashProvider,
    );

    await expect(service.load(query)).rejects.toMatchObject({ name: "AbortError" });
  });
});
