import { runInThisContext } from "vm";

import ReportMetricPolicy from "../../../../src/features/reporting/domain/policies/ReportMetricPolicy";
import ReportStateReconstructor from "../../../../src/features/reporting/domain/policies/ReportStateReconstructor";
import type { IReportMetrics } from "../../../../src/features/reporting/domain/models/ReportMetrics";
import type { IReportQuery } from "../../../../src/features/reporting/domain/models/ReportQuery";
import type { IReportSummaryRecord } from "../../../../src/features/reporting/domain/models/ReportSummary";
import type { IReportRepository, IReportSourceData } from "../../../../src/features/reporting/repositories/interfaces/IReportRepository";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import ReportRebuildService, { type ReportRebuildProgressStage } from "../../../../src/features/reporting/services/ReportRebuildService";
import ReportSummarySerializer from "../../../../src/features/reporting/services/ReportSummarySerializer";

const NodeAbortController = runInThisContext(
  "AbortController",
) as typeof AbortController;

const query: IReportQuery = {
  dateRange: {
    fromInclusive: "2026-06-30T17:00:00.000Z",
    toExclusive: "2026-07-31T17:00:00.000Z",
    timeZone: "Asia/Ho_Chi_Minh",
  },
  scope: { all: true },
  filter: {
    regionKeys: [], customerCodes: [], projectCodes: [], teamKeys: [],
    assigneeEmails: [], ticketTypeKeys: [], severityKeys: [], statusKeys: [],
    slaStatusKeys: [],
  },
};

const metrics: IReportMetrics = {
  new: 1, open: 1, inProgress: 0, waiting: 0, resolved: 0,
  closed: 0, critical: 0, unassigned: 0, atRisk: 0, breached: 0,
};

const sourceData: IReportSourceData = {
  tickets: [{
    id: 1,
    ticketCode: "TKT-1",
    createdAt: "2026-07-01T00:00:00.000Z",
    currentStatus: "Assigned",
    severityCode: "Major",
    primaryAssigneeEmail: "owner@example.com",
  }],
  ticketSla: [{ id: 1, ticketId: 1, currentStatus: "On Track" }],
  slaEvents: [{
    id: 1,
    ticketId: 1,
    occurredAt: "2026-06-01T00:00:00.000Z",
    eventType: "START",
  }],
  statusActivities: [],
};

const result = {
  generatedAt: "2026-07-31T18:00:00.000Z",
  sourceCounts: { tickets: 1, relatedRows: 2 },
  metrics,
};

const summaryRecord = (
  buildStatus: IReportSummaryRecord["buildStatus"],
  cachedResult: IReportSummaryRecord["envelope"]["result"] = null,
  overrides: Partial<IReportSummaryRecord> = {},
): IReportSummaryRecord => ({
  id: 8,
  etag: '"2"',
  cacheKey: `REP1:${"a".repeat(64)}`,
  periodKey: "2026-07",
  buildStatus,
  envelope: { schemaVersion: 1, query, result: cachedResult },
  ...overrides,
});

interface IRepositoryFixture {
  readonly repository: IReportRepository;
  readonly findSummary: jest.Mock;
  readonly acquireLease: jest.Mock;
  readonly loadSourceData: jest.Mock;
  readonly commitReady: jest.Mock;
  readonly markFailed: jest.Mock;
}

const createRepository = (): IRepositoryFixture => {
  const findSummary = jest.fn();
  const acquireLease = jest.fn().mockResolvedValue({
    acquired: true,
    record: summaryRecord("Calculating"),
  });
  const loadSourceData = jest.fn().mockResolvedValue(sourceData);
  const commitReady = jest.fn().mockResolvedValue(summaryRecord("Ready", result, {
    etag: '"3"',
  }));
  const markFailed = jest.fn().mockResolvedValue(undefined);
  return {
    repository: {
      findSummary,
      acquireLease,
      loadSourceData,
      commitReady,
      markFailed,
    },
    findSummary,
    acquireLease,
    loadSourceData,
    commitReady,
    markFailed,
  };
};

const createService = (
  fixture: IRepositoryFixture,
  dependencies?: {
    readonly reconstructor?: ReportStateReconstructor;
    readonly metricPolicy?: ReportMetricPolicy;
    readonly serializer?: ReportSummarySerializer;
    readonly now?: () => Date;
  },
) => {
  const queryService = new ReportQueryService();
  jest.spyOn(queryService, "createCacheKey")
    .mockResolvedValue(`REP1:${"a".repeat(64)}`);
  return new ReportRebuildService(
    fixture.repository,
    queryService,
    dependencies?.reconstructor ?? new ReportStateReconstructor(),
    dependencies?.metricPolicy ?? new ReportMetricPolicy(),
    dependencies?.serializer ?? new ReportSummarySerializer(),
    dependencies?.now ?? (() => new Date("2026-07-31T18:00:00.000Z")),
  );
};

