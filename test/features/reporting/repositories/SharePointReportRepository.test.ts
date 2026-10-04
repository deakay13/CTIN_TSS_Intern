import SharePointReportRepository from "../../../../src/features/reporting/repositories/SharePointReportRepository";
import { runInThisContext } from "vm";
import type { IListQueryOptions } from "../../../../src/core/models/IListQuery";
import type { IReportTicketFact } from "../../../../src/features/reporting/domain/models/ReportFacts";
import type { IResolvedReportFilter } from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import type { IReportFilter } from "../../../../src/features/reporting/domain/models/ReportQuery";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import ReportMetricPolicy from "../../../../src/features/reporting/domain/policies/ReportMetricPolicy";
import ReportWorkBudget from "../../../../src/features/reporting/domain/policies/ReportWorkBudget";
import type { IReportDataScopeQuery } from "../../../../src/features/reporting/domain/policies/ReportDataScopeQueryPolicy";

jest.mock("@core/helper/httpHelper", () => ({
  fetchWithRetryAndTimeout: jest.fn(),
}));

const mockedFetchWithRetryAndTimeout =
  fetchWithRetryAndTimeout as jest.MockedFunction<
    typeof fetchWithRetryAndTimeout
  >;

const NodeAbortController = runInThisContext(
  "AbortController",
) as typeof AbortController;

const emptyFilter: IReportFilter = {
  regionKeys: [],
  customerCodes: [],
  projectCodes: [],
  teamKeys: [],
  assigneeEmails: [],
  ticketTypeKeys: [],
  severityKeys: [],
  statusKeys: [],
  slaStatusKeys: [],
};

const query = {
  dateRange: {
    fromInclusive: "2026-06-30T17:00:00.000Z",
    toExclusive: "2026-07-31T17:00:00.000Z",
    timeZone: "Asia/Ho_Chi_Minh" as const,
  },
  filter: emptyFilter,
};

const summaryEnvelope = {
  schemaVersion: 1 as const,
  query,
  result: {
    generatedAt: "2026-07-31T18:01:00.000Z",
    sourceCounts: {
      tickets: 10,
      relatedRows: 20,
    },
    metrics: {
      new: 1,
      open: 2,
      inProgress: 3,
      waiting: 4,
      resolved: 5,
      closed: 6,
      critical: 7,
      unassigned: 8,
      atRisk: 9,
      breached: 10,
    },
    dataQuality: {
      status: "complete" as const,
      candidateTicketCount: 10,
      excludedTicketCount: 0,
      validTicketCount: 10,
      excludedRatioPercent: 0,
      severity: "none" as const,
      reasonCounts: {},
    },
  },
};

const summaryRow = (
  buildStatus: "Ready" | "Calculating" | "Failed",
  overrides: Record<string, unknown> = {},
) => ({
  Id: 8,
  "@odata.etag": "\"1\"",
  PeriodKey: "2026-07",
  CacheKey: "REP:v1:lease",
  BuildStatus: buildStatus,
  BuildLeaseUntil: buildStatus === "Calculating"
    ? "2026-07-31T18:02:00.000Z"
    : undefined,
  BuildOwnerEmail: buildStatus === "Calculating"
    ? "current@example.com"
    : undefined,
  MetricJson: JSON.stringify(
    buildStatus === "Ready"
      ? summaryEnvelope
      : { schemaVersion: 1, query, result: null },
  ),
  ...overrides,
});

const httpResponse = (status: number) => ({
  status,
  ok: status >= 200 && status < 300,
  text: jest.fn(),
  json: jest.fn(),
});

const acquireRequest = {
  cacheKey: "REP:v1:lease",
  periodKey: "2026-07",
  query,
  buildOwnerEmail: " OWNER@Example.com ",
  buildStartedAtUtc: "2026-07-31T18:00:00.000Z",
};

const sourceRequest = () => ({
  fromInclusiveUtc: "2026-06-30T17:00:00.000Z",
  toExclusiveUtc: "2026-07-31T17:00:00.000Z",
  buildStartedAtUtc: "2026-07-31T18:00:00.000Z",
  filter: resolvedFilter(),
  dataScope: { all: true, customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [] } as IReportDataScopeQuery,
  budget: new ReportWorkBudget(),
});

const resolvedFilter = (): IResolvedReportFilter => ({
  customerIds: [],
  projectIds: [],
  teamIds: [],
  assigneeIds: [],
  ticketTypes: [],
  severityIds: [],
  statuses: [],
  slaStatuses: [],
});

const ticketRow = (id: number) => ({
  Id: id,
  TicketCode: `TKT-${id}`,
  Status: "Assigned",
  CustomerId: { Id: 11, CustomerCode: "CUS-A" },
  ProjectId: { Id: 21, ProjectCode: "PRJ-A" },
  AssignedTeamId: { Id: 31 },
  TicketType: "Incident",
  Created: "2026-07-01T00:00:00.000Z",
  ClosedAt: undefined as string | undefined,
  SeverityId: { Id: 1, SeverityCode: "Major" },
  PrimaryAssignee: { Id: 41, EMail: "owner@example.com" },
});

const ticketSlaRow = (id: number) => ({
  Id: id,
  TicketIdId: id,
  SlaStatus: "On Track",
});

const slaEventRow = (id: number) => ({
  Id: id,
  TicketIdId: 1,
  TicketSLAIdId: 1,
  EventType: "START",
  OccurredAt: "2026-06-01T00:00:00.000Z",
});

const activityRow = (id: number) => ({
  Id: id,
  TicketIdId: 1,
  ActivityType: "Status",
  OccurredAt: "2026-07-15T00:00:00.000Z",
  PreviousValueJson: "{\"status\":\"New\"}",
  NewValueJson: "{\"status\":\"Assigned\"}",
});

const pageRows = <T>(
  startId: number,
  count: number,
  factory: (id: number) => T,
): T[] => Array.from({ length: count }, (_, index) => factory(startId + index));

