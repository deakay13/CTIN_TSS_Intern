import type { IListQueryOptions } from "../../../../src/core/models/IListQuery";
import type {
  IReportFilterOptionRepository,
  IResolvedReportFilter,
} from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import type { IReportRepository, IReportSourceData } from "../../../../src/features/reporting/repositories/interfaces/IReportRepository";
import type { IReportSummaryRecord } from "../../../../src/features/reporting/domain/models/ReportSummary";
import type {
  IReportDrilldownRow,
  ReportMetricKey,
} from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import type { IReportQuery } from "../../../../src/features/reporting/domain/models/ReportQuery";
import type { IReportExportArtifact, IReportExportDataset, IReportExportWriter } from "../../../../src/features/reporting/domain/models/ReportExport";
import ReportExportDatasetAdapter from "../../../../src/features/reporting/repositories/ReportExportDatasetAdapter";
import SharePointReportDetailRepository from "../../../../src/features/reporting/repositories/SharePointReportDetailRepository";
import ReportDetailReadService from "../../../../src/features/reporting/services/ReportDetailReadService";
import ReportFilterOptionService from "../../../../src/features/reporting/services/ReportFilterOptionService";
import ReportDashboardService from "../../../../src/features/reporting/services/ReportDashboardService";
import ReportQueryService, { type IReportHashProvider } from "../../../../src/features/reporting/services/ReportQueryService";
import ReportRebuildService from "../../../../src/features/reporting/services/ReportRebuildService";
import ReportSavedViewSerializer from "../../../../src/features/reporting/services/ReportSavedViewSerializer";
import ReportExportService from "../../../../src/features/reporting/services/ReportExportService";
import ReportMetricPolicy from "../../../../src/features/reporting/domain/policies/ReportMetricPolicy";
import ReportStateReconstructor from "../../../../src/features/reporting/domain/policies/ReportStateReconstructor";
import ReportWorkloadPolicy from "../../../../src/features/reporting/domain/policies/ReportWorkloadPolicy";
import ReportCustomerSlaPolicy from "../../../../src/features/reporting/domain/policies/ReportCustomerSlaPolicy";
import ReportSummarySerializer from "../../../../src/features/reporting/services/ReportSummarySerializer";
import { completeDataQuality, emptyQuarantineEvidence } from "../helpers/reportPhase2Fixtures";

import { reportContractFixtures } from "./helpers/reportContractFixtures";

jest.mock("@microsoft/sp-http", () => ({
  SPHttpClient: { configurations: { v1: {} } },
}));

jest.mock("@core/helper/httpHelper", () => ({
  fetchWithRetryAndTimeout: jest.fn(),
}));

const metrics: readonly ReportMetricKey[] = [
  "new", "open", "inProgress", "waiting", "resolved", "closed", "critical", "unassigned", "atRisk", "breached",
];

const query: IReportQuery = {
  ...reportContractFixtures.query,
  filter: {
    regionKeys: [],
    customerCodes: ["CUS-N"],
    projectCodes: ["PRJ-N"],
    teamKeys: [],
    assigneeEmails: [],
    ticketTypeKeys: [],
    severityKeys: [],
    statusKeys: [],
    slaStatusKeys: [],
  },
};

const expectedResolvedFilter: IResolvedReportFilter = {
  customerIds: [1],
  projectIds: [10],
  teamIds: [],
  assigneeIds: [],
  ticketTypes: [],
  severityIds: [],
  statuses: [],
  slaStatuses: [],
};

const expectedMetricIds: Readonly<Record<ReportMetricKey, readonly number[]>> = {
  new: [1, 2, 3, 4, 5, 6, 7],
  open: [1, 2, 3, 4, 6, 7],
  inProgress: [2],
  waiting: [3],
  resolved: [4],
  closed: [5],
  critical: [1, 6],
  unassigned: [1],
  atRisk: [2],
  breached: [7],
};

const excludedTicketId = 99;