const request = (
  overrides: Partial<Parameters<ReportRebuildService["rebuild"]>[0]> = {},
) => ({
  query,
  buildOwnerEmail: "owner@example.com",
  ...overrides,
});

const expectRepositoryUntouched = (fixture: IRepositoryFixture): void => {
  expect(fixture.findSummary).not.toHaveBeenCalled();
  expect(fixture.acquireLease).not.toHaveBeenCalled();
  expect(fixture.loadSourceData).not.toHaveBeenCalled();
  expect(fixture.commitReady).not.toHaveBeenCalled();
  expect(fixture.markFailed).not.toHaveBeenCalled();
};

describe("ReportRebuildService", () => {
  it.each([
    "regionKeys",
    "customerCodes",
    "projectCodes",
    "teamKeys",
    "assigneeEmails",
    "ticketTypeKeys",
    "severityKeys",
    "statusKeys",
    "slaStatusKeys",
  ] as const)(
    "fails closed for unsupported normalized %s before repository access",
    async (filterField) => {
      const fixture = createRepository();
      const filteredQuery: IReportQuery = {
        ...query,
        filter: {
          ...query.filter,
          [filterField]: [" value ", "value"],
        },
      };

      await expect(createService(fixture).rebuild(request({
        query: filteredQuery,
      }))).rejects.toThrow("REPORT_FILTER_UNSUPPORTED");

      expectRepositoryUntouched(fixture);
    },
  );

  it("rejects a future cutoff before repository access or cleanup", async () => {
    const fixture = createRepository();
    const futureQuery: IReportQuery = {
      ...query,
      dateRange: {
        ...query.dateRange,
        toExclusive: "2026-07-31T19:00:00.000Z",
      },
    };

    await expect(createService(fixture).rebuild(request({
      query: futureQuery,
    }))).rejects.toThrow("REPORT_QUERY_FUTURE_CUTOFF");

    expectRepositoryUntouched(fixture);
  });

  it("reports the exact rebuild progress order and commits a validated result", async () => {
    const fixture = createRepository();
    const progressStages: ReportRebuildProgressStage[] = [];

    const rebuildResult = await createService(fixture).rebuild(request({
      onProgress: (stage) => progressStages.push(stage),
    }));

    expect(progressStages).toEqual([
      "validate-query",
      "acquire-lease",
      "load-tickets",
      "load-sla",
      "load-activities",
      "reconstruct-state",
      "calculate-metrics",
      "validate-result",
      "save-summary",
    ]);
    expect(rebuildResult).toMatchObject({ state: "ready", metrics });
    expect(fixture.commitReady).toHaveBeenCalledWith({
      recordId: 8,
      cacheKey: `REP1:${"a".repeat(64)}`,
      periodKey: "2026-07-31",
      etag: '"2"',
      envelope: { schemaVersion: 1, query, result },
      signal: undefined,
    });
  });

  it("calculates metrics from the injected cutoff snapshot exactly once", async () => {
    const fixture = createRepository();
    fixture.commitReady.mockImplementation(async (commitRequest) =>
      summaryRecord("Ready", commitRequest.envelope.result, { etag: '"3"' }));
    const reconstructor = new ReportStateReconstructor();
    const reconstructTicketStatus = jest.spyOn(
      reconstructor,
      "reconstructTicketStatus",
    ).mockReturnValue("Waiting");
    const reconstructSlaStatus = jest.spyOn(
      reconstructor,
      "reconstructSlaStatus",
    ).mockReturnValue("At Risk");

    const rebuildResult = await createService(fixture, { reconstructor })
      .rebuild(request());

    expect(rebuildResult).toMatchObject({
      state: "ready",
      metrics: { open: 1, waiting: 1, atRisk: 1 },
    });
    expect(reconstructTicketStatus).toHaveBeenCalledTimes(1);
    expect(reconstructSlaStatus).toHaveBeenCalledTimes(1);
  });

  it("reloads and returns current calculating cache for a concurrent request", async () => {
    const fixture = createRepository();
    const current = summaryRecord("Calculating", result, { etag: '"4"' });
    fixture.acquireLease.mockResolvedValue({
      acquired: false,
      reason: "BUILD_IN_PROGRESS",
      record: summaryRecord("Calculating"),
    });
    fixture.findSummary.mockResolvedValue(current);

    const rebuildResult = await createService(fixture).rebuild(request());

    expect(rebuildResult).toEqual({ state: "calculating", metrics, record: current });
    expect(fixture.loadSourceData).not.toHaveBeenCalled();
    expect(fixture.commitReady).not.toHaveBeenCalled();
  });

  it("returns invalid when the current concurrent cache is malformed", async () => {
    const fixture = createRepository();
    const malformed = summaryRecord("Calculating", {
      ...result,
      metrics: { ...metrics, open: -1 },
    });
    fixture.acquireLease.mockResolvedValue({
      acquired: false,
      reason: "ETAG_CONFLICT",
    });
    fixture.findSummary.mockResolvedValue(malformed);

    const rebuildResult = await createService(fixture).rebuild(request());

    expect(rebuildResult).toEqual({
      state: "invalid",
      error: "CACHE_INVALID",
      record: malformed,
    });
  });

  it("never commits when a source page fails and returns an empty error on first build", async () => {
    const fixture = createRepository();
    fixture.loadSourceData.mockRejectedValue(new Error("SOURCE_PAGE_FAILED"));
    fixture.findSummary.mockResolvedValue(summaryRecord("Failed"));

    const rebuildResult = await createService(fixture).rebuild(request());

    expect(rebuildResult).toMatchObject({ state: "empty", error: "SOURCE_PAGE_FAILED" });
    expect(rebuildResult).not.toHaveProperty("metrics");
    expect(fixture.commitReady).not.toHaveBeenCalled();
  });

  it("passes one budget into source traversal and never commits a budget overflow", async () => {
    const fixture = createRepository();
    fixture.loadSourceData.mockImplementation(async (sourceRequest) => {
      sourceRequest.budget.consumeTickets(5001);
      return sourceData;
    });
    fixture.findSummary.mockResolvedValue(summaryRecord("Failed"));

    const rebuildResult = await createService(fixture).rebuild(request());

    expect(rebuildResult).toMatchObject({
      state: "empty",
      error: "REPORT_TICKET_BUDGET_EXCEEDED",
    });
    expect(fixture.commitReady).not.toHaveBeenCalled();
  });

  it("rechecks the elapsed budget immediately before the Ready commit", async () => {
    const fixture = createRepository();
    let currentTime = Date.parse("2026-07-31T18:00:00.000Z");
    fixture.loadSourceData.mockImplementation(async () => {
      currentTime += 60001;
      return sourceData;
    });
    fixture.findSummary.mockResolvedValue(summaryRecord("Failed"));

    const rebuildResult = await createService(fixture, {
      now: () => new Date(currentTime),
    }).rebuild(request());

    expect(rebuildResult).toMatchObject({
      state: "empty",
      error: "REPORT_TIMEOUT",
    });
    expect(fixture.commitReady).not.toHaveBeenCalled();
  });

  it("never commits a cancelled build and marks failure without the aborted signal", async () => {
    const fixture = createRepository();
    const controller = new NodeAbortController();
    fixture.loadSourceData.mockImplementation(async (sourceRequest) => {
      controller.abort();
      sourceRequest.budget.assertActive();
      return sourceData;
    });
    fixture.markFailed.mockRejectedValue(new Error("CLEANUP_FAILED"));
    fixture.findSummary.mockResolvedValue(summaryRecord("Failed"));

    const rebuildResult = await createService(fixture).rebuild(request({
      signal: controller.signal,
    }));

    expect(rebuildResult).toMatchObject({ state: "empty", error: "AbortError" });
    expect(fixture.markFailed).toHaveBeenCalledWith({ id: 8, etag: '"2"' });
    expect(fixture.commitReady).not.toHaveBeenCalled();
  });

  it("returns stale metrics when a rebuild over an old Ready result fails", async () => {
    const fixture = createRepository();
    const previous = summaryRecord("Failed", result, { etag: '"3"' });
    fixture.acquireLease.mockResolvedValue({
      acquired: true,
      record: summaryRecord("Calculating", result),
    });
    fixture.loadSourceData.mockRejectedValue(new Error("SOURCE_PAGE_FAILED"));
    fixture.findSummary.mockResolvedValue(previous);

    const rebuildResult = await createService(fixture).rebuild(request());

    expect(rebuildResult).toEqual({
      state: "failed-stale",
      metrics,
      error: "SOURCE_PAGE_FAILED",
      record: previous,
    });
    expect(fixture.commitReady).not.toHaveBeenCalled();
  });

  it("reloads state after an ETag conflict and never force-writes", async () => {
    const fixture = createRepository();
    const winner = summaryRecord("Ready", result, { etag: '"5"' });
    fixture.commitReady.mockRejectedValue(new Error("ETAG_CONFLICT"));
    fixture.findSummary.mockResolvedValue(winner);

    const rebuildResult = await createService(fixture).rebuild(request());

    expect(rebuildResult).toEqual({ state: "ready", metrics, record: winner });
    expect(fixture.commitReady).toHaveBeenCalledTimes(1);
    expect(fixture.markFailed).not.toHaveBeenCalled();
  });

  it("rejects an invalid calculated result before commit", async () => {
    const fixture = createRepository();
    const metricPolicy = new ReportMetricPolicy();
    jest.spyOn(metricPolicy, "calculate").mockReturnValue({
      ...metrics,
      open: -1,
    });
    fixture.findSummary.mockResolvedValue(summaryRecord("Failed"));

    const rebuildResult = await createService(fixture, { metricPolicy })
      .rebuild(request());

    expect(rebuildResult).toMatchObject({ state: "empty", error: "CACHE_INVALID" });
    expect(fixture.commitReady).not.toHaveBeenCalled();
  });
});
