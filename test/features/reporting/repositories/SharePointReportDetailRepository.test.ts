import type { IListQueryOptions } from "../../../../src/core/models/IListQuery";
import { REPORT_MAX_ELAPSED_MS, REPORT_MAX_RELATED_ROWS, REPORT_MAX_TICKETS } from "../../../../src/features/reporting/config/reportSharePointSchema";
import type { IReportPage, IReportSlaRiskRow } from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import type { IReportSourceData, ILoadReportSourceRequest } from "../../../../src/features/reporting/repositories/interfaces/IReportRepository";
import SharePointReportDetailRepository from "../../../../src/features/reporting/repositories/SharePointReportDetailRepository";
import ReportDetailReadService from "../../../../src/features/reporting/services/ReportDetailReadService";
import ReportWorkloadReadService from "../../../../src/features/reporting/services/ReportWorkloadReadService";
import ReportWorkBudget from "../../../../src/features/reporting/domain/policies/ReportWorkBudget";
import {
  completeDataQuality,
  emptyQuarantineEvidence,
  query,
  resolvedFilter,
} from "../helpers/reportPhase2Fixtures";

jest.mock("@core/repositories/ListRepository", () => {
  const BaseListRepository = jest.requireActual(
    "../../../__mocks__/core/repositories/ListRepository",
  ).default;
  return {
    __esModule: true,
    default: class extends BaseListRepository {
      public async uploadAttachment(): Promise<Record<string, unknown>> { return {}; }
      public async deleteAttachment(): Promise<void> { return undefined; }
      public async ensureUser(): Promise<number> { return 1; }
    },
  };
});

jest.mock("@core/helper/httpHelper", () => ({
  fetchWithRetryAndTimeout: jest.fn(),
}));

const ticketFact = (id: number) => ({
  id,
  ticketCode: `TKT-${id}`,
  createdAt: "2026-07-01T00:00:00.000Z",
  currentStatus: "In Progress" as const,
  customerId: 11,
  projectId: 21,
  customerCode: "CUS-A",
  projectCode: "PRJ-A",
  ticketType: "Incident" as const,
  severityCode: "Normal",
  primaryAssigneeEmail: "engineer@ctin.vn",
});

const riskSource = (count: number): IReportSourceData => ({
  tickets: Array.from({ length: count }, (_, index) => ticketFact(index + 1)),
  ticketSla: Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    ticketId: index + 1,
    currentStatus: "At Risk" as const,
  })),
  statusActivities: [],
  slaEvents: Array.from({ length: count }, (_, index) => [{
    id: (index * 2) + 1,
    ticketId: index + 1,
    occurredAt: "2026-07-01T00:00:00.000Z",
    eventType: "START" as const,
  }, {
    id: (index * 2) + 2,
    ticketId: index + 1,
    occurredAt: "2026-07-02T00:00:00.000Z",
    eventType: "WARN" as const,
  }]).reduce((all, events) => all.concat(events), []),
  dataQuality: completeDataQuality(count),
  quarantineEvidence: emptyQuarantineEvidence(),
});

const source: IReportSourceData = {
  tickets: [ticketFact(1), { ...ticketFact(2), currentStatus: "Closed" }, ticketFact(3)],
  ticketSla: [
    { id: 1, ticketId: 1, currentStatus: "At Risk" },
    { id: 2, ticketId: 2, currentStatus: "Breached" },
    { id: 3, ticketId: 3, currentStatus: "At Risk" },
  ],
  statusActivities: [],
  slaEvents: [
    { id: 1, ticketId: 1, occurredAt: "2026-07-01T00:00:00.000Z", eventType: "START" },
    { id: 2, ticketId: 1, occurredAt: "2026-07-02T00:00:00.000Z", eventType: "WARN" },
    { id: 3, ticketId: 2, occurredAt: "2026-07-01T00:00:00.000Z", eventType: "BREACH" },
    { id: 4, ticketId: 3, occurredAt: "2026-07-01T00:00:00.000Z", eventType: "START" },
    { id: 5, ticketId: 3, occurredAt: "2026-07-02T00:00:00.000Z", eventType: "WARN" },
  ],
  dataQuality: completeDataQuality(3),
  quarantineEvidence: emptyQuarantineEvidence(),
};

