import { runInThisContext } from "vm";

jest.mock("@microsoft/sp-http", () => ({
  SPHttpClient: { configurations: { v1: {} } },
}));

import ReportMetricPolicy from "../../../../src/features/reporting/domain/policies/ReportMetricPolicy";
import ReportStateReconstructor from "../../../../src/features/reporting/domain/policies/ReportStateReconstructor";
import ListRepository from "../../../../src/core/repositories/ListRepository";
import type {
  IReportFilterOptionSnapshot,
  IResolvedReportFilter,
} from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import type { IReportMetrics } from "../../../../src/features/reporting/domain/models/ReportMetrics";
import type { IReportQuery } from "../../../../src/features/reporting/domain/models/ReportQuery";
import type { IReportSummaryRecord } from "../../../../src/features/reporting/domain/models/ReportSummary";
import ReportFilterOptionRepository from "../../../../src/features/reporting/repositories/ReportFilterOptionRepository";
import type { IReportRepository, IReportSourceData } from "../../../../src/features/reporting/repositories/interfaces/IReportRepository";
import ReportFilterOptionService from "../../../../src/features/reporting/services/ReportFilterOptionService";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import ReportRebuildService, { type ReportRebuildProgressStage } from "../../../../src/features/reporting/services/ReportRebuildService";
import ReportSummarySerializer from "../../../../src/features/reporting/services/ReportSummarySerializer";
import {
  completeDataQuality,
  emptyQuarantineEvidence,
} from "../helpers/reportDataQualityFixtures";

const NodeAbortController = runInThisContext(
  "AbortController",
) as typeof AbortController;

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
  new: 1, open: 1, inProgress: 0, waiting: 0, resolved: 0,
  closed: 0, critical: 0, unassigned: 0, atRisk: 0, breached: 0,
};

const optionSnapshot: IReportFilterOptionSnapshot = {
  regions: [{ key: "value", label: "Miền", customerIds: [102] }],
  customers: [{ key: "value", label: "Khách hàng", id: 102, regionKey: "value" }],
  projects: [{ key: "value", label: "Dự án", id: 103, customerId: 102 }],
  teams: [{ key: "value", label: "Đội", id: 104 }],
  assignees: [{ key: "value", label: "Nhân viên", id: 105, teamIds: [104] }],
  ticketTypes: [{ key: "value", label: "Loại ticket" }],
  severities: [{ key: "value", label: "Mức độ", id: 106 }],
  statuses: [{ key: "value", label: "Trạng thái" }],
  slaStatuses: [{ key: "value", label: "Trạng thái SLA" }],
};

const emptyResolvedFilter: IResolvedReportFilter = {
  customerIds: [],
  projectIds: [],
  teamIds: [],
  assigneeIds: [],
  ticketTypes: [],
  severityIds: [],
  statuses: [],
  slaStatuses: [],
};