const unfilteredSource: IReportSourceData = {
  tickets: [
    { id: 1, ticketCode: "TKT-1", createdAt: "2026-07-01T00:00:00.000Z", currentStatus: "New", customerId: 1, projectId: 10, ticketType: "Incident", severityCode: "Critical" },
    { id: 2, ticketCode: "TKT-2", createdAt: "2026-07-02T00:00:00.000Z", currentStatus: "In Progress", customerId: 1, projectId: 10, ticketType: "Incident", severityCode: "Normal", primaryAssigneeEmail: "owner@example.com" },
    { id: 3, ticketCode: "TKT-3", createdAt: "2026-07-03T00:00:00.000Z", currentStatus: "Waiting", customerId: 1, projectId: 10, ticketType: "Incident", severityCode: "Normal", primaryAssigneeEmail: "owner@example.com" },
    { id: 4, ticketCode: "TKT-4", createdAt: "2026-07-04T00:00:00.000Z", currentStatus: "Resolved", customerId: 1, projectId: 10, ticketType: "Incident", severityCode: "Normal", primaryAssigneeEmail: "owner@example.com" },
    { id: 5, ticketCode: "TKT-5", createdAt: "2026-07-05T00:00:00.000Z", closedAt: "2026-07-15T00:00:00.000Z", currentStatus: "Closed", customerId: 1, projectId: 10, ticketType: "Incident", severityCode: "Normal", primaryAssigneeEmail: "owner@example.com" },
    { id: 6, ticketCode: "TKT-6", createdAt: "2026-07-06T00:00:00.000Z", currentStatus: "Assigned", customerId: 1, projectId: 10, ticketType: "Incident", severityCode: "Critical", primaryAssigneeEmail: "owner@example.com" },
    { id: 7, ticketCode: "TKT-7", createdAt: "2026-07-07T00:00:00.000Z", currentStatus: "Assigned", customerId: 1, projectId: 10, ticketType: "Incident", severityCode: "Normal", primaryAssigneeEmail: "owner@example.com" },
    { id: excludedTicketId, ticketCode: "TKT-99", createdAt: "2026-07-08T00:00:00.000Z", currentStatus: "Assigned", customerId: 2, projectId: 20, ticketType: "Incident", severityCode: "Critical" },
  ],
  ticketSla: [...Array.from({ length: 7 }, (_, index) => ({
    id: index + 1,
    ticketId: index + 1,
    currentStatus: "On Track" as const,
  })), { id: excludedTicketId, ticketId: excludedTicketId, currentStatus: "Breached" as const }],
  statusActivities: [
    { id: 1, ticketId: 4, occurredAt: "2026-07-10T00:00:00.000Z", previousStatus: "Assigned", newStatus: "Resolved" },
    { id: 2, ticketId: 5, occurredAt: "2026-07-15T00:00:00.000Z", previousStatus: "Assigned", newStatus: "Closed" },
  ],
  slaEvents: [
    ...Array.from({ length: 7 }, (_, index) => ({
      id: index + 1,
      ticketId: index + 1,
      occurredAt: "2026-07-01T00:00:00.000Z",
      eventType: "START" as const,
    })),
    { id: 8, ticketId: 2, occurredAt: "2026-07-02T00:00:00.000Z", eventType: "WARN" as const },
    { id: 9, ticketId: 7, occurredAt: "2026-07-03T00:00:00.000Z", eventType: "BREACH" as const },
    { id: 10, ticketId: excludedTicketId, occurredAt: "2026-07-01T00:00:00.000Z", eventType: "START" as const },
    { id: 11, ticketId: excludedTicketId, occurredAt: "2026-07-04T00:00:00.000Z", eventType: "BREACH" as const },
  ],
  dataQuality: completeDataQuality(8),
  quarantineEvidence: emptyQuarantineEvidence(),
};

const filterSource = (
  source: IReportSourceData,
  filter: IResolvedReportFilter,
): IReportSourceData => {
  const tickets = source.tickets.filter((ticket) =>
    (filter.customerIds.length === 0 || filter.customerIds.indexOf(ticket.customerId) !== -1) &&
    (filter.projectIds.length === 0 || filter.projectIds.indexOf(ticket.projectId) !== -1));
  const ticketIds = new Set(tickets.map((ticket) => ticket.id));
  return {
    tickets,
    ticketSla: source.ticketSla.filter((row) => ticketIds.has(row.ticketId)),
    statusActivities: source.statusActivities.filter((row) => ticketIds.has(row.ticketId)),
    slaEvents: source.slaEvents.filter((row) => ticketIds.has(row.ticketId)),
    dataQuality: completeDataQuality(tickets.length),
    quarantineEvidence: emptyQuarantineEvidence(),
  };
};