const ticketRow = (id: number, overrides: Record<string, unknown> = {}) => ({
  Id: id,
  TicketCode: `TKT-${id}`,
  Status: "InProgress",
  Created: "2026-07-01T00:00:00.000Z",
  CustomerId: { Id: 11, CustomerCode: "CUS-A" },
  ProjectId: { Id: 21, ProjectCode: "PRJ-A" },
  SeverityId: { Id: 51, SeverityCode: "Normal", Level: "3" },
  PrimaryAssignee: { Id: 41, EMail: "engineer@ctin.vn" },
  ...overrides,
});

const slaRow = (id: number, overrides: Record<string, unknown> = {}) => ({
  Id: 1000 + id,
  TicketId: { Id: id },
  SlaStatus: "At Risk",
  ResponseMinutesActual: 10,
  ResolutionMinutesActual: 20,
  ResponseDueAt: "2026-08-01T00:30:00.000Z",
  ResolutionDueAt: "2026-08-01T01:00:00.000Z",
  ...overrides,
});

const idsFromFilter = (options: IListQueryOptions): number[] =>
  Array.from((options.filter ?? "").matchAll(/ eq (\d+)/g), (match) => Number(match[1]));

const createRepository = (reportSource: IReportSourceData = source, sourceOverride?: { loadSourceData: jest.Mock }) => {
  const data = new SharePointReportDetailRepository({} as never);
  const sourceRepository = sourceOverride ?? { loadSourceData: jest.fn().mockResolvedValue(reportSource) };
  const detail = new ReportDetailReadService(data, sourceRepository);
  const workload = new ReportWorkloadReadService(data, sourceRepository);
  const aggregate = Object.assign(detail, { loadWorkload: workload.loadWorkload.bind(workload) }) as typeof detail & Pick<ReportWorkloadReadService, "loadWorkload"> & Pick<SharePointReportDetailRepository,
    "getItems" | "getItemsByUrl" | "getAllItems" | "addItem" | "updateItem" | "deleteItem" | "uploadAttachment" | "deleteAttachment" | "ensureUser">;
  const raw = data as any;
  ["getItems", "getItemsByUrl", "getAllItems", "addItem", "updateItem", "deleteItem", "uploadAttachment", "deleteAttachment", "ensureUser"].forEach((name) => {
    (aggregate as any)[name] = raw[name].bind(raw);
    raw[name] = (...args: unknown[]) => (aggregate as any)[name](...args);
  });
  return aggregate;
};