const sourceData: IReportSourceData = {
  tickets: [{
    id: 1,
    ticketCode: "TKT-1",
    createdAt: "2026-07-01T00:00:00.000Z",
    currentStatus: "Assigned",
    customerId: 11,
    projectId: 21,
    ticketType: "Incident",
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
  dataQuality: completeDataQuality(1),
  quarantineEvidence: emptyQuarantineEvidence(),
};

const result = {
  generatedAt: "2026-07-31T18:00:00.000Z",
  sourceCounts: { tickets: 1, relatedRows: 2 },
  metrics,
  dataQuality: completeDataQuality(1),
};

const summaryRecord = (
  buildStatus: IReportSummaryRecord["buildStatus"],
  cachedResult: IReportSummaryRecord["envelope"]["result"] = null,
  overrides: Partial<IReportSummaryRecord> = {},
): IReportSummaryRecord => ({
  id: 8,
  etag: '"2"',
  cacheKey: `REP2:${"a".repeat(64)}`,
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

interface IOptionServiceFixture {
  readonly service: ReportFilterOptionService;
  readonly load: jest.Mock;
  readonly resolve: jest.SpyInstance;
}

const createOptionService = (): IOptionServiceFixture => {
  const load = jest.fn().mockResolvedValue(optionSnapshot);
  const service = new ReportFilterOptionService({ load, loadGroup: jest.fn() });
  const resolve = jest.spyOn(service, "resolve");
  return { service, load, resolve };
};

const installChangingChoiceMetadata = (
  repository: ReportFilterOptionRepository,
): jest.Mock => {
  const target = repository as unknown as Record<string, unknown>;
  const callCounts: Record<string, number> = {};
  const choicesByField: Record<string, readonly (readonly string[])[]> = {
    TicketType: [
      ["Incident", "Software", "Service Request"],
      ["Incident", "Software", "Service Request"],
    ],
    Status: [["Assigned"], ["Closed"]],
    SlaStatus: [["On Track"], ["On Track"]],
  };
  target.sanitizeListTitle = (value: string) => value;
  target.getFieldChoices = (listTitle: string, fieldName: string) =>
    ListRepository.prototype.getFieldChoices.call(repository, listTitle, fieldName);
  const fetchData = jest.fn().mockImplementation(async (endpoint: string) => {
    const fieldName = Object.keys(choicesByField).find((field) =>
      endpoint.indexOf(`InternalName eq '${field}'`) >= 0);
    if (!fieldName) throw new Error(`Unexpected metadata endpoint: ${endpoint}`);
    const callIndex = callCounts[fieldName] ?? 0;
    callCounts[fieldName] = callIndex + 1;
    const versions = choicesByField[fieldName];
    return {
      value: [{
        Choices: { results: versions[Math.min(callIndex, versions.length - 1)] },
        TypeAsString: "Choice",
      }],
    };
  });
  target.fetchData = fetchData;
  target.extractCollection = (payload: { value: unknown[] }) => payload.value;
  Object.defineProperty(target, "webAbsoluteUrl", {
    configurable: true,
    value: "https://mock.sharepoint.com/sites/tss",
  });
  return fetchData;
};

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
    readonly optionService?: ReportFilterOptionService;
    readonly reconstructor?: ReportStateReconstructor;
    readonly metricPolicy?: ReportMetricPolicy;
    readonly serializer?: ReportSummarySerializer;
    readonly now?: () => Date;
    readonly sourceRepository?: Pick<IReportRepository, "loadSourceData">;
  },
) => {
  const queryService = new ReportQueryService();
  jest.spyOn(queryService, "createCacheKey")
    .mockResolvedValue(`REP2:${"a".repeat(64)}`);
  const optionService = dependencies?.optionService ?? createOptionService().service;
  return new ReportRebuildService(
    fixture.repository,
    queryService,
    optionService,
    dependencies?.reconstructor ?? new ReportStateReconstructor(),
    dependencies?.metricPolicy ?? new ReportMetricPolicy(),
    dependencies?.serializer ?? new ReportSummarySerializer(),
    dependencies?.now ?? (() => new Date("2026-07-31T18:00:00.000Z")),
    undefined,
    undefined,
    dependencies?.sourceRepository,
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
    ["regionKeys", { ...emptyResolvedFilter, customerIds: [102] }],
    ["customerCodes", { ...emptyResolvedFilter, customerIds: [102] }],
    ["projectCodes", { ...emptyResolvedFilter, projectIds: [103] }],
    ["teamKeys", { ...emptyResolvedFilter, teamIds: [104] }],
    ["assigneeEmails", { ...emptyResolvedFilter, assigneeIds: [105] }],
    ["ticketTypeKeys", { ...emptyResolvedFilter, ticketTypes: ["value"] }],
    ["severityKeys", { ...emptyResolvedFilter, severityIds: [106] }],
    ["statusKeys", { ...emptyResolvedFilter, statuses: ["value"] }],
    ["slaStatusKeys", { ...emptyResolvedFilter, slaStatuses: ["value"] }],
  ] as const)(
    "resolves normalized %s options and reads the matching source population",
    async (filterField, expectedResolvedFilter) => {
      const fixture = createRepository();
      const options = createOptionService();
      const filteredQuery: IReportQuery = {
        ...query,
        filter: {
          ...query.filter,
          [filterField]: [" value ", "value"],
        },
      };
      const normalizedFilter = {
        ...query.filter,
        [filterField]: ["value"],
      };

      await createService(fixture, { optionService: options.service }).rebuild(request({
        query: filteredQuery,
      }));

      expect(options.load).toHaveBeenCalledTimes(1);
      expect(options.resolve).toHaveBeenCalledTimes(1);
      expect(options.resolve).toHaveBeenCalledWith(normalizedFilter, optionSnapshot);
      expect(fixture.loadSourceData).toHaveBeenCalledWith(expect.objectContaining({
        filter: expectedResolvedFilter,
        fromInclusiveUtc: query.dateRange.fromInclusive,
        toExclusiveUtc: query.dateRange.toExclusive,
      }));
      expect(options.load.mock.invocationCallOrder[0]).toBeLessThan(
        options.resolve.mock.invocationCallOrder[0],
      );
      expect(options.resolve.mock.invocationCallOrder[0]).toBeLessThan(
        fixture.acquireLease.mock.invocationCallOrder[0],
      );
      expect(fixture.acquireLease).toHaveBeenCalledWith(expect.objectContaining({
        query: { ...query, filter: normalizedFilter },
      }));
      expect(fixture.commitReady).toHaveBeenCalledWith(expect.objectContaining({
        envelope: expect.objectContaining({
          query: { ...query, filter: normalizedFilter },
        }),
      }));
    },
  );

  it.each([
    ["outdated selection", "resolve", "REPORT_FILTER_OPTION_INVALID"],
    ["invalid option source", "resolve", "REPORT_FILTER_OPTION_SOURCE_INVALID"],
    ["failed option snapshot", "load", "REPORT_FILTER_OPTION_SOURCE_INVALID"],
  ] as const)(
    "stops a %s before lease acquisition or source reads",
    async (_caseName, failurePoint, errorCode) => {
      const fixture = createRepository();
      const options = createOptionService();
      let invalidQuery = query;
      if (failurePoint === "load") {
        options.load.mockRejectedValue(new Error(errorCode));
      } else {
        if (errorCode === "REPORT_FILTER_OPTION_INVALID") {
          invalidQuery = {
            ...query,
            filter: { ...query.filter, ticketTypeKeys: ["Outdated"] },
          };
        } else {
          options.load.mockResolvedValue({
            ...optionSnapshot,
            customers: [{ ...optionSnapshot.customers[0], regionKey: "Outdated" }],
          });
        }
      }

      await expect(createService(fixture, {
        optionService: options.service,
      }).rebuild(request({ query: invalidQuery }))).rejects.toThrow(errorCode);

      expect(fixture.acquireLease).not.toHaveBeenCalled();
      expectRepositoryUntouched(fixture);
    },
  );

  it.each([
    new Error("SharePoint 500: confidential response body"),
    "SharePoint rejected the metadata request",
  ])(
    "maps an arbitrary option snapshot failure to a stable source error before summary access",
    async (sourceError) => {
      const fixture = createRepository();
      const options = createOptionService();
      options.load.mockRejectedValue(sourceError);

      await expect(createService(fixture, {
        optionService: options.service,
      }).rebuild(request())).rejects.toEqual(
        new Error("REPORT_FILTER_OPTION_SOURCE_INVALID"),
      );

      expectRepositoryUntouched(fixture);
    },
  );

  it.each([
    ["Region and Customer", { regionKeys: ["value"], customerCodes: ["other"] }],
    ["Customer and Project", { customerCodes: ["value"], projectCodes: ["other"] }],
    ["Team and Assignee", { teamKeys: ["value"], assigneeEmails: ["other"] }],
  ] as const)(
    "rejects an incompatible valid %s selection before lease, source, or Ready summary",
    async (_caseName, selectedFilter) => {
      const fixture = createRepository();
      const options = createOptionService();
      options.load.mockResolvedValue({
        ...optionSnapshot,
        regions: [...optionSnapshot.regions, { key: "other", label: "Other region", customerIds: [202] }],
        customers: [...optionSnapshot.customers, {
          key: "other", label: "Other customer", id: 202, regionKey: "other",
        }],
        projects: [...optionSnapshot.projects, {
          key: "other", label: "Other project", id: 203, customerId: 202,
        }],
        teams: [...optionSnapshot.teams, { key: "other", label: "Other team", id: 204 }],
        assignees: [...optionSnapshot.assignees, {
          key: "other", label: "Other assignee", id: 205, teamIds: [204],
        }],
      });
      const incompatibleQuery: IReportQuery = {
        ...query,
        filter: { ...query.filter, ...selectedFilter },
      };

      await expect(createService(fixture, {
        optionService: options.service,
      }).rebuild(request({ query: incompatibleQuery })))
        .rejects.toThrow("REPORT_FILTER_OPTION_INVALID");

      expectRepositoryUntouched(fixture);
    },
  );

  it("preserves AbortError from option snapshot loading before summary access", async () => {
    const fixture = createRepository();
    const options = createOptionService();
    const abortError = new Error("Aborted while loading filter metadata");
    abortError.name = "AbortError";
    options.load.mockRejectedValue(abortError);

    await expect(createService(fixture, {
      optionService: options.service,
    }).rebuild(request())).rejects.toBe(abortError);

    expectRepositoryUntouched(fixture);
  });

  it("rejects a formerly valid selection before a second lease when Choice metadata changes", async () => {
    const fixture = createRepository();
    const optionRepository = new ReportFilterOptionRepository({} as never, () =>
      new Date("2026-08-01T00:00:00.000Z"));
    jest.spyOn(optionRepository, "getItems").mockResolvedValue({ items: [] });
    const fetchMetadata = installChangingChoiceMetadata(optionRepository);
    const service = createService(fixture, {
      optionService: new ReportFilterOptionService(optionRepository),
    });
    const selectedQuery: IReportQuery = {
      ...query,
      filter: { ...query.filter, statusKeys: ["Assigned"] },
    };

    await service.rebuild(request({ query: selectedQuery }));
    await expect(service.rebuild(request({ query: selectedQuery })))
      .rejects.toThrow("REPORT_FILTER_OPTION_INVALID");

    expect(fetchMetadata).toHaveBeenCalledTimes(6);
    expect(fixture.acquireLease).toHaveBeenCalledTimes(1);
    expect(fixture.loadSourceData).toHaveBeenCalledTimes(1);
    expect(fixture.commitReady).toHaveBeenCalledTimes(1);
    expect(fixture.findSummary).not.toHaveBeenCalled();
    expect(fixture.markFailed).not.toHaveBeenCalled();
  });

  it("loads rebuild source through the injected shared broker", async () => {
    const fixture = createRepository();
    const loadSourceData = jest.fn().mockResolvedValue(sourceData);

    await createService(fixture, { sourceRepository: { loadSourceData } }).rebuild(request());

    expect(loadSourceData).toHaveBeenCalledTimes(1);
    expect(fixture.loadSourceData).not.toHaveBeenCalled();
  });

  it("rejects a future cutoff before repository access or cleanup", async () => {
    const fixture = createRepository();
    const options = createOptionService();
    const futureQuery: IReportQuery = {
      ...query,
      dateRange: {
        ...query.dateRange,
        toExclusive: "2026-07-31T19:00:00.000Z",
      },
    };

    await expect(createService(fixture, { optionService: options.service }).rebuild(request({
      query: futureQuery,
    }))).rejects.toThrow("REPORT_QUERY_FUTURE_CUTOFF");

    expect(options.load).not.toHaveBeenCalled();
    expect(options.resolve).not.toHaveBeenCalled();
    expectRepositoryUntouched(fixture);
  });

  it("allows a cutoff equal to the rebuild start instant", async () => {
    const fixture = createRepository();
    const options = createOptionService();
    const cutoff = "2026-08-12T10:12:00.000Z";
    const currentQuery: IReportQuery = {
      dateRange: {
        fromInclusive: "2025-12-31T17:00:00.000Z",
        toExclusive: cutoff,
        timeZone: "Asia/Ho_Chi_Minh",
      },
      filter: query.filter,
    };
    const readyResult = {
      ...result,
      generatedAt: cutoff,
    };
    fixture.commitReady.mockResolvedValue(summaryRecord("Ready", readyResult, {
      envelope: {
        schemaVersion: 1,
        query: currentQuery,
        result: readyResult,
      },
      etag: '"3"',
    }));

    const service = createService(fixture, {
      now: () => new Date(cutoff),
      optionService: options.service,
    });

    await expect(service.rebuild(request({ query: currentQuery }))).resolves.toMatchObject({ state: "ready" });

    expect(fixture.loadSourceData).toHaveBeenCalledWith(expect.objectContaining({
      toExclusiveUtc: cutoff,
      buildStartedAtUtc: cutoff,
    }));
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
    expect(fixture.loadSourceData).toHaveBeenCalledWith({
      fromInclusiveUtc: "2026-06-30T17:00:00.000Z",
      toExclusiveUtc: "2026-07-31T17:00:00.000Z",
      buildStartedAtUtc: "2026-07-31T18:00:00.000Z",
      filter: {
        customerIds: [],
        projectIds: [],
        teamIds: [],
        assigneeIds: [],
        ticketTypes: [],
        severityIds: [],
        statuses: [],
        slaStatuses: [],
      },
      dataScope: {
        all: true,
        customerIds: [],
        projectIds: [],
        teamIds: [],
        participantTicketIds: [],
      },
      budget: expect.objectContaining({
        consumeTickets: expect.any(Function),
        consumeRelated: expect.any(Function),
        assertActive: expect.any(Function),
      }),
      signal: undefined,
    });
    expect(fixture.commitReady).toHaveBeenCalledWith({
      recordId: 8,
      cacheKey: `REP2:${"a".repeat(64)}`,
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

    expect(rebuildResult).toEqual({
      state: "calculating",
      metrics,
      dataQuality: result.dataQuality,
      record: current,
    });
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
      dataQuality: result.dataQuality,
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

    expect(rebuildResult).toEqual({
      state: "ready",
      metrics,
      dataQuality: result.dataQuality,
      record: winner,
    });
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