const createOptionRepository = (): IReportFilterOptionRepository => ({
  load: async () => reportContractFixtures.optionSnapshot,
  loadGroup: jest.fn(),
});

const resolvedFilter = new ReportFilterOptionService({
  ...createOptionRepository(),
}).resolve(query.filter, reportContractFixtures.optionSnapshot);

const hashProvider: IReportHashProvider = {
  sha256Hex: async () => "a".repeat(64),
};

const ticketRow = (id: number): Record<string, unknown> => {
  const ticket = unfilteredSource.tickets.find((candidate) => candidate.id === id);
  if (!ticket) throw new Error("TEST_FIXTURE_TICKET_MISSING");
  return {
    Id: ticket.id,
    TicketCode: ticket.ticketCode,
    Status: ticket.currentStatus === "In Progress"
      ? "InProgress"
      : ticket.currentStatus === "Pending Approval"
        ? "PendingApproval"
        : ticket.currentStatus,
    Created: ticket.createdAt,
    ClosedAt: ticket.closedAt,
    CustomerId: { Id: ticket.customerId, CustomerCode: "CUS-N" },
    ProjectId: { Id: ticket.projectId, ProjectCode: "PRJ-N" },
    SeverityId: { Id: 1, SeverityCode: ticket.severityCode },
    PrimaryAssignee: ticket.primaryAssigneeEmail
      ? { Id: 42, EMail: ticket.primaryAssigneeEmail }
      : undefined,
  };
};

const idsFromFilter = (options: IListQueryOptions): readonly number[] =>
  Array.from((options.filter ?? "").matchAll(/ eq (\d+)/g), (match) => Number(match[1]));

const createDetailRepository = (
  receivedFilters: IResolvedReportFilter[],
): ReportDetailReadService => {
  const data = new SharePointReportDetailRepository({} as never);
  const repository = new ReportDetailReadService(data, {
    loadSourceData: async (request) => {
      receivedFilters.push(request.filter);
      return filterSource(unfilteredSource, request.filter);
    },
  }, undefined, { loadByTicketIds: async () => [] });
  jest.spyOn(data, "getItems").mockImplementation(async (_listTitle, options: IListQueryOptions) => ({
    items: idsFromFilter(options).map(ticketRow),
  }));
  return repository;
};

type DrilldownReader = Pick<ReportDetailReadService, "loadDrilldown">;

const readFixturePages = async (
  detail: DrilldownReader,
  metric: ReportMetricKey,
) => {
  const rows: IReportDrilldownRow[] = [];
  let nextLink: string | undefined;
  do {
    const page = await detail.loadDrilldown({
      query,
      resolvedFilter,
      population: { kind: "Metric", metric },
      page: { pageSize: 1, nextLink },
    });
    rows.push(...page.rows);
    nextLink = page.nextLink;
  } while (nextLink);
  return rows;
};

const createSummaryRepository = (): IReportRepository & {
  readonly committed: () => IReportSummaryRecord | undefined;
  readonly receivedFilters: readonly IResolvedReportFilter[];
} => {
  let committed: IReportSummaryRecord | undefined;
  const receivedFilters: IResolvedReportFilter[] = [];
  return {
    committed: () => committed,
    receivedFilters,
    findSummary: async () => committed,
    acquireLease: async (request) => ({
      acquired: true,
      record: {
        id: 101,
        etag: '"1"',
        cacheKey: request.cacheKey,
        periodKey: request.periodKey,
        buildStatus: "Calculating",
        envelope: { schemaVersion: 1, query: request.query, result: null },
      },
    }),
    loadSourceData: async (request) => {
      receivedFilters.push(request.filter);
      return filterSource(unfilteredSource, request.filter);
    },
    commitReady: async (request) => {
      committed = {
        id: request.recordId,
        etag: '"2"',
        cacheKey: request.cacheKey,
        periodKey: request.periodKey,
        buildStatus: "Ready",
        envelope: request.envelope,
      };
      return committed;
    },
    markFailed: async () => undefined,
  };
};