describe("SharePointReportDetailRepository", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("emits JSON detail fetch diagnostics for hydrated ticket rows", async () => {
    const repository = new SharePointReportDetailRepository({} as never);
    const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [ticketRow(1), ticketRow(2)] });

    const result = await repository.loadTicketRows([1, 2], new ReportWorkBudget(), undefined, "rep.drilldown");

    expect(result.value).toHaveLength(2);
    const payloads = info.mock.calls
      .filter(([tag]) => tag === "[TSS_REP_DETAIL_FETCH_TRACE]")
      .map(([, payload]) => JSON.parse(String(payload)));
    expect(payloads).toEqual(expect.arrayContaining([
      expect.objectContaining({
        listTitle: "TSS_Tickets",
        kind: "tickets",
        pageCount: 1,
        rawRowCount: 2,
        mappedRowCount: 2,
        top: 2,
        durationMs: expect.any(Number),
      }),
    ]));
    expect(JSON.stringify(payloads)).not.toContain("engineer@ctin.vn");
  });

  it("maps SharePoint ticket rows to typed detail records at the repository boundary", async () => {
    const repository = new SharePointReportDetailRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [ticketRow(1)] });

    const result = await repository.loadTicketRows([1], new ReportWorkBudget());

    expect(result.value).toEqual([expect.objectContaining({ ticketId: 1, ticketCode: "TKT-1", severityLevelName: "3" })]);
    expect(result.value[0]).not.toHaveProperty("Id");
    const options = getItems.mock.calls[0][1] as IListQueryOptions;
    expect(options.select).toContain("SeverityId/Level");
    expect(result.quarantineEvidence).toEqual(emptyQuarantineEvidence());
  });

  it("loads a dedicated SLA Risk ticket projection with numeric Severity Level", async () => {
    const repository = new SharePointReportDetailRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [ticketRow(1)] });

    const result = await repository.loadSlaRiskTicketRows([1], new ReportWorkBudget());

    expect(result.value).toEqual([expect.objectContaining({ ticketId: 1, severityLevel: 3 })]);
    const options = getItems.mock.calls[0][1] as IListQueryOptions;
    expect(options.select).toContain("SeverityId/Level");
    expect(options.expand).toContain("SeverityId");
  });

  it("accepts only a continuation bound to the same population", async () => {
    const repository = createRepository();
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [ticketRow(1)] });
    const first = await repository.loadDrilldown({
      query,
      resolvedFilter,
      population: { kind: "Metric", metric: "open" },
      page: { pageSize: 1 },
    });
    expect(first.nextLink).toEqual(expect.any(String));

    await expect(repository.loadDrilldown({
      query,
      resolvedFilter,
      population: { kind: "Metric", metric: "breached" },
      page: { pageSize: 1, nextLink: first.nextLink },
    })).rejects.toThrow("REPORT_DETAIL_CONTINUATION_INVALID");
  });

  it("rejects a continuation when the resolved scope changes", async () => {
    const repository = createRepository();
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [ticketRow(1)] });
    const first = await repository.loadDrilldown({
      query,
      resolvedFilter,
      population: { kind: "Metric", metric: "open" },
      page: { pageSize: 1 },
    });

    await expect(repository.loadDrilldown({
      query,
      resolvedFilter: { ...resolvedFilter, customerIds: [99] },
      population: { kind: "Metric", metric: "open" },
      page: { pageSize: 1, nextLink: first.nextLink },
    })).rejects.toThrow("REPORT_DETAIL_CONTINUATION_INVALID");
  });

  it("rejects a continuation when the normalized query changes", async () => {
    const repository = createRepository();
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [ticketRow(1)] });
    const first = await repository.loadDrilldown({
      query,
      resolvedFilter,
      population: { kind: "Metric", metric: "open" },
      page: { pageSize: 1 },
    });
    const changedQuery = {
      ...query,
      dateRange: {
        ...query.dateRange,
        fromInclusive: "2026-07-02T17:00:00.000Z",
      },
    };

    await expect(repository.loadDrilldown({
      query: changedQuery,
      resolvedFilter,
      population: { kind: "Metric", metric: "open" },
      page: { pageSize: 1, nextLink: first.nextLink },
    })).rejects.toThrow("REPORT_DETAIL_CONTINUATION_INVALID");
  });

  it("normalizes CustomerProject keys and excludes other customer/project rows", async () => {
    const repository = createRepository({
      ...source,
      tickets: [
        ticketFact(1),
        { ...ticketFact(2), currentStatus: "Closed" },
      ],
    });
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [
        ticketRow(1),
        ticketRow(2, { Status: "Closed" }),
        ticketRow(3, {
          CustomerId: { Id: 12, CustomerCode: "CUS-B" },
          ProjectId: { Id: 22, ProjectCode: "PRJ-B" },
        }),
      ],
    });

    const result = await repository.loadDrilldown({
      query,
      resolvedFilter,
      population: {
        kind: "CustomerProject",
        customerCode: " CUS-A ",
        projectCode: " PRJ-A ",
      },
      page: { pageSize: 200 },
    });

    expect(result.rows.map((row) => row.ticketId)).toEqual([1]);
  });

  it("narrows the complete effective-query population for a Workload engineer, including closed tickets", async () => {
    const repository = createRepository({
      ...source,
      tickets: [
        { ...ticketFact(1), primaryAssigneeEmail: "engineer@ctin.vn" },
        { ...ticketFact(2), currentStatus: "Closed", closedAt: "2026-07-20T00:00:00.000Z", primaryAssigneeEmail: " ENGINEER@CTIN.VN " },
      ],
    });
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [ticketRow(1), ticketRow(2, { Status: "Closed" })] });

    const result = await repository.loadDrilldown({
      query,
      resolvedFilter,
      population: { kind: "WorkloadEngineer", assigneeEmail: " Engineer@ctin.vn " },
      page: { pageSize: 20 },
    });

    expect(result.rows.map((row) => row.ticketId)).toEqual([1, 2]);
  });

  it("reads Worklog activities through bounded continuation pages without broad reads", async () => {
    const repository = createRepository({ ...source, tickets: [{ ...ticketFact(1), assignedTeamId: 31 }] });
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [{ TicketId: { Id: 1 }, ActivityType: "Worklog", DurationMinutes: 20 }],
      nextLink: "opaque-worklog-next",
    });
    const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl").mockResolvedValue({
      items: [{ TicketId: { Id: 1 }, ActivityType: "Worklog", DurationMinutes: 10 }],
    });
    const getAllItems = jest.spyOn(repository, "getAllItems");

    const result = await repository.loadWorkload({
      query,
      resolvedFilter,
      groupOptions: { teams: [], assignees: [] },
    });

    const activityCall = getItems.mock.calls[0];
    const options = activityCall[1] as IListQueryOptions;
    expect(activityCall[0]).toBe("TSS_TicketActivities");
    expect(options).toMatchObject({ top: 200 });
    expect(options.select).toEqual(expect.arrayContaining(["DurationMinutes", "OccurredAt"]));
    expect(options.filter).toContain("ActivityType eq 'Worklog'");
    expect(options.filter).toContain("ActivityType eq 'WorklogCorrection'");
    expect(options.filter).toContain(`OccurredAt ge '${query.dateRange.fromInclusive}'`);
    expect(options.filter).toContain(`OccurredAt lt '${query.dateRange.toExclusive}'`);
    expect(options.filter).not.toContain(" ne ");
    expect(options.orderBy).toEqual([
      { field: "OccurredAt", ascending: true },
      { field: "Id", ascending: true },
    ]);
    expect(getItemsByUrl).toHaveBeenCalledWith("opaque-worklog-next", undefined);
    expect(getAllItems).not.toHaveBeenCalled();
    expect(result.rows).toEqual(expect.arrayContaining([expect.objectContaining({
      groupKind: "Engineer", worklogDuration: { kind: "minutes", value: 30 },
    })]));
  });

  it("shares related and elapsed budgets with Worklog reads and preserves safe repository errors", async () => {
    const relatedBudgetRepository = createRepository(source, {
      loadSourceData: jest.fn(async (request: ILoadReportSourceRequest) => {
        request.budget.consumeRelated(REPORT_MAX_RELATED_ROWS);
        return { ...source, tickets: [ticketFact(1)] };
      }),
    });
    jest.spyOn(relatedBudgetRepository, "getItems").mockResolvedValue({ items: [{ TicketId: { Id: 1 }, ActivityType: "Worklog", DurationMinutes: 1 }] });
    await expect(relatedBudgetRepository.loadWorkload({
      query,
      resolvedFilter,
      groupOptions: { teams: [], assignees: [] },
    })).rejects.toThrow("REPORT_DETAIL_BUDGET_EXCEEDED");

    const failureRepository = createRepository({ ...source, tickets: [ticketFact(1)] });
    jest.spyOn(failureRepository, "getItems").mockRejectedValue(new Error("tenant Worklog details"));
    await expect(failureRepository.loadWorkload({
      query,
      resolvedFilter,
      groupOptions: { teams: [], assignees: [] },
    })).rejects.toThrow("REPORT_DETAIL_SOURCE_UNAVAILABLE");

    const abortRepository = createRepository({ ...source, tickets: [ticketFact(1)] });
    const abort = new Error("Aborted");
    abort.name = "AbortError";
    jest.spyOn(abortRepository, "getItems").mockRejectedValue(abort);
    await expect(abortRepository.loadWorkload({
      query,
      resolvedFilter,
      groupOptions: { teams: [], assignees: [] },
    })).rejects.toBe(abort);
  });

  it("loads Customer/Project metrics from scoped Ticket and stored Ticket SLA rows", async () => {
    const scopedSource: IReportSourceData = {
      ...source,
      tickets: [ticketFact(1), ticketFact(2)],
      ticketSla: [
        { id: 1001, ticketId: 1, currentStatus: "Met" },
        { id: 1002, ticketId: 2, currentStatus: "Breached" },
      ],
      slaEvents: [
        ...source.slaEvents,
        { id: 6, ticketId: 1, occurredAt: "2026-07-20T00:00:00.000Z", eventType: "MET" },
      ],
    };
    const loadSourceData = jest.fn().mockResolvedValue(scopedSource);
    const repository = createRepository(scopedSource, { loadSourceData });
    const getItems = jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => listTitle === "TSS_Tickets"
        ? { items: [ticketRow(1), ticketRow(2)] }
        : { items: [
          slaRow(1, { SlaStatus: "Met" }),
          slaRow(2, { SlaStatus: "Breached" }),
        ] },
    );

    const result = await repository.loadCustomerProject({ query, resolvedFilter });

    expect(loadSourceData).toHaveBeenCalledWith(expect.objectContaining({ filter: resolvedFilter }));
    expect(result.rows).toEqual([expect.objectContaining({
      grain: "CustomerProject",
      customerCode: "CUS-A",
      projectCode: "PRJ-A",
      ticketVolume: 2,
      slaMetCount: 1,
      slaBreachedCount: 1,
      topRootCauses: [],
    })]);
    expect(getItems).toHaveBeenCalled();
  });

  it("loads SLA Timeline from scoped stored events, definition snapshots and sent SLA outbox escalation", async () => {
    const repository = createRepository({
      ...source,
      tickets: [
        { ...ticketFact(1), severityCode: "Critical" },
        { ...ticketFact(2), severityCode: "Major" },
      ],
    });
    const getItems = jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        if (listTitle === "TSS_TicketSLA") return { items: [
          { Id: 1001, TicketId: { Id: 1 }, SLADefinitionId: { Id: 201 }, PolicyRevisionLabel: "2.0", Created: "2026-07-01T00:00:00.000Z" },
          { Id: 1002, TicketId: { Id: 2 }, SLADefinitionId: { Id: 202 }, PolicyRevisionLabel: "3.0", Created: "2026-07-01T00:00:00.000Z" },
        ] };
        if (listTitle === "TSS_SLADefinitions") return { items: [
          { Id: 201, SlaCode: "SLA-01", OData__UIVersionString: "4.0", SeverityId: { Id: 51, Level: "Critical" } },
          { Id: 202, SlaCode: "SLA-02", OData__UIVersionString: "5.0", SeverityId: { Id: 52, Level: "Major" } },
        ] };
        if (listTitle === "TSS_TicketSLAEvents") return { items: [
          { Id: 1, TicketId: { Id: 1 }, TicketSLAId: { Id: 1001 }, EventType: "WARN", OccurredAt: "2026-07-02T00:00:00.000Z" },
          { Id: 2, TicketId: { Id: 1 }, TicketSLAId: { Id: 1001 }, EventType: "BREACH", OccurredAt: "2026-07-03T00:00:00.000Z" },
          { Id: 3, TicketId: { Id: 2 }, TicketSLAId: { Id: 1002 }, EventType: "PAUSE", OccurredAt: "2026-07-04T00:00:00.000Z" },
          { Id: 4, TicketId: { Id: 2 }, TicketSLAId: { Id: 1002 }, EventType: "RESUME", OccurredAt: "2026-07-05T00:00:00.000Z" },
        ] };
        return { items: [
          { Id: 5, TicketId: { Id: 1 }, TicketSLAId: { Id: 1001 }, SourceModule: "SLA", Status: "Sent", ActionType: "L1", SentAt: "2026-07-06T00:00:00.000Z" },
        ] };
      },
    );

    const result = await repository.loadSlaTimeline({ query, resolvedFilter });

    expect(result.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ day: "2026-07-03", severityKey: "Critical", slaDefinitionKey: "SLA-01@2.0", breach: expect.objectContaining({ eventCount: 1 }) }),
      expect.objectContaining({ day: "2026-07-04", severityKey: "Major", slaDefinitionKey: "SLA-02@3.0", pause: expect.objectContaining({ eventCount: 1 }) }),
    ]));
    const callsByList = new Map(getItems.mock.calls.map((call) => [call[0], call[1] as IListQueryOptions]));
    expect(callsByList.get("TSS_TicketSLA")).toMatchObject({
      select: ["Id", "TicketId/Id", "SLADefinitionId/Id", "PolicyRevisionLabel", "Created"],
      expand: ["TicketId", "SLADefinitionId"],
    });
    expect(callsByList.get("TSS_SLADefinitions")?.select).toEqual(["Id", "SlaCode", "OData__UIVersionString", "SeverityId/Level"]);
    expect(callsByList.get("TSS_TicketSLAEvents")?.filter).toContain("EventType eq 'WARN'");
    expect(callsByList.get("TSS_NotificationLogs")?.filter).toContain("SourceModule eq 'SLA'");
    getItems.mock.calls.forEach((call) => {
      const options = call[1] as IListQueryOptions;
      expect(options.top).toBeLessThan(5000);
      expect(options.filter).not.toContain(" ne ");
    });
  });

  it("stops a repeated SharePoint continuation while hydrating SLA Timeline", async () => {
    const repository = new SharePointReportDetailRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [{ Id: 1001, TicketId: { Id: 1 }, SLADefinitionId: { Id: 201 }, Created: "2026-07-01T00:00:00.000Z" }],
      nextLink: "opaque-repeat",
    });
    jest.spyOn(repository, "getItemsByUrl").mockResolvedValue({
      items: [],
      nextLink: "opaque-repeat",
    });

    await expect(repository.loadSlaTimelineSource({
      ticketIds: [1],
      fromInclusiveUtc: query.dateRange.fromInclusive,
      toExclusiveUtc: query.dateRange.toExclusive,
      budget: new ReportWorkBudget(),
    })).rejects.toThrow("REPORT_DETAIL_CONTINUATION_REPEATED");
  });

  it.each([
    { kind: "CustomerProject" as const },
    { kind: "CustomerProject" as const, customerCode: " " },
    { kind: "CustomerProject" as const, projectCode: "\t" },
  ])("rejects a CustomerProject population without a usable narrowing key", async (population) => {
    const repository = createRepository();

    await expect(repository.loadDrilldown({
      query,
      resolvedFilter,
      population,
      page: { pageSize: 20 },
    })).rejects.toThrow("REPORT_DETAIL_REQUEST_INVALID");
  });

  it("pages SLA Risk by remaining time, numeric Severity Level, Project and Ticket ID", async () => {
    const baseSource = riskSource(4);
    const repository = createRepository({
      ...baseSource,
      slaEvents: baseSource.slaEvents.map((event) => event.ticketId <= 2 && event.eventType === "WARN"
        ? { ...event, eventType: "BREACH" as const }
        : event),
    });
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => listTitle === "TSS_Tickets"
        ? { items: [
          ticketRow(1, { SeverityId: { Id: 51, SeverityCode: "Low", Level: "2" }, ProjectId: { Id: 21, ProjectCode: "P-A" } }),
          ticketRow(2, { SeverityId: { Id: 51, SeverityCode: "Critical", Level: "1" }, ProjectId: { Id: 21, ProjectCode: "P-Z" } }),
          ticketRow(3, { SeverityId: { Id: 51, SeverityCode: "Major", Level: "1" }, ProjectId: { Id: 21, ProjectCode: "P-A" } }),
          ticketRow(4, { SeverityId: { Id: 51, SeverityCode: "High", Level: "1" }, ProjectId: { Id: 21, ProjectCode: "P-A" } }),
        ] }
        : { items: [
          slaRow(1, { ResolutionDueAt: "2026-07-31T22:00:00.000Z" }),
          slaRow(2, { ResolutionDueAt: "2026-07-31T23:00:00.000Z" }),
          slaRow(3, { ResolutionDueAt: "2026-08-01T00:15:00.000Z" }),
          slaRow(4, { ResolutionDueAt: undefined }),
        ] },
    );

    const first = await repository.loadSlaRisk({
      query,
      resolvedFilter,
      asOfUtc: "2026-08-01T00:00:00.000Z",
      page: { pageSize: 2 },
    } as never) as unknown as IReportPage<IReportSlaRiskRow>;
    const second = await repository.loadSlaRisk({
      query,
      resolvedFilter,
      asOfUtc: "2026-08-01T00:00:00.000Z",
      page: { pageSize: 2, nextLink: first.nextLink },
    } as never) as unknown as IReportPage<IReportSlaRiskRow>;

    expect(first.rows.map((row) => row.ticketId)).toEqual([1, 2]);
    expect(second.rows.map((row) => row.ticketId)).toEqual([3, 4]);
    expect(first.rows[0]).not.toHaveProperty("severityLevel");
  });

  it("caps SLA Risk output and every hydration read at 200 without broad reads or writes", async () => {
    const reportSource = riskSource(201);
    const repository = createRepository(reportSource);
    const getItems = jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string, options: IListQueryOptions) => {
        const ids = idsFromFilter(options);
        return {
          items: listTitle === "TSS_Tickets"
            ? ids.map((id) => ticketRow(id))
            : ids.map((id) => slaRow(id)),
        };
      },
    );
    const getAllItems = jest.spyOn(repository, "getAllItems");
    const addItem = jest.spyOn(repository, "addItem");
    const updateItem = jest.spyOn(repository, "updateItem");
    const deleteItem = jest.spyOn(repository, "deleteItem");
    const uploadAttachment = jest.spyOn(repository, "uploadAttachment");
    const deleteAttachment = jest.spyOn(repository, "deleteAttachment");
    const ensureUser = jest.spyOn(repository, "ensureUser");

    const result = await repository.loadSlaRisk({
      query,
      resolvedFilter,
      asOfUtc: "2026-08-01T00:00:00.000Z",
      page: { pageSize: 200 },
    } as never) as unknown as IReportPage<IReportSlaRiskRow>;

    expect(result.rows).toHaveLength(200);
    expect(result.nextLink).toEqual(expect.any(String));
    getItems.mock.calls.forEach((call) => {
      const options = call[1] as IListQueryOptions;
      expect(options.top).toBeLessThanOrEqual(200);
      expect(options.filter).not.toContain(" ne ");
    });
    expect(getAllItems).not.toHaveBeenCalled();
    expect(addItem).not.toHaveBeenCalled();
    expect(updateItem).not.toHaveBeenCalled();
    expect(deleteItem).not.toHaveBeenCalled();
    expect(uploadAttachment).not.toHaveBeenCalled();
    expect(deleteAttachment).not.toHaveBeenCalled();
    expect(ensureUser).not.toHaveBeenCalled();
  });

  it("charges hydration rows to the same Ticket work budget as source loading", async () => {
    const loadSourceData = jest.fn(async (request: ILoadReportSourceRequest) => {
      request.budget.consumeTickets(REPORT_MAX_TICKETS);
      return riskSource(1);
    });
    const repository = createRepository(source, { loadSourceData });
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [ticketRow(1)] });

    await expect(repository.loadDrilldown({
      query,
      resolvedFilter,
      population: { kind: "Metric", metric: "open" },
      page: { pageSize: 1 },
    })).rejects.toThrow("REPORT_DETAIL_BUDGET_EXCEEDED");
  });

  it("checks the shared time budget before hydration reads", async () => {
    let reads = 0;
    const budget = new ReportWorkBudget(() => (reads++ === 0 ? 0 : REPORT_MAX_ELAPSED_MS + 1));
    const repository = new SharePointReportDetailRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [ticketRow(1)] });

    await expect(repository.loadTicketRows([1], budget)).rejects.toThrow("REPORT_DETAIL_BUDGET_EXCEEDED");
    expect(getItems).not.toHaveBeenCalled();
  });

  it("sanitizes direct SharePoint hydration failures", async () => {
    const repository = createRepository(riskSource(1));
    jest.spyOn(repository, "getItems")
      .mockRejectedValue(new Error("tenant list details must not escape"));

    await expect(repository.loadDrilldown({
      query,
      resolvedFilter,
      population: { kind: "Metric", metric: "open" },
      page: { pageSize: 1 },
    })).rejects.toThrow("REPORT_DETAIL_SOURCE_UNAVAILABLE");
  });

  it("preserves AbortError from direct SharePoint hydration", async () => {
    const repository = createRepository(riskSource(1));
    const abort = new Error("Aborted");
    abort.name = "AbortError";
    jest.spyOn(repository, "getItems").mockRejectedValue(abort);

    await expect(repository.loadDrilldown({
      query,
      resolvedFilter,
      population: { kind: "Metric", metric: "open" },
      page: { pageSize: 1 },
    })).rejects.toBe(abort);
  });
});