describe("SharePointReportRepository", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    mockedFetchWithRetryAndTimeout.mockReset();
  });

  it("excludes tickets discovered by post-cutoff activities before loading their SLA history", async () => {
    const repository = new SharePointReportRepository({} as never);
    const request = sourceRequest();
    const getItems = jest.spyOn(repository, "getItems").mockImplementation(async (listTitle: string) => {
      if (listTitle === "TSS_Tickets") return { items: [ticketRow(1),
        { ...ticketRow(2), Created: request.toExclusiveUtc },
        { ...ticketRow(3), Created: request.buildStartedAtUtc }] };
      if (listTitle === "TSS_TicketActivities") return { items: [
        { ...activityRow(2), TicketIdId: 2, OccurredAt: request.toExclusiveUtc },
        { ...activityRow(3), TicketIdId: 3, OccurredAt: request.buildStartedAtUtc }] };
      return { items: [] };
    });
    const result = await repository.loadSourceData(request);
    expect(result.tickets.map((ticket) => ticket.id)).toEqual([1]);
    expect(result.statusActivities).toEqual([]);
    const slaReads = getItems.mock.calls.filter(([listTitle]) => listTitle === "TSS_TicketSLA");
    expect(slaReads.length).toBeGreaterThan(0);
    slaReads.forEach(([, options]) => {
      expect(options?.filter).not.toMatch(/TicketIdId eq [23]/);
    });
  });

  it("emits JSON source fetch diagnostics without raw payload data", async () => {
    const repository = new SharePointReportRepository({} as never);
    const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        if (listTitle === "TSS_Tickets") return { items: [ticketRow(1)] };
        if (listTitle === "TSS_TicketSLA") return { items: [ticketSlaRow(1)] };
        if (listTitle === "TSS_TicketSLAEvents") return { items: [slaEventRow(1)] };
        return { items: [activityRow(1)] };
      },
    );

    await repository.loadSourceData({ ...sourceRequest(), diagnosticTag: "rep.drilldown" });

    const payloads = info.mock.calls
      .filter(([tag]) => tag === "[TSS_REP_SOURCE_FETCH_TRACE]")
      .map(([, payload]) => JSON.parse(String(payload)));
    expect(payloads).toEqual(expect.arrayContaining([
      expect.objectContaining({
        listTitle: "TSS_Tickets",
        kind: "tickets",
        pageCount: 1,
        rawRowCount: 1,
        mappedRowCount: 1,
        top: 500,
        durationMs: expect.any(Number),
      }),
    ]));
    expect(JSON.stringify(payloads)).not.toContain("owner@example.com");
  });

  it("maps completed TKT journals and ignores non-transition status journals", async () => {
    const repository = new SharePointReportRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        if (listTitle === "TSS_Tickets") return { items: [ticketRow(5)] };
        if (listTitle !== "TSS_TicketActivities") return { items: [] };
        return {
          items: [
            {
              Id: 21,
              TicketIdId: 5,
              ActivityType: "Status",
              OccurredAt: "2026-07-15T00:00:00.000Z",
              PreviousValueJson: JSON.stringify({ status: "Assigned" }),
              NewValueJson: JSON.stringify({
                schemaVersion: 1,
                targetStatus: "InProgress",
                changes: { status: "InProgress" },
              }),
            },
            {
              Id: 25,
              TicketIdId: 5,
              ActivityType: "Status",
              OccurredAt: "2026-07-15T00:01:00.000Z",
              NewValueJson: JSON.stringify({
                operationKey: "ticket-sla:5:StatusInProgress:corr-1",
                outcome: "RetryRequired",
              }),
            },
            {
              Id: 26,
              TicketIdId: 5,
              ActivityType: "Status",
              OccurredAt: "2026-07-15T00:02:00.000Z",
              NewValueJson: JSON.stringify({
                schemaVersion: 1,
                operationType: "Onsite",
                actionCode: "ticket.milestone.record",
                expectedVersion: '"4"',
                changes: { onsiteAt: "2026-07-15T00:02:00.000Z", version: "NaN" },
                slaStep: { kind: "milestone", milestone: "Onsite" },
              }),
            },
            {
              Id: 27,
              TicketIdId: 5,
              ActivityType: "Status",
              OccurredAt: "2026-07-15T00:03:00.000Z",
              NewValueJson: JSON.stringify({
                schemaVersion: 1,
                operationType: "Workaround",
                actionCode: "ticket.milestone.record",
                expectedVersion: '"5"',
                changes: { workaroundAt: "2026-07-15T00:03:00.000Z", version: "NaN" },
                slaStep: { kind: "milestone", milestone: "Workaround" },
              }),
            },
          ],
        };
      },
    );

    const result = await repository.loadSourceData(sourceRequest());

    expect(result.statusActivities).toEqual([
      expect.objectContaining({ id: 21, ticketId: 5, newStatus: "In Progress" }),
    ]);
    expect(result.dataQuality.status).toBe("complete");
    const activityReads = getItems.mock.calls.filter(([listTitle]) =>
      listTitle === "TSS_TicketActivities");
    expect(activityReads).toEqual(expect.arrayContaining([
      expect.arrayContaining([
        "TSS_TicketActivities",
        expect.objectContaining({
          filter: expect.stringContaining("PersistenceState eq 'Completed'"),
        }),
      ]),
    ]));
    expect(activityReads.every(([, options]) => String(options?.filter)
      .indexOf("PersistenceState eq 'Completed'") >= 0)).toBe(true);
    expect(activityReads).toEqual(expect.arrayContaining([
      expect.arrayContaining([
        "TSS_TicketActivities",
        expect.objectContaining({
          select: expect.arrayContaining(["NewValueJson"]),
        }),
      ]),
    ]));
  });

  it("uses exact bounded first-page source queries and never writes source lists", async () => {
    const repository = new SharePointReportRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        if (listTitle === "TSS_Tickets") return { items: [ticketRow(1)] };
        if (listTitle === "TSS_TicketSLA") return { items: [ticketSlaRow(1)] };
        if (listTitle === "TSS_TicketSLAEvents") {
          return {
            items: [{
              Id: 3,
              TicketIdId: 1,
              TicketSLAIdId: 1,
              EventType: "START",
              OccurredAt: "2026-06-01T00:00:00.000Z",
            }],
          };
        }
        return {
          items: [{
            Id: 4,
            TicketIdId: 1,
            ActivityType: "Status",
            OccurredAt: "2026-07-15T00:00:00.000Z",
            PreviousValueJson: "{\"status\":\"New\"}",
            NewValueJson: "{\"status\":\"Assigned\"}",
          }],
        };
      },
    );
    const addItem = jest.spyOn(repository, "addItem");
    const updateItem = jest.spyOn(repository, "updateItem");

    await expect(repository.loadSourceData(sourceRequest())).resolves.toEqual({
      tickets: [expect.objectContaining({ id: 1 })],
      ticketSla: [expect.objectContaining({ id: 1, currentStatus: "On Track" })],
      slaEvents: [expect.objectContaining({ id: 3, eventType: "START" })],
      statusActivities: [expect.objectContaining({ id: 4, newStatus: "Assigned" })],
      dataQuality: {
        status: "complete",
        candidateTicketCount: 1,
        excludedTicketCount: 0,
        validTicketCount: 1,
        excludedRatioPercent: 0,
        severity: "none",
        reasonCounts: {},
      },
      quarantineEvidence: { ticketIds: [], reasonCounts: {}, listCounts: {} },
    });

    // The bounded candidate union discovers candidate ids first (Tickets
    // created-in-period, Tickets current-snapshot, Activities, SLAEvents),
    // then re-hydrates the exact rows to return by id — assert the shape of
    // those hydration queries, which is what the returned rows come from.
    const findCall = (listTitle: string, filterIncludes: string): IListQueryOptions => {
      const call = getItems.mock.calls.find(([lt, options]) =>
        lt === listTitle && String((options as IListQueryOptions | undefined)?.filter).includes(filterIncludes));
      if (!call) throw new Error(`No ${listTitle} call found with filter containing "${filterIncludes}"`);
      return call[1] as IListQueryOptions;
    };

    expect(findCall("TSS_Tickets", "Id eq 1")).toEqual({
      select: [
        "Id",
        "TicketCode",
        "Subject",
        "Status",
        "Priority",
        "RequesterEmail",
        "RequesterName",
        "CustomerId/Id",
        "CustomerId/CustomerCode",
        "CustomerId/Title",
        "ProjectId/Id",
        "ProjectId/ProjectCode",
        "ProjectId/Title",
        "SerialNumber",
        "ScopeResolutionState",
        "AssignedTeamId/Id",
        "TicketType",
        "Created",
        "FirstResponseAt",
        "ResolvedAt",
        "ClosedAt",
        "Resolution",
        "SeverityId/Id",
        "SeverityId/SeverityCode",
        "SeverityId/Level",
        "PrimaryAssignee/Id",
        "PrimaryAssignee/EMail",
        "Author/EMail",
      ],
      expand: [
        "CustomerId",
        "ProjectId",
        "AssignedTeamId",
        "SeverityId",
        "PrimaryAssignee",
        "Author",
      ],
      filter: "Id eq 1",
      orderBy: [{ field: "Created", ascending: true }, { field: "Id", ascending: true }],
      top: 500,
    });
    expect(findCall("TSS_TicketSLA", "TicketId/Id eq 1")).toEqual({
      select: ["Id", "TicketId/Id", "TicketId/TicketCode", "SlaStatus", "ResolutionDueAt"],
      expand: ["TicketId"],
      filter: "TicketId/Id eq 1",
      orderBy: [{ field: "Id", ascending: true }],
      top: 500,
    });
    expect(findCall("TSS_TicketSLAEvents", "TicketId/Id eq 1")).toEqual({
      select: [
        "Id",
        "TicketId/Id",
        "TicketId/TicketCode",
        "TicketSLAId/Id",
        "EventType",
        "OccurredAt",
      ],
      expand: ["TicketId", "TicketSLAId"],
      filter: "TicketId/Id eq 1 and OccurredAt lt '2026-07-31T18:00:00.000Z'",
      orderBy: [{ field: "OccurredAt", ascending: true }, { field: "Id", ascending: true }],
      top: 500,
    });
    expect(findCall("TSS_TicketActivities", "TicketId/Id eq 1")).toEqual({
      select: [
        "Id",
        "TicketId/Id",
        "TicketId/TicketCode",
        "ActivityType",
        "OccurredAt",
        "PreviousValueJson",
        "NewValueJson",
      ],
      expand: ["TicketId"],
      filter: "TicketId/Id eq 1 and OccurredAt ge '2026-06-30T17:00:00.000Z' and OccurredAt le '2026-07-31T18:00:00.000Z' and (ActivityType eq 'Status' or ActivityType eq 'Assign' or ActivityType eq 'Approval') and PersistenceState eq 'Completed'",
      orderBy: [{ field: "OccurredAt", ascending: true }, { field: "Id", ascending: true }],
      top: 500,
    });
    getItems.mock.calls.forEach((call) => {
      const options = call[1] as IListQueryOptions;
      expect(options.top).toBe(500);
      expect(options.filter).not.toContain(" ne ");
    });
    expect(addItem).not.toHaveBeenCalled();
    expect(updateItem).not.toHaveBeenCalled();
  });

  it("applies stable indexed filters and defers historical status filters until cutoff reconstruction", async () => {
    const repository = new SharePointReportRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        if (listTitle === "TSS_Tickets") {
          return { items: [ticketRow(1), ticketRow(2)] };
        }
        if (listTitle === "TSS_TicketSLA") {
          return {
            items: [
              { ...ticketSlaRow(2), SlaStatus: "Breached" },
              { ...ticketSlaRow(3), SlaStatus: "Breached" },
            ],
          };
        }
        if (listTitle === "TSS_TicketSLAEvents") {
          return {
            items: [
              slaEventRow(1),
              { ...slaEventRow(2), TicketIdId: 2, TicketSLAIdId: 2 },
              { ...slaEventRow(3), TicketIdId: 3, TicketSLAIdId: 3 },
            ],
          };
        }
        return {
          items: [
            activityRow(1),
            { ...activityRow(2), TicketIdId: 2 },
            { ...activityRow(3), TicketIdId: 3 },
          ],
        };
      },
    );

    const result = await repository.loadSourceData({
      ...sourceRequest(),
      filter: {
        customerIds: [11],
        projectIds: [21],
        teamIds: [31],
        assigneeIds: [41],
        ticketTypes: ["Incident"],
        severityIds: [51],
        statuses: ["Closed"],
        slaStatuses: ["Breached"],
      },
    });

    const periodCall = getItems.mock.calls.find(([listTitle, options]) =>
      listTitle === "TSS_Tickets" && String((options as IListQueryOptions | undefined)?.filter).includes("Created ge"));
    expect((periodCall?.[1] as IListQueryOptions).filter).toBe(
      "Created ge '2026-06-30T17:00:00.000Z' and Created lt '2026-07-31T17:00:00.000Z' " +
      "and CustomerId eq 11 and ProjectId eq 21 and AssignedTeamId eq 31 " +
      "and PrimaryAssigneeId eq 41 and TicketType eq 'Incident' " +
      "and SeverityId eq 51",
    );
    const slaCall = getItems.mock.calls.find(([listTitle]) => listTitle === "TSS_TicketSLA");
    expect((slaCall?.[1] as IListQueryOptions).filter).toBe(
      "(TicketId/Id eq 1 or TicketId/Id eq 2)",
    );
    expect(result.tickets.map((row) => row.id)).toEqual([1, 2]);
    expect(result.ticketSla.map((row) => row.ticketId)).toEqual([2]);
    expect(result.slaEvents.map((row) => row.ticketId)).toEqual([1, 2]);
    expect(result.statusActivities.map((row) => row.ticketId)).toEqual([1, 2]);
  });

  it("shrinks ticket-id chunks below the default cap when a wide data scope would overflow the filter length", async () => {
    const repository = new SharePointReportRepository({} as never);
    const candidateCount = 90;
    const wideCustomerIds = [
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
      23, 24, 25, 26, 27, 28, 30, 31, 32, 34, 35, 36,
    ];
    const idFilterCalls: string[] = [];
    const getItems = jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string, options: IListQueryOptions) => {
        if (listTitle === "TSS_Tickets") {
          const filter = String(options.filter ?? "");
          const leadingClause = filter.split(" and ")[0];
          if (leadingClause.includes("Id eq")) {
            idFilterCalls.push(filter);
            const ids = Array.from(leadingClause.matchAll(/\d+/g)).map((match) => Number(match[0]));
            return { items: ids.map((id) => ticketRow(id)) };
          }
          return { items: pageRows(1, candidateCount, ticketRow) };
        }
        return { items: [] };
      },
    );

    const result = await repository.loadSourceData({
      ...sourceRequest(),
      dataScope: {
        all: false,
        customerIds: wideCustomerIds,
        projectIds: [],
        teamIds: [],
        participantTicketIds: [],
      },
    });

    expect(idFilterCalls.length).toBeGreaterThan(1);
    idFilterCalls.forEach((filter) => {
      expect(filter.length).toBeLessThanOrEqual(800 + 200);
    });
    expect(new Set(result.tickets.map((row) => row.id)).size).toBe(candidateCount);
    expect(getItems).toHaveBeenCalled();
  });

  it("scopes no-SLA related rows to filtered Tickets so orphan facts cannot inflate metrics", async () => {
    const repository = new SharePointReportRepository({} as never);
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        if (listTitle === "TSS_Tickets") return { items: [ticketRow(1)] };
        if (listTitle === "TSS_TicketSLA") {
          return { items: [ticketSlaRow(1), ticketSlaRow(2)] };
        }
        if (listTitle === "TSS_TicketSLAEvents") {
          return {
            items: [
              slaEventRow(1),
              {
                ...slaEventRow(2),
                TicketIdId: 2,
                TicketSLAIdId: 2,
                EventType: "BREACH",
                OccurredAt: "2026-07-20T00:00:00.000Z",
              },
            ],
          };
        }
        return {
          items: [
            activityRow(1),
            {
              ...activityRow(2),
              TicketIdId: 2,
              NewValueJson: "{\"status\":\"Closed\"}",
            },
          ],
        };
      },
    );

    const result = await repository.loadSourceData({
      ...sourceRequest(),
      filter: { ...resolvedFilter(), customerIds: [11] },
    });
    const metrics = new ReportMetricPolicy().calculate({
      tickets: result.tickets,
      statusActivities: result.statusActivities,
      slaEvents: result.slaEvents,
      cutoffState: {
        ticketStatusByTicketId: new Map([[1, "Assigned" as const]]),
        slaStatusByTicketId: new Map([[1, "On Track" as const]]),
      },
      fromInclusive: "2026-06-30T17:00:00.000Z",
      toExclusive: "2026-07-31T17:00:00.000Z",
      buildStartedAt: "2026-07-31T18:00:00.000Z",
    });

    expect(result.tickets.map((row) => row.id)).toEqual([1]);
    expect(result.ticketSla.map((row) => row.ticketId)).toEqual([1]);
    expect(result.slaEvents.map((row) => row.ticketId)).toEqual([1]);
    expect(result.statusActivities.map((row) => row.ticketId)).toEqual([1]);
    expect(metrics.closed).toBe(0);
    expect(metrics.breached).toBe(0);
  });

  it("loads later related pages before removing no-SLA orphan rows", async () => {
    const repository = new SharePointReportRepository({} as never);
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        if (listTitle === "TSS_Tickets") return { items: [ticketRow(1)] };
        if (listTitle === "TSS_TicketSLA") {
          return { items: [ticketSlaRow(1)], nextLink: "ticket-sla-orphan" };
        }
        if (listTitle === "TSS_TicketSLAEvents") {
          return { items: [slaEventRow(1)], nextLink: "sla-event-orphan" };
        }
        return { items: [activityRow(1)], nextLink: "activity-orphan" };
      },
    );
    const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl")
      .mockImplementation(async (url: string) => {
        if (url === "ticket-sla-orphan") return { items: [ticketSlaRow(2)] };
        if (url === "sla-event-orphan") {
          return { items: [{ ...slaEventRow(2), TicketIdId: 2 }] };
        }
        return { items: [{ ...activityRow(2), TicketIdId: 2 }] };
      });

    const result = await repository.loadSourceData({
      ...sourceRequest(),
      filter: { ...resolvedFilter(), projectIds: [21] },
    });

    // The Activities/SLAEvents *discovery* queries (run in the initial
    // Promise.all alongside the Tickets period/snapshot queries) also
    // follow their own nextLink before the candidate-hydration phase ever
    // starts, so their orphan pages surface first.
    expect(getItemsByUrl.mock.calls.map(([url]) => url)).toEqual([
      "activity-orphan",
      "sla-event-orphan",
      "ticket-sla-orphan",
      "sla-event-orphan",
      "activity-orphan",
    ]);
    expect(result.ticketSla.map((row) => row.ticketId)).toEqual([1]);
    expect(result.slaEvents.map((row) => row.ticketId)).toEqual([1]);
    expect(result.statusActivities.map((row) => row.ticketId)).toEqual([1]);
  });

  it("follows nextLink and returns rows only after all pages succeed", async () => {
    const repository = new SharePointReportRepository({} as never);
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => listTitle === "TSS_Tickets"
        ? { items: [ticketRow(1)], nextLink: "https://next/tickets" }
        : { items: [] },
    );
    const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl")
      .mockResolvedValue({ items: [ticketRow(2)] });

    const result = await repository.loadSourceData(sourceRequest());

    expect(getItemsByUrl).toHaveBeenCalledWith("https://next/tickets", undefined);
    expect(result.tickets.map((ticket: IReportTicketFact) => ticket.id)).toEqual([1, 2]);
  });

  it("rejects a repeated opaque nextLink before requesting it twice", async () => {
    const repository = new SharePointReportRepository({} as never);
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => listTitle === "TSS_Tickets"
        ? { items: [ticketRow(1)], nextLink: "https://next/tickets?$skiptoken=opaque" }
        : { items: [] },
    );
    const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl")
      .mockResolvedValueOnce({
        items: [ticketRow(2)],
        nextLink: "https://next/tickets?$skiptoken=opaque",
      })
      .mockRejectedValue(new Error("UNEXPECTED_REPEATED_REQUEST"));

    await expect(repository.loadSourceData(sourceRequest()))
      .rejects.toThrow("REPORT_SOURCE_CONTINUATION_REPEATED");
    // The Tickets created-in-period and current-snapshot queries run
    // concurrently and each detect the repeated nextLink independently.
    expect(getItemsByUrl).toHaveBeenCalledTimes(2);
    expect(getItemsByUrl).toHaveBeenCalledWith(
      "https://next/tickets?$skiptoken=opaque",
      undefined,
    );
  });

  it("consumes the caller budget across ticket and related page traversal", async () => {
    const repository = new SharePointReportRepository({} as never);
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        if (listTitle === "TSS_Tickets") return { items: [ticketRow(1)] };
        if (listTitle === "TSS_TicketSLA") return { items: [ticketSlaRow(1)] };
        if (listTitle === "TSS_TicketSLAEvents") return { items: [slaEventRow(1)] };
        return { items: [activityRow(1)] };
      },
    );
    const budget = {
      consumeTickets: jest.fn(),
      consumeRelated: jest.fn(),
      assertActive: jest.fn(),
    };

    await repository.loadSourceData({
      ...sourceRequest(),
      budget,
    });

    // Three Tickets page reads (created-in-period, current-snapshot, and
    // the candidate-hydration re-read) and five related-row page reads
    // (Activities/SLAEvents discovery, then TicketSLA/SLAEvents/Activities
    // hydration by id).
    expect(budget.consumeTickets.mock.calls).toEqual([[1], [1], [1]]);
    expect(budget.consumeRelated.mock.calls).toEqual([[1], [1], [1], [1], [1]]);
    expect(budget.assertActive).toHaveBeenCalledTimes(32);
  });

  it("checks the caller budget before and after every page boundary in order", async () => {
    const repository = new SharePointReportRepository({} as never);
    const events: string[] = [];
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        events.push(`get:${listTitle}`);
        if (listTitle === "TSS_Tickets") {
          return { items: [ticketRow(1)], nextLink: "ticket-page-2" };
        }
        if (listTitle === "TSS_TicketSLA") return { items: [ticketSlaRow(1)] };
        if (listTitle === "TSS_TicketSLAEvents") return { items: [slaEventRow(1)] };
        return { items: [activityRow(1)] };
      },
    );
    jest.spyOn(repository, "getItemsByUrl").mockImplementation(async (url) => {
      events.push(`next:${url}`);
      return { items: [ticketRow(2)] };
    });
    const budget = {
      consumeTickets: (count: number) => events.push(`tickets:${count}`),
      consumeRelated: (count: number) => events.push(`related:${count}`),
      assertActive: () => events.push("active"),
    };

    await repository.loadSourceData({ ...sourceRequest(), budget });

    // The bounded candidate union runs four discovery queries in parallel
    // (Tickets created-in-period, Tickets current-snapshot, Activities,
    // SLAEvents) before sequentially hydrating tickets by id, then SLA,
    // then SLAEvents/Activities by id — assertActive() must bracket every
    // page fetch and every budget consumption across that whole pipeline.
    expect(events).toEqual([
      "active", "get:TSS_Tickets", "active", "get:TSS_Tickets", "active", "get:TSS_TicketActivities", "active", "get:TSS_TicketSLAEvents",
      "active", "tickets:1", "active", "active", "next:ticket-page-2", "active", "tickets:1", "active", "active", "next:ticket-page-2",
      "active", "related:1", "active", "active", "active", "related:1", "active", "active",
      "active", "tickets:1", "active", "active", "active", "tickets:1", "active", "active",
      "active", "get:TSS_Tickets", "active", "tickets:1", "active", "active", "next:ticket-page-2", "active", "tickets:1", "active", "active",
      "active", "get:TSS_TicketSLA", "active", "related:1", "active", "active",
      "active", "get:TSS_TicketSLAEvents", "active", "get:TSS_TicketActivities", "active", "related:1", "active", "active", "active", "related:1", "active", "active",
    ]);
  });

  it("stops nextLink traversal when Ticket page 11 crosses row 5,000", async () => {
    const repository = new SharePointReportRepository({} as never);
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => listTitle === "TSS_Tickets"
        ? {
          items: pageRows(1, 500, ticketRow),
          nextLink: "ticket-page-2",
        }
        : { items: [] },
    );
    const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl")
      .mockImplementation(async (url: string) => {
        const page = Number(url.replace("ticket-page-", ""));
        if (page >= 2 && page <= 10) {
          return {
            items: pageRows((page - 1) * 500 + 1, 500, ticketRow),
            nextLink: `ticket-page-${page + 1}`,
          };
        }
        if (page === 11) {
          return {
            items: [ticketRow(5001)],
            nextLink: "ticket-page-12",
          };
        }
        throw new Error(`Unexpected Ticket page ${page}`);
      });

    await expect(repository.loadSourceData(sourceRequest()))
      .rejects.toThrow("REPORT_TICKET_BUDGET_EXCEEDED");
    expect(getItemsByUrl).toHaveBeenCalledTimes(10);
    expect(getItemsByUrl).not.toHaveBeenCalledWith(
      "ticket-page-12",
      undefined,
    );
  });

  it("shares the 25,000 related-row budget across all related page chains and stops", async () => {
    const repository = new SharePointReportRepository({} as never);
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        if (listTitle === "TSS_Tickets") return { items: [ticketRow(1)] };
        if (listTitle === "TSS_TicketSLA") {
          return {
            items: pageRows(1, 500, ticketSlaRow),
            nextLink: "ticket-sla-page-2",
          };
        }
        if (listTitle === "TSS_TicketSLAEvents") {
          return {
            items: pageRows(1, 500, slaEventRow),
            nextLink: "sla-event-page-2",
          };
        }
        return {
          items: pageRows(1, 500, activityRow),
          nextLink: "activity-page-2",
        };
      },
    );
    const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl")
      .mockImplementation(async (url: string) => {
        const page = Number(url.substring(url.lastIndexOf("-") + 1));
        if (url.indexOf("ticket-sla-page-") === 0) {
          return {
            items: pageRows((page - 1) * 500 + 1, 500, ticketSlaRow),
            nextLink: page < 20
              ? `ticket-sla-page-${page + 1}`
              : undefined,
          };
        }
        if (url.indexOf("sla-event-page-") === 0) {
          return {
            items: pageRows((page - 1) * 500 + 1, 500, slaEventRow),
            nextLink: page < 20
              ? `sla-event-page-${page + 1}`
              : undefined,
          };
        }
        if (url.indexOf("activity-page-") === 0) {
          return {
            items: pageRows((page - 1) * 500 + 1, 500, activityRow),
            nextLink: `activity-page-${page + 1}`,
          };
        }
        throw new Error(`Unexpected related page ${url}`);
      });

    await expect(repository.loadSourceData(sourceRequest()))
      .rejects.toThrow("REPORT_RELATED_BUDGET_EXCEEDED");
    // The 25,000-row related budget is shared across the SLA/SLAEvents/
    // Activities chains, all paginating concurrently, so no single chain
    // is allowed to run away unbounded once the shared total is exceeded.
    expect(getItemsByUrl.mock.calls.length).toBeLessThan(60);
  });

  it("quarantines duplicate TicketSLA rows and reports a significant partial result instead of throwing", async () => {
    const repository = new SharePointReportRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        if (listTitle === "TSS_Tickets") return { items: [ticketRow(1)] };
        if (listTitle === "TSS_TicketSLA") {
          return {
            items: [
              ticketSlaRow(1),
              { ...ticketSlaRow(2), TicketIdId: 1 },
            ],
          };
        }
        return { items: [] };
      },
    );

    // Graceful degradation (ReportSourceQualityPolicy.assertWithinThreshold
    // is a deliberate no-op): the duplicate-related ticket is quarantined
    // out of the result instead of the whole read rejecting.
    const result = await repository.loadSourceData(sourceRequest());

    expect(result.tickets).toEqual([]);
    expect(result.dataQuality).toEqual({
      status: "partial",
      candidateTicketCount: 1,
      excludedTicketCount: 1,
      validTicketCount: 0,
      excludedRatioPercent: 100,
      severity: "significant",
      reasonCounts: { DUPLICATE_RELATION: 1 },
    });
    expect(result.quarantineEvidence).toEqual({
      ticketIds: [1],
      reasonCounts: { DUPLICATE_RELATION: 1 },
      listCounts: { TSS_TicketSLA: 1 },
    });
    expect(getItems.mock.calls.some(([listTitle]) => listTitle === "TSS_TicketSLA"))
      .toBe(true);
  });

  it("returns partial data after excluding one invalid Ticket from 100 candidates", async () => {
    const repository = new SharePointReportRepository({} as never);
    const tickets = [
      ...pageRows(1, 99, ticketRow),
      { ...ticketRow(953), TicketCode: null },
    ];
    jest.spyOn(repository, "getItems").mockImplementation(async (listTitle: string, options?: IListQueryOptions) => {
      if (listTitle === "TSS_Tickets") {
        const matches = Array.from((options?.filter ?? "").matchAll(/\bId eq (\d+)/g));
        const requestedIds = new Set(matches.map((match) => Number(match[1])));
        return { items: requestedIds.size === 0 ? tickets : tickets.filter((row) => requestedIds.has(row.Id)) };
      }
      return { items: [] };
    });

    const result = await repository.loadSourceData(sourceRequest());

    expect(result.tickets).toHaveLength(99);
    expect(result.tickets.some((ticket) => ticket.id === 953)).toBe(false);
    expect(result.dataQuality).toEqual({
      status: "partial",
      candidateTicketCount: 100,
      excludedTicketCount: 1,
      validTicketCount: 99,
      excludedRatioPercent: 1,
      severity: "moderate",
      reasonCounts: { REQUIRED_FIELD_MISSING: 1 },
    });
    expect(result.quarantineEvidence.ticketIds).toEqual([953]);
  });

  it("removes the Ticket and every mapped relation when a related row is invalid", async () => {
    const repository = new SharePointReportRepository({} as never);
    const tickets = pageRows(1, 100, ticketRow);
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string, options?: IListQueryOptions) => {
        if (listTitle === "TSS_Tickets") return { items: tickets };
        if (listTitle === "TSS_TicketSLA") return { items: [{ ...ticketSlaRow(501), TicketIdId: 100 }] };
        if (listTitle === "TSS_TicketSLAEvents") {
          const isFullRead = options?.select?.indexOf("EventType") !== -1;
          return { items: isFullRead ? [{ ...slaEventRow(601), TicketIdId: 100, TicketSLAIdId: 501 }] : [] };
        }
        const isFullRead = options?.select?.indexOf("NewValueJson") !== -1;
        return {
          items: isFullRead
            ? [{ ...activityRow(701), TicketIdId: 100, OccurredAt: "not-a-date" }]
            : [],
        };
      },
    );

    const result = await repository.loadSourceData(sourceRequest());

    expect(result.tickets.some((ticket) => ticket.id === 100)).toBe(false);
    expect(result.ticketSla).toEqual([]);
    expect(result.slaEvents).toEqual([]);
    expect(result.statusActivities).toEqual([]);
    expect(result.dataQuality).toMatchObject({ status: "partial", excludedTicketCount: 1 });
  });

  it("fails closed when an invalid related row has no attributable Ticket", async () => {
    const repository = new SharePointReportRepository({} as never);
    const tickets = pageRows(1, 100, ticketRow);
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string, options?: IListQueryOptions) => {
        if (listTitle === "TSS_Tickets") return { items: tickets };
        if (listTitle === "TSS_TicketActivities" && options?.select?.indexOf("NewValueJson") !== -1) {
          return { items: [{ ...activityRow(701), TicketIdId: undefined, OccurredAt: "not-a-date" }] };
        }
        return { items: [] };
      },
    );

    await expect(repository.loadSourceData(sourceRequest()))
      .rejects.toThrow("REPORT_SOURCE_RELATION_UNATTRIBUTED");
  });

  it("ignores duplicate TicketSLA rows outside the effective Ticket population", async () => {
    const repository = new SharePointReportRepository({} as never);
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        if (listTitle === "TSS_Tickets") return { items: [ticketRow(1)] };
        if (listTitle === "TSS_TicketSLA") {
          return {
            items: [
              ticketSlaRow(1),
              ticketSlaRow(2),
            ],
            nextLink: "out-of-scope-duplicate-page",
          };
        }
        return { items: [] };
      },
    );
    const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl")
      .mockResolvedValue({
        items: [{ ...ticketSlaRow(3), TicketIdId: 2 }],
      });

    const result = await repository.loadSourceData({
      ...sourceRequest(),
      filter: { ...resolvedFilter(), teamIds: [31] },
    });

    expect(getItemsByUrl).toHaveBeenCalledWith(
      "out-of-scope-duplicate-page",
      undefined,
    );
    expect(result).toEqual(expect.objectContaining({
      tickets: [expect.objectContaining({ id: 1 })],
      ticketSla: [expect.objectContaining({ ticketId: 1 })],
    }));
  });

  it("propagates a later page error instead of returning first-page data", async () => {
    const repository = new SharePointReportRepository({} as never);
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => listTitle === "TSS_Tickets"
        ? { items: [ticketRow(1)], nextLink: "https://next/fails" }
        : { items: [] },
    );
    jest.spyOn(repository, "getItemsByUrl")
      .mockRejectedValue(new Error("SharePoint page failed"));

    await expect(repository.loadSourceData(sourceRequest()))
      .rejects.toThrow("SharePoint page failed");
  });

  it("rejects an already-aborted request before the first SharePoint read", async () => {
    const repository = new SharePointReportRepository({} as never);
    const controller = new NodeAbortController();
    controller.abort();
    const getItems = jest.spyOn(repository, "getItems");

    await expect(repository.loadSourceData({
      ...sourceRequest(),
      budget: new ReportWorkBudget(() => Date.now(), controller.signal),
      signal: controller.signal,
    })).rejects.toMatchObject({ name: "AbortError" });
    expect(getItems).not.toHaveBeenCalled();
  });

  it("stops before the nextLink read when the signal aborts after page one", async () => {
    const repository = new SharePointReportRepository({} as never);
    const controller = new NodeAbortController();
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        if (listTitle === "TSS_Tickets") {
          controller.abort();
          return {
            items: [ticketRow(1)],
            nextLink: "ticket-page-2",
          };
        }
        return { items: [] };
      },
    );
    const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl");

    await expect(repository.loadSourceData({
      ...sourceRequest(),
      budget: new ReportWorkBudget(() => Date.now(), controller.signal),
      signal: controller.signal,
    })).rejects.toMatchObject({ name: "AbortError" });
    expect(getItemsByUrl).not.toHaveBeenCalled();
  });

  it("allows work exactly at 60,000 ms between pages", async () => {
    const repository = new SharePointReportRepository({} as never);
    jest.spyOn(Date, "now")
      .mockReturnValueOnce(1000)
      .mockReturnValue(61000);
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => listTitle === "TSS_Tickets"
        ? { items: [ticketRow(1)], nextLink: "ticket-page-2" }
        : { items: [] },
    );
    jest.spyOn(repository, "getItemsByUrl")
      .mockResolvedValue({ items: [ticketRow(2)] });

    await expect(repository.loadSourceData(sourceRequest()))
      .resolves.toEqual(expect.objectContaining({
        tickets: [
          expect.objectContaining({ id: 1 }),
          expect.objectContaining({ id: 2 }),
        ],
      }));
  });

  it("rejects over 60,000 ms before following the nextLink", async () => {
    const repository = new SharePointReportRepository({} as never);
    jest.spyOn(Date, "now")
      .mockReturnValueOnce(1000)
      .mockReturnValueOnce(1000)
      .mockReturnValue(61001);
    jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => listTitle === "TSS_Tickets"
        ? { items: [ticketRow(1)], nextLink: "ticket-page-2" }
        : { items: [] },
    );
    const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl");

    await expect(repository.loadSourceData(sourceRequest()))
      .rejects.toThrow("REPORT_TIMEOUT");
    expect(getItemsByUrl).not.toHaveBeenCalled();
  });

  it("queries and maps summary by the indexed escaped CacheKey", async () => {
    const repository = new SharePointReportRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems")
      .mockResolvedValue({
        items: [{
          Id: 8,
          "@odata.etag": "\"1\"",
          PeriodKey: "2026-07",
          CacheKey: "REP:v1:o'hare",
          BuildStatus: "Calculating",
          BuildLeaseUntil: "2026-07-31T18:02:00.000Z",
          BuildOwnerEmail: "owner@example.com",
          MetricJson: JSON.stringify({
            schemaVersion: 1,
            query,
            result: null,
          }),
        }],
      });
    const addItem = jest.spyOn(repository, "addItem");
    const result = await repository.findSummary("REP:v1:o'hare");

    expect(getItems).toHaveBeenCalledWith("TSS_ReportSummary", {
      select: [
        "Id",
        "PeriodKey",
        "MetricJson",
        "CacheKey",
        "BuildStatus",
        "BuildLeaseUntil",
        "BuildOwnerEmail",
        "Modified",
        "Editor/Title",
      ],
      expand: ["Editor"],
      filter: "CacheKey eq 'REP:v1:o''hare'",
      top: 1,
    }, undefined);
    expect(addItem).not.toHaveBeenCalled();
    expect(result).toEqual(expect.objectContaining({
      id: 8,
      cacheKey: "REP:v1:o'hare",
      buildStatus: "Calculating",
    }));
  });

  it("creates a Calculating seed with a null result and a normalized two-minute lease", async () => {
    const spHttpClient = {};
    const repository = new SharePointReportRepository({
      spHttpClient,
    } as never);
    const createdRow = summaryRow("Calculating", {
      "@odata.etag": "\"1\"",
      BuildOwnerEmail: "owner@example.com",
    });
    jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce({ items: [createdRow] });
    const response = httpResponse(201);
    mockedFetchWithRetryAndTimeout.mockResolvedValue(response as never);
    jest.spyOn(Date, "now").mockReturnValue(
      Date.parse("2026-07-31T18:00:00.000Z"),
    );

    const result = await repository.acquireLease(acquireRequest);

    expect(result).toEqual({
      acquired: true,
      record: expect.objectContaining({
        id: 8,
        etag: "\"1\"",
        buildStatus: "Calculating",
        buildOwnerEmail: "owner@example.com",
        buildLeaseUntil: "2026-07-31T18:02:00.000Z",
        envelope: expect.objectContaining({ result: null }),
      }),
    });
    expect(mockedFetchWithRetryAndTimeout).toHaveBeenCalledWith(
      spHttpClient,
      "https://mock.sharepoint.com/_api/web/lists/getByTitle('TSS_ReportSummary')/items",
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
        },
        body: JSON.stringify({
          __metadata: {
            type: "SP.Data.TSS_x005f_ReportSummaryListItem",
          },
          CacheKey: "REP:v1:lease",
          PeriodKey: "2026-07",
          MetricJson: JSON.stringify({
            schemaVersion: 1,
            query,
            result: null,
          }),
          BuildStatus: "Calculating",
          BuildLeaseUntil: "2026-07-31T18:02:00.000Z",
          BuildOwnerEmail: "owner@example.com",
        }),
      },
      undefined,
      undefined,
    );
    expect(response.text).not.toHaveBeenCalled();
    expect(response.json).not.toHaveBeenCalled();
  });

  it.each([
    ["active Calculating", "Calculating", "2026-07-31T18:02:00.000Z", false],
    ["expired Calculating", "Calculating", "2026-07-31T17:59:59.999Z", true],
    ["Ready", "Ready", undefined, true],
    ["Failed", "Failed", undefined, true],
  ] as const)(
    "re-evaluates an HTTP 409 %s winner using its ETag",
    async (_label, buildStatus, buildLeaseUntil, shouldAcquire) => {
      const repository = new SharePointReportRepository({
        spHttpClient: {},
      } as never);
      const winner = summaryRow(buildStatus, {
        "@odata.etag": "\"winner-7\"",
        BuildLeaseUntil: buildLeaseUntil,
        BuildOwnerEmail: buildStatus === "Calculating"
          ? "winner@example.com"
          : undefined,
      });
      const acquired = summaryRow("Calculating", {
        "@odata.etag": "\"winner-8\"",
        BuildOwnerEmail: "owner@example.com",
      });
      const getItems = jest.spyOn(repository, "getItems")
        .mockResolvedValueOnce({ items: [] })
        .mockResolvedValueOnce({ items: [winner] });
      if (shouldAcquire) {
        getItems.mockResolvedValueOnce({ items: [acquired] });
      }
      const conflictResponse = httpResponse(409);
      mockedFetchWithRetryAndTimeout.mockResolvedValueOnce(
        conflictResponse as never,
      );
      if (shouldAcquire) {
        mockedFetchWithRetryAndTimeout.mockResolvedValueOnce(
          httpResponse(204) as never,
        );
      }
      jest.spyOn(Date, "now").mockReturnValue(
        Date.parse("2026-07-31T18:00:00.000Z"),
      );

      const result = await repository.acquireLease(acquireRequest);

      if (!shouldAcquire) {
        expect(result).toEqual({
          acquired: false,
          reason: "BUILD_IN_PROGRESS",
          record: expect.objectContaining({
            etag: "\"winner-7\"",
            buildOwnerEmail: "winner@example.com",
          }),
        });
        expect(mockedFetchWithRetryAndTimeout).toHaveBeenCalledTimes(1);
      } else {
        expect(result).toEqual({
          acquired: true,
          record: expect.objectContaining({ etag: "\"winner-8\"" }),
        });
        expect(mockedFetchWithRetryAndTimeout).toHaveBeenCalledTimes(2);
        expect(mockedFetchWithRetryAndTimeout.mock.calls[1][3])
          .toEqual(expect.objectContaining({
            headers: expect.objectContaining({
              "IF-MATCH": "\"winner-7\"",
            }),
          }));
      }
      expect(conflictResponse.text).not.toHaveBeenCalled();
      expect(conflictResponse.json).not.toHaveBeenCalled();
    },
  );

  it("returns BUILD_IN_PROGRESS while an existing two-minute lease is active", async () => {
    const repository = new SharePointReportRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [summaryRow("Calculating")],
    });
    jest.spyOn(Date, "now").mockReturnValue(
      Date.parse("2026-07-31T18:00:00.000Z"),
    );

    const result = await repository.acquireLease(acquireRequest);

    expect(result).toEqual({
      acquired: false,
      reason: "BUILD_IN_PROGRESS",
      record: expect.objectContaining({
        etag: "\"1\"",
        buildLeaseUntil: "2026-07-31T18:02:00.000Z",
      }),
    });
    expect(mockedFetchWithRetryAndTimeout).not.toHaveBeenCalled();
  });

  it.each([
    ["expired Calculating", "Calculating", "2026-07-31T17:59:59.999Z"],
    ["Ready", "Ready", undefined],
    ["Failed", "Failed", undefined],
  ] as const)(
    "acquires an %s record with IF-MATCH and reloads the fresh ETag",
    async (_label, buildStatus, buildLeaseUntil) => {
      const spHttpClient = {};
      const repository = new SharePointReportRepository({
        spHttpClient,
      } as never);
      const existing = summaryRow(buildStatus, { BuildLeaseUntil: buildLeaseUntil });
      const acquired = summaryRow("Calculating", {
        "@odata.etag": "\"2\"",
        BuildOwnerEmail: "owner@example.com",
      });
      jest.spyOn(repository, "getItems")
        .mockResolvedValueOnce({ items: [existing] })
        .mockResolvedValueOnce({ items: [acquired] });
      mockedFetchWithRetryAndTimeout.mockResolvedValue(
        httpResponse(204) as never,
      );
      jest.spyOn(Date, "now").mockReturnValue(
        Date.parse("2026-07-31T18:00:00.000Z"),
      );

      const result = await repository.acquireLease(acquireRequest);

      expect(result).toEqual({
        acquired: true,
        record: expect.objectContaining({
          etag: "\"2\"",
          buildStatus: "Calculating",
        }),
      });
      expect(mockedFetchWithRetryAndTimeout).toHaveBeenCalledWith(
        spHttpClient,
        "https://mock.sharepoint.com/_api/web/lists/getByTitle('TSS_ReportSummary')/items(8)",
        "POST",
        {
          headers: {
            Accept: "application/json;odata=verbose",
            "Content-Type": "application/json;odata=verbose",
            "OData-Version": "3.0",
            "IF-MATCH": "\"1\"",
            "X-HTTP-Method": "MERGE",
          },
          body: JSON.stringify({
            __metadata: {
              type: "SP.Data.TSS_x005f_ReportSummaryListItem",
            },
            BuildStatus: "Calculating",
            BuildLeaseUntil: "2026-07-31T18:02:00.000Z",
            BuildOwnerEmail: "owner@example.com",
          }),
        },
        undefined,
        undefined,
      );
      const writeBody = JSON.parse(
        (mockedFetchWithRetryAndTimeout.mock.calls[0][3] as {
          body: string;
        }).body,
      ) as Record<string, unknown>;
      expect(writeBody).not.toHaveProperty("MetricJson");
      expect(mockedFetchWithRetryAndTimeout.mock.calls[0][1])
        .not.toMatch(/TSS_(Tickets|TicketSLA|TicketSLAEvents|TicketActivities)/);
    },
  );

  it("returns ETAG_CONFLICT on HTTP 412 without reading the tenant response body", async () => {
    const repository = new SharePointReportRepository({
      spHttpClient: {},
    } as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [summaryRow("Ready")],
    });
    const response = httpResponse(412);
    mockedFetchWithRetryAndTimeout.mockResolvedValue(response as never);
    jest.spyOn(Date, "now").mockReturnValue(
      Date.parse("2026-07-31T18:00:00.000Z"),
    );

    await expect(repository.acquireLease(acquireRequest)).resolves.toEqual({
      acquired: false,
      reason: "ETAG_CONFLICT",
    });
    expect(response.text).not.toHaveBeenCalled();
    expect(response.json).not.toHaveBeenCalled();
  });

  it("rejects an acquired record whose reload did not return a fresh ETag", async () => {
    const repository = new SharePointReportRepository({
      spHttpClient: {},
    } as never);
    jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce({ items: [summaryRow("Ready")] })
      .mockResolvedValueOnce({
        items: [summaryRow("Calculating", {
          "@odata.etag": "\"1\"",
          BuildOwnerEmail: "owner@example.com",
        })],
      });
    mockedFetchWithRetryAndTimeout.mockResolvedValue(
      httpResponse(204) as never,
    );
    jest.spyOn(Date, "now").mockReturnValue(
      Date.parse("2026-07-31T18:00:00.000Z"),
    );

    await expect(repository.acquireLease(acquireRequest))
      .rejects.toThrow("REPORT_SUMMARY_ETAG_NOT_REFRESHED");
  });

  it("reports only the HTTP status when a summary write fails and never reads the tenant body", async () => {
    const repository = new SharePointReportRepository({
      spHttpClient: {},
    } as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [summaryRow("Ready")],
    });
    const response = httpResponse(500);
    mockedFetchWithRetryAndTimeout.mockResolvedValue(response as never);
    jest.spyOn(Date, "now").mockReturnValue(
      Date.parse("2026-07-31T18:00:00.000Z"),
    );

    await expect(repository.acquireLease(acquireRequest))
      .rejects.toThrow("REPORT_SUMMARY_WRITE_FAILED:500");
    expect(response.text).not.toHaveBeenCalled();
    expect(response.json).not.toHaveBeenCalled();
  });

  it("commits a validated Ready envelope, clears the lease, and reloads the stored record", async () => {
    const spHttpClient = {};
    const repository = new SharePointReportRepository({
      spHttpClient,
    } as never);
    const stored = summaryRow("Ready", {
      "@odata.etag": "\"2\"",
      MetricJson: JSON.stringify(summaryEnvelope),
    });
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [stored],
    });
    const response = httpResponse(204);
    mockedFetchWithRetryAndTimeout.mockResolvedValue(response as never);
    const controller = new NodeAbortController();

    const result = await repository.commitReady({
      recordId: 8,
      cacheKey: "REP:v1:lease",
      periodKey: "2026-07",
      etag: "\"1\"",
      envelope: summaryEnvelope,
      signal: controller.signal,
    });

    expect(result).toEqual(expect.objectContaining({
      id: 8,
      etag: "\"2\"",
      periodKey: "2026-07",
      buildStatus: "Ready",
      buildLeaseUntil: undefined,
      buildOwnerEmail: undefined,
      envelope: summaryEnvelope,
    }));
    expect(mockedFetchWithRetryAndTimeout).toHaveBeenCalledWith(
      spHttpClient,
      "https://mock.sharepoint.com/_api/web/lists/getByTitle('TSS_ReportSummary')/items(8)",
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
          "IF-MATCH": "\"1\"",
          "X-HTTP-Method": "MERGE",
        },
        body: JSON.stringify({
          __metadata: {
            type: "SP.Data.TSS_x005f_ReportSummaryListItem",
          },
          MetricJson: JSON.stringify(summaryEnvelope),
          PeriodKey: "2026-07",
          BuildStatus: "Ready",
          BuildLeaseUntil: null,
          BuildOwnerEmail: null,
        }),
      },
      undefined,
      controller.signal,
    );
    expect(mockedFetchWithRetryAndTimeout.mock.calls[0][1])
      .not.toMatch(/TSS_(Tickets|TicketSLA|TicketSLAEvents|TicketActivities)/);
    expect(response.text).not.toHaveBeenCalled();
    expect(response.json).not.toHaveBeenCalled();
  });

  it("cancels during deferred entity-type lookup before issuing the Ready POST", async () => {
    const repository = new SharePointReportRepository({
      spHttpClient: {},
    } as never);
    const controller = new NodeAbortController();
    let resolveEntityType!: (value: string) => void;
    jest.spyOn(repository, "ensureListItemEntityType").mockReturnValue(
      new Promise<string>((resolve) => {
        resolveEntityType = resolve;
      }),
    );
    mockedFetchWithRetryAndTimeout.mockResolvedValue(
      httpResponse(204) as never,
    );

    const committing = repository.commitReady({
      recordId: 8,
      cacheKey: "REP:v1:lease",
      periodKey: "2026-07",
      etag: '"1"',
      envelope: summaryEnvelope,
      signal: controller.signal,
    });
    await Promise.resolve();
    controller.abort();
    resolveEntityType("SP.Data.TSS_x005f_ReportSummaryListItem");

    await expect(committing).rejects.toMatchObject({ name: "AbortError" });
    expect(mockedFetchWithRetryAndTimeout).not.toHaveBeenCalled();
  });

  it("validates the complete Ready envelope before issuing a write", async () => {
    const repository = new SharePointReportRepository({
      spHttpClient: {},
    } as never);

    await expect(repository.commitReady({
      recordId: 8,
      cacheKey: "REP:v1:lease",
      periodKey: "2026-07",
      etag: "\"1\"",
      envelope: {
        schemaVersion: 1,
        query,
        result: null,
      },
    })).rejects.toThrow("CACHE_INVALID");
    expect(mockedFetchWithRetryAndTimeout).not.toHaveBeenCalled();
  });

  it("throws ETAG_CONFLICT when the Ready MERGE loses its lease ETag", async () => {
    const repository = new SharePointReportRepository({
      spHttpClient: {},
    } as never);
    const response = httpResponse(412);
    mockedFetchWithRetryAndTimeout.mockResolvedValue(response as never);
    const getItems = jest.spyOn(repository, "getItems");

    await expect(repository.commitReady({
      recordId: 8,
      cacheKey: "REP:v1:lease",
      periodKey: "2026-07",
      etag: "\"1\"",
      envelope: summaryEnvelope,
    })).rejects.toThrow("ETAG_CONFLICT");
    expect(getItems).not.toHaveBeenCalled();
    expect(response.text).not.toHaveBeenCalled();
    expect(response.json).not.toHaveBeenCalled();
  });

  it("rejects a committed record whose reload did not return a fresh ETag", async () => {
    const repository = new SharePointReportRepository({
      spHttpClient: {},
    } as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [summaryRow("Ready", {
        "@odata.etag": "\"1\"",
        MetricJson: JSON.stringify(summaryEnvelope),
      })],
    });
    mockedFetchWithRetryAndTimeout.mockResolvedValue(
      httpResponse(204) as never,
    );

    await expect(repository.commitReady({
      recordId: 8,
      cacheKey: "REP:v1:lease",
      periodKey: "2026-07",
      etag: "\"1\"",
      envelope: summaryEnvelope,
    })).rejects.toThrow("REPORT_SUMMARY_RELOAD_INVALID");
  });

  it.each([
    ["record ID", () => summaryRow("Ready", {
      Id: 9,
      "@odata.etag": "\"2\"",
      MetricJson: JSON.stringify(summaryEnvelope),
    })],
    ["CacheKey", () => summaryRow("Ready", {
      "@odata.etag": "\"2\"",
      CacheKey: "REP:v1:other",
      MetricJson: JSON.stringify(summaryEnvelope),
    })],
    ["PeriodKey", () => summaryRow("Ready", {
      "@odata.etag": "\"2\"",
      PeriodKey: "2026-08",
      MetricJson: JSON.stringify(summaryEnvelope),
    })],
    ["BuildStatus", () => summaryRow("Failed", {
      "@odata.etag": "\"2\"",
      MetricJson: JSON.stringify({ schemaVersion: 1, query, result: null }),
    })],
    ["BuildLeaseUntil", () => summaryRow("Ready", {
      "@odata.etag": "\"2\"",
      BuildLeaseUntil: "2026-07-31T18:02:00.000Z",
      MetricJson: JSON.stringify(summaryEnvelope),
    })],
    ["BuildOwnerEmail", () => summaryRow("Ready", {
      "@odata.etag": "\"2\"",
      BuildOwnerEmail: "stale-owner@example.com",
      MetricJson: JSON.stringify(summaryEnvelope),
    })],
    ["envelope", () => summaryRow("Ready", {
      "@odata.etag": "\"2\"",
      MetricJson: JSON.stringify({
        ...summaryEnvelope,
        result: {
          ...summaryEnvelope.result,
          sourceCounts: { tickets: 999, relatedRows: 999 },
        },
      }),
    })],
  ] as const)(
    "rejects a reloaded summary with mismatched %s",
    async (_field, createStoredRow) => {
      const repository = new SharePointReportRepository({
        spHttpClient: {},
      } as never);
      jest.spyOn(repository, "getItems").mockResolvedValue({
        items: [createStoredRow()],
      });
      mockedFetchWithRetryAndTimeout.mockResolvedValue(
        httpResponse(204) as never,
      );

      await expect(repository.commitReady({
        recordId: 8,
        cacheKey: "REP:v1:lease",
        periodKey: "2026-07",
        etag: "\"1\"",
        envelope: summaryEnvelope,
      })).rejects.toThrow("REPORT_SUMMARY_RELOAD_INVALID");
    },
  );

  it("marks a failed or cancelled build using only status and lease fields", async () => {
    const spHttpClient = {};
    const repository = new SharePointReportRepository({
      spHttpClient,
    } as never);
    const response = httpResponse(204);
    mockedFetchWithRetryAndTimeout.mockResolvedValue(response as never);

    await expect(repository.markFailed({
      id: 8,
      etag: "\"7\"",
    })).resolves.toBeUndefined();

    expect(mockedFetchWithRetryAndTimeout).toHaveBeenCalledWith(
      spHttpClient,
      "https://mock.sharepoint.com/_api/web/lists/getByTitle('TSS_ReportSummary')/items(8)",
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
          "IF-MATCH": "\"7\"",
          "X-HTTP-Method": "MERGE",
        },
        body: JSON.stringify({
          __metadata: {
            type: "SP.Data.TSS_x005f_ReportSummaryListItem",
          },
          BuildStatus: "Failed",
          BuildLeaseUntil: null,
          BuildOwnerEmail: null,
        }),
      },
      undefined,
      undefined,
    );
    const body = JSON.parse(
      (mockedFetchWithRetryAndTimeout.mock.calls[0][3] as {
        body: string;
      }).body,
    ) as Record<string, unknown>;
    expect(body).not.toHaveProperty("MetricJson");
    expect(body).not.toHaveProperty("PeriodKey");
    expect(body).not.toHaveProperty("CacheKey");
    expect(mockedFetchWithRetryAndTimeout.mock.calls[0][1])
      .not.toMatch(/TSS_(Tickets|TicketSLA|TicketSLAEvents|TicketActivities)/);
    expect(response.text).not.toHaveBeenCalled();
    expect(response.json).not.toHaveBeenCalled();
  });

  it("leaves the two-minute lease to expire when failed cleanup gets HTTP 412", async () => {
    const repository = new SharePointReportRepository({
      spHttpClient: {},
    } as never);
    const response = httpResponse(412);
    mockedFetchWithRetryAndTimeout.mockResolvedValue(response as never);

    await expect(repository.markFailed({
      id: 8,
      etag: "\"7\"",
    })).resolves.toBeUndefined();

    expect(mockedFetchWithRetryAndTimeout).toHaveBeenCalledTimes(1);
    expect(response.text).not.toHaveBeenCalled();
    expect(response.json).not.toHaveBeenCalled();
  });

  it("keeps failed cleanup best-effort and never reads a tenant error body", async () => {
    const repository = new SharePointReportRepository({
      spHttpClient: {},
    } as never);
    const response = httpResponse(500);
    mockedFetchWithRetryAndTimeout.mockResolvedValue(response as never);

    await expect(repository.markFailed({
      id: 8,
      etag: "\"7\"",
    })).resolves.toBeUndefined();

    expect(response.text).not.toHaveBeenCalled();
    expect(response.json).not.toHaveBeenCalled();
  });

  it("keeps failed cleanup best-effort when entity-type resolution rejects", async () => {
    const repository = new SharePointReportRepository({
      spHttpClient: {},
    } as never);
    jest.spyOn(repository, "ensureListItemEntityType")
      .mockRejectedValue(new Error("ENTITY_TYPE_LOOKUP_FAILED"));

    await expect(repository.markFailed({
      id: 8,
      etag: "\"7\"",
    })).resolves.toBeUndefined();

    expect(mockedFetchWithRetryAndTimeout).not.toHaveBeenCalled();
  });
});