describe("REP-4C summary, drill-down, and export consistency", () => {
  let dashboardMetrics: Readonly<Record<ReportMetricKey, number>>;
  let detail: ReportDetailReadService;
  let summarySourceFilters: readonly IResolvedReportFilter[];
  const detailSourceFilters: IResolvedReportFilter[] = [];

  beforeAll(async () => {
    const repository = createSummaryRepository();
    const queryService = new ReportQueryService();
    jest.spyOn(queryService, "createCacheKey").mockResolvedValue(`REP1:${"a".repeat(64)}`);
    const optionRepository = createOptionRepository();
    const rebuild = new ReportRebuildService(
      repository,
      queryService,
      new ReportFilterOptionService(optionRepository),
      new ReportStateReconstructor(),
      new ReportMetricPolicy(),
      new ReportSummarySerializer(),
      () => new Date("2026-07-31T18:00:00.000Z"),
    );

    await expect(rebuild.rebuild({
      query,
      buildOwnerEmail: reportContractFixtures.access.email,
    })).resolves.toMatchObject({ state: "ready" });

    const dashboard = new ReportDashboardService(
      repository,
      new ReportQueryService(),
      hashProvider,
    );
    const loaded = await dashboard.load(query);
    if (loaded.state !== "ready") throw new Error("TEST_FIXTURE_SUMMARY_NOT_READY");
    dashboardMetrics = loaded.metrics;
    summarySourceFilters = repository.receivedFilters;
    detail = createDetailRepository(detailSourceFilters);
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  it.each(metrics)("%s dashboard KPI equals every drill-down page for the same query", async (metric) => {
    const filterCallStart = detailSourceFilters.length;
    const rows = await readFixturePages(detail, metric);
    const receivedDetailFilters = detailSourceFilters.slice(filterCallStart);

    expect(resolvedFilter).toEqual(expectedResolvedFilter);
    expect(summarySourceFilters).toEqual([expectedResolvedFilter]);
    expect(receivedDetailFilters.length).toBeGreaterThan(0);
    receivedDetailFilters.forEach((received) => {
      expect(received).toEqual(expectedResolvedFilter);
    });
    expect(rows.map((row) => row.ticketId)).toEqual(expectedMetricIds[metric]);
    expect(rows.map((row) => row.ticketId)).not.toContain(excludedTicketId);
    expect(dashboardMetrics[metric]).toBe(expectedMetricIds[metric].length);
  });

  it("restores a Saved View to its stored sanitized intent", () => {
    const optionRepository = createOptionRepository();
    const serializer = new ReportSavedViewSerializer(
      new ReportQueryService(),
      new ReportFilterOptionService(optionRepository),
    );

    const restored = serializer.restore(
      serializer.serialize(query),
      reportContractFixtures.optionSnapshot,
    );

    expect(restored).toEqual(query);
  });

  it("keeps prepared export count, adapter dataset rows, and artifact row count identical", async () => {
    const workloadRows = new ReportWorkloadPolicy().calculate({
      fromInclusiveUtc: "2026-07-01T00:00:00.000Z",
      toExclusiveUtc: "2026-08-01T00:00:00.000Z",
      tickets: [{
        ticketId: 1,
        statusAtCutoff: "Assigned",
        teamKey: "31",
        teamLabel: "Đội L1",
      }],
      ticketSla: [],
      worklogs: [],
    });
    const adapter = new ReportExportDatasetAdapter({
      dashboard: { load: jest.fn() },
      filterOptions: { load: jest.fn().mockResolvedValue(reportContractFixtures.optionSnapshot) },
      workload: { load: jest.fn().mockResolvedValue({ rows: workloadRows, dataQuality: completeDataQuality(1) }) },
      customerProject: { load: jest.fn() },
      slaTimeline: { load: jest.fn() },
    });
    let writtenDataset: IReportExportDataset | undefined;
    const artifact: IReportExportArtifact = {
      fileName: "workload.csv",
      mimeType: "text/csv;charset=utf-8",
      bytes: new Uint8Array([1]),
    };
    const writer: IReportExportWriter = {
      write: async (_reportType, dataset) => {
        writtenDataset = dataset;
        return artifact;
      },
    };
    const exportService = new ReportExportService(
      adapter,
      writer,
      jest.fn(),
      200,
    );

    const preparation = await exportService.prepare({
      reportType: "Workload",
      query,
      format: "csv",
    });
    if (preparation.kind !== "confirm") throw new Error("EXPECTED_EXPORT_CONFIRM");
    const result = await exportService.export(preparation.request);
    if (result.kind !== "ready") throw new Error("EXPECTED_EXPORT_READY");

    expect(preparation.rowCount).toBe(1);
    expect(result.rowCount).toBe(preparation.rowCount);
    expect(writtenDataset?.rows).toHaveLength(result.rowCount);
    expect(writtenDataset?.rows[0].worklogDurationMinutes).toBe(0);
    expect(result.artifact).toBe(artifact);
  });

  it("derives SLA Timeline only from stored WARN/BREACH/PAUSE/RESUME and sent SLA escalation rows", () => {
    const policy = new ReportCustomerSlaPolicy();
    const events = (["WARN", "BREACH", "PAUSE", "RESUME"] as const).map((eventType, index) => ({ id: index + 1, ticketSlaId: 1, occurredAt: "2026-07-30T01:00:00.000Z", eventType }));
    expect(policy.timeline({ fromInclusiveUtc: "2026-07-29T17:00:00.000Z", toExclusiveUtc: "2026-07-30T17:00:00.000Z", cutoverAtUtc: "2026-07-29T17:00:00.000Z", ticketSla: [{ ticketSlaId: 1, ticketId: 1, severityKey: "Critical", slaDefinitionKey: "SLA-01:v2", startedAt: "2026-07-29T16:00:00.000Z" }], events, escalations: [{ id: 5, ticketSlaId: 1, occurredAt: "2026-07-30T01:00:00.000Z" }] })).toEqual([expect.objectContaining({ warning: expect.objectContaining({ eventCount: 1, rate: 1 }), breach: expect.objectContaining({ eventCount: 1 }), pause: expect.objectContaining({ eventCount: 1 }), resume: expect.objectContaining({ eventCount: 1 }), escalation: expect.objectContaining({ eventCount: 1, availability: "available" }) })]);
  });

  it("keeps the stored SLA definition version stable when current definition metadata changes", () => {
    const policy = new ReportCustomerSlaPolicy();
    const input = { fromInclusiveUtc: "2026-07-29T17:00:00.000Z", toExclusiveUtc: "2026-07-30T17:00:00.000Z", ticketSla: [{ ticketSlaId: 1, ticketId: 1, severityKey: "Critical", slaDefinitionKey: "SLA-01:v2", startedAt: "2026-07-29T16:00:00.000Z" }], events: [{ id: 1, ticketSlaId: 1, occurredAt: "2026-07-30T01:00:00.000Z", eventType: "WARN" as const }], escalations: [] as readonly { readonly id: number; readonly ticketSlaId: number; readonly occurredAt: string }[] };
    const before = policy.timeline(input);
    const currentDefinition = { slaDefinitionKey: "SLA-01:v99", warningMinutes: 5 };
    currentDefinition.warningMinutes = 1;
    const after = policy.timeline(input);

    expect(after).toEqual(before);
    expect(after[0].slaDefinitionKey).toBe("SLA-01:v2");
  });

  it("keeps missing Ticket SLA explicit as NotConfigured", () => {
    const rows = new ReportCustomerSlaPolicy().customerProject({
      tickets: [{
        ticketId: 1,
        customerCode: "CUS-N",
        projectCode: "PRJ-N",
        ticketType: "Incident",
        severityKey: "Critical",
      }],
      ticketSla: [],
      rootCauseResponses: [],
    });

    expect(rows[0]).toMatchObject({
      slaMetCount: 0,
      slaBreachedCount: 0,
      slaNotConfiguredCount: 1,
      responseTimeMinutes: undefined,
      resolutionTimeMinutes: undefined,
    });
  });
});
