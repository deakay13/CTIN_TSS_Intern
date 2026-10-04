import SharePointReportRepository from "../../../../src/features/reporting/repositories/SharePointReportRepository";
import ReportFilterOptionRepository from "../../../../src/features/reporting/repositories/ReportFilterOptionRepository";
import SharePointReportDetailRepository from "../../../../src/features/reporting/repositories/SharePointReportDetailRepository";
import SharePointReportSavedViewRepository from "../../../../src/features/reporting/repositories/SharePointReportSavedViewRepository";
import ReportWorkBudget from "../../../../src/features/reporting/domain/policies/ReportWorkBudget";
import type { IResolvedReportFilter } from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import type { IReportQuery } from "../../../../src/features/reporting/domain/models/ReportQuery";
import type { IReportSourceData } from "../../../../src/features/reporting/repositories/interfaces/IReportRepository";
import type { IReportDetailReadService } from "../../../../src/features/reporting/services/interfaces/IReportDetailReadService";
import ReportDetailReadService from "../../../../src/features/reporting/services/ReportDetailReadService";
import ReportWorkloadReadService from "../../../../src/features/reporting/services/ReportWorkloadReadService";
import { completeDataQuality, emptyQuarantineEvidence } from "../helpers/reportPhase2Fixtures";

import {
  assertReportQueryEvidence,
  captureReportQueryEvidence,
  type IReportQueryFilterRule,
} from "./helpers/reportQueryEvidence";

jest.mock("@microsoft/sp-http", () => ({
  SPHttpClient: { configurations: { v1: {} } },
}));

type QueryRepository = {
  getItems: (...args: any[]) => unknown;
  getItemsByUrl: (...args: any[]) => unknown;
  getAllItems: (...args: any[]) => unknown;
};

const resolvedFilter: IResolvedReportFilter = {
  customerIds: [],
  projectIds: [],
  teamIds: [],
  assigneeIds: [],
  ticketTypes: [],
  severityIds: [],
  statuses: [],
  slaStatuses: [],
};

const narrowedFilter: IResolvedReportFilter = {
  customerIds: [11],
  projectIds: [21],
  teamIds: [31],
  assigneeIds: [41],
  ticketTypes: ["Incident"],
  severityIds: [1],
  statuses: ["Assigned"],
  slaStatuses: ["At Risk"],
};

const sourceFromUtc = "2026-06-30T17:00:00.000Z";
const sourceToUtc = "2026-07-31T17:00:00.000Z";
const sourceBuildStartedAtUtc = "2026-07-31T18:00:00.000Z";

const detailQuery: IReportQuery = {
  dateRange: {
    fromInclusive: "2026-07-01T00:00:00.000Z",
    toExclusive: "2026-08-01T00:00:00.000Z",
    timeZone: "Asia/Ho_Chi_Minh" as const,
  },
  filter: {
    regionKeys: [], customerCodes: [], projectCodes: [], teamKeys: [], assigneeEmails: [],
    ticketTypeKeys: [], severityKeys: [], statusKeys: [], slaStatusKeys: [],
  },
};

const detailSource: IReportSourceData = {
  tickets: [{
    id: 1,
    ticketCode: "TKT-1",
    createdAt: "2026-07-01T00:00:00.000Z",
    currentStatus: "Assigned",
    customerId: 11,
    projectId: 21,
    assignedTeamId: 31,
    ticketType: "Incident",
    severityCode: "Major",
    primaryAssigneeEmail: "owner@example.com",
  }],
  ticketSla: [{ id: 1, ticketId: 1, currentStatus: "At Risk" }],
  statusActivities: [],
  slaEvents: [
    { id: 1, ticketId: 1, occurredAt: "2026-07-01T00:00:00.000Z", eventType: "START" },
    { id: 2, ticketId: 1, occurredAt: "2026-07-15T00:00:00.000Z", eventType: "WARN" },
  ],
  dataQuality: completeDataQuality(1),
  quarantineEvidence: emptyQuarantineEvidence(),
};

type DetailReader = IReportDetailReadService & QueryRepository;

const createDetailRepository = (): DetailReader => {
  const data = new SharePointReportDetailRepository({} as never);
  const source = { loadSourceData: async () => detailSource };
  const detail = new ReportDetailReadService(data, source);
  const workload = new ReportWorkloadReadService(data, source);
  const repository = Object.assign(detail, { loadWorkload: workload.loadWorkload.bind(workload) }) as unknown as DetailReader;
  (repository as any).getItems = data.getItems.bind(data);
  (repository as any).getItemsByUrl = data.getItemsByUrl.bind(data);
  (repository as any).getAllItems = data.getAllItems.bind(data);
  (data as any).getItems = (...args: unknown[]) => (repository as any).getItems(...args);
  (data as any).getItemsByUrl = (...args: unknown[]) => (repository as any).getItemsByUrl(...args);
  jest.spyOn(repository, "getItems").mockImplementation(async (listTitle, options) =>
    sourceRows(listTitle, options));
  return repository;
};

const createSavedViewRepository = (): SharePointReportSavedViewRepository => {
  const repository = new SharePointReportSavedViewRepository({} as never);
  Object.defineProperty(repository, "ensureUser", {
    configurable: true,
    value: jest.fn().mockResolvedValue(42),
  });
  jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
  return repository;
};

const sourceRows = (
  listTitle: string,
  options?: { readonly filter?: string },
): { items: Record<string, unknown>[] } => {
  switch (listTitle) {
    case "TSS_Tickets":
      return { items: [{
        Id: 1,
        TicketCode: "TKT-1",
        Status: "Assigned",
        CustomerId: { Id: 11, CustomerCode: "CUS-N" },
        ProjectId: { Id: 21, ProjectCode: "PRJ-N" },
        AssignedTeamId: { Id: 31 },
        TicketType: "Incident",
        Created: "2026-07-01T00:00:00.000Z",
        SeverityId: { Id: 1, SeverityCode: "Major", Level: "2" },
        PrimaryAssignee: { Id: 41, EMail: "owner@example.com" },
      }] };
    case "TSS_TicketSLA":
      return { items: [{
        Id: 1,
        TicketId: { Id: 1 },
        SLADefinitionId: { Id: 101 },
        PolicyRevisionLabel: "2.0",
        Created: "2026-07-01T00:00:00.000Z",
        SlaStatus: "At Risk",
        ResponseMinutesActual: 15,
        ResolutionMinutesActual: 45,
      }] };
    case "TSS_SLADefinitions":
      return { items: [{ Id: 101, SlaCode: "SLA-01", OData__UIVersionString: "2.0", SeverityId: { Id: 1, SeverityCode: "Major" } }] };
    case "TSS_TicketSLAEvents":
      return { items: [{
        Id: 1,
        TicketId: { Id: 1 },
        TicketSLAId: { Id: 1 },
        EventType: "WARN",
        OccurredAt: "2026-07-15T00:00:00.000Z",
      }] };
    case "TSS_NotificationLogs":
      return { items: [{ Id: 2, TicketId: { Id: 1 }, TicketSLAId: { Id: 1 }, SourceModule: "SLA", Status: "Sent", ActionType: "L1", SentAt: "2026-07-16T00:00:00.000Z" }] };
    case "TSS_TicketActivities":
      if (options?.filter?.indexOf("ActivityType eq 'Worklog'") !== -1) {
        return { items: [{ Id: 1, TicketId: { Id: 1 }, ActivityType: "Worklog", DurationMinutes: 15 }] };
      }
      if (options?.filter?.indexOf("ActivityType eq 'Escalate'") !== -1) {
        return { items: [{
          Id: 2,
          TicketId: { Id: 1 },
          ActivityType: "Escalate",
          OccurredAt: "2026-07-20T00:00:00.000Z",
        }] };
      }
      return { items: [{
        Id: 1,
        TicketIdId: 1,
        ActivityType: "Status",
        OccurredAt: "2026-07-01T00:00:00.000Z",
        PreviousValueJson: "{\"status\":\"New\"}",
        NewValueJson: "{\"status\":\"Assigned\"}",
      }] };
    default:
      return { items: [] };
  }
};

const queryCases: ReadonlyArray<{
  readonly name: string;
  readonly repository: () => QueryRepository;
  readonly execute: (repository: any) => Promise<unknown>;
  readonly requiresOrder: boolean;
  readonly filterRules: readonly IReportQueryFilterRule[];
}> = [
  {
    name: "Dashboard summary",
    repository: () => {
      const repository = new SharePointReportRepository({} as never);
      jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
      return repository;
    },
    execute: (repository: SharePointReportRepository) => repository.findSummary("REP1:query-contract"),
    requiresOrder: false,
    filterRules: [{
      listTitle: "TSS_ReportSummary",
      allOf: ["CacheKey eq 'REP1:query-contract'"],
    }],
  },
  {
    name: "Dashboard source",
    repository: () => {
      const repository = new SharePointReportRepository({} as never);
      jest.spyOn(repository, "getItems").mockImplementation(async (listTitle, options) =>
        sourceRows(listTitle, options));
      return repository;
    },
    execute: (repository: SharePointReportRepository) => repository.loadSourceData({
      fromInclusiveUtc: sourceFromUtc,
      toExclusiveUtc: sourceToUtc,
      buildStartedAtUtc: sourceBuildStartedAtUtc,
      filter: narrowedFilter,
      dataScope: { all: true, customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [] },
      budget: new ReportWorkBudget(),
    }),
    requiresOrder: true,
    filterRules: [
      {
        listTitle: "TSS_Tickets",
        allOf: [
          `Created lt '${sourceToUtc}'`,
          "CustomerId eq 11",
          "ProjectId eq 21",
          "AssignedTeamId eq 31",
          "PrimaryAssigneeId eq 41",
          "TicketType eq 'Incident'",
          "SeverityId eq 1",
        ],
      },
      {
        listTitle: "TSS_Tickets",
        allOf: [
          "Id eq 1",
          "CustomerId eq 11",
          "ProjectId eq 21",
          "AssignedTeamId eq 31",
          "PrimaryAssigneeId eq 41",
          "TicketType eq 'Incident'",
          "SeverityId eq 1",
        ],
      },
      {
        listTitle: "TSS_TicketSLAEvents",
        allOf: [`OccurredAt lt '${sourceBuildStartedAtUtc}'`],
      },
      {
        listTitle: "TSS_TicketSLAEvents",
        allOf: [
          `OccurredAt ge '${sourceFromUtc}'`,
          `OccurredAt lt '${sourceToUtc}'`,
        ],
      },
      {
        listTitle: "TSS_TicketActivities",
        allOf: [
          `OccurredAt ge '${sourceFromUtc}'`,
          `OccurredAt le '${sourceBuildStartedAtUtc}'`,
          "(ActivityType eq 'Status' or ActivityType eq 'Assign' or ActivityType eq 'Approval')",
        ],
      },
    ],
  },
  {
    name: "Filter options",
    repository: () => {
      const repository = new ReportFilterOptionRepository({} as never);
      jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
      return repository;
    },
    execute: (repository: ReportFilterOptionRepository) => Promise.all([
      repository.loadGroup("customerHierarchy"),
      repository.loadGroup("teamHierarchy"),
      repository.loadGroup("severities"),
    ]),
    requiresOrder: true,
    filterRules: [
      {
        listTitle: "TSS_Customers",
        allOf: ["IsActive eq 1"],
      },
      {
        listTitle: "TSS_Projects",
        allOf: ["Status eq 'Active'"],
      },
      {
        listTitle: "TSS_SupportTeams",
        allOf: ["IsActive eq 1"],
      },
    ],
  },
  {
    name: "Drill-down",
    repository: createDetailRepository,
    execute: (repository: DetailReader) => repository.loadDrilldown({
      query: detailQuery,
      resolvedFilter,
      population: { kind: "Metric", metric: "open" },
      page: { pageSize: 20 },
    }),
    requiresOrder: true,
    filterRules: [{
      listTitle: "TSS_Tickets",
      allOf: ["Id eq 1"],
    }],
  },
  {
    name: "Workload",
    repository: createDetailRepository,
    execute: (repository: DetailReader) => repository.loadWorkload({
      query: detailQuery,
      resolvedFilter,
    }),
    requiresOrder: true,
    filterRules: [{
      listTitle: "TSS_TicketActivities",
      allOf: [
        "ActivityType eq 'Worklog'",
        "TicketId/Id eq 1",
      ],
    }],
  },
  {
    name: "Customer/Project",
    repository: createDetailRepository,
    execute: (repository: DetailReader) => repository.loadCustomerProject({
      query: detailQuery,
      resolvedFilter,
    }),
    requiresOrder: true,
    filterRules: [
      { listTitle: "TSS_Tickets", allOf: ["Id eq 1"] },
      { listTitle: "TSS_TicketSLA", allOf: ["TicketId/Id eq 1"] },
    ],
  },
  {
    name: "SLA Timeline",
    repository: createDetailRepository,
    execute: (repository: DetailReader) => repository.loadSlaTimeline({
      query: detailQuery,
      resolvedFilter,
    }),
    requiresOrder: true,
    filterRules: [
      { listTitle: "TSS_TicketSLA", allOf: ["TicketId/Id eq 1"] },
      { listTitle: "TSS_SLADefinitions", allOf: ["Id eq 101"] },
      {
        listTitle: "TSS_TicketSLAEvents",
        allOf: [
          `OccurredAt ge '${detailQuery.dateRange.fromInclusive}'`,
          `OccurredAt lt '${detailQuery.dateRange.toExclusive}'`,
          "TicketId/Id eq 1",
          "EventType eq 'WARN'",
        ],
      },
      {
        listTitle: "TSS_NotificationLogs",
        allOf: [
          `SentAt ge '${detailQuery.dateRange.fromInclusive}'`,
          `SentAt lt '${detailQuery.dateRange.toExclusive}'`,
          "SourceModule eq 'SLA'",
          "TicketId/Id eq 1",
        ],
      },
    ],
  },
  {
    name: "Saved Views",
    repository: createSavedViewRepository,
    execute: (repository: SharePointReportSavedViewRepository) => repository.listVisible({
      principalEmail: "owner@example.com",
      canShare: false,
      visibleSharedScopes: ["team-a"],
    }),
    requiresOrder: true,
    filterRules: [{
      listTitle: "TSS_ReportSavedViews",
      allOf: [
        "OwnerId eq 42",
        "SharedScope eq 'team-a'",
      ],
    }],
  },
];

describe("REP-4B query-performance contracts", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each(queryCases)("$name stays bounded and scoped", async ({ execute, repository, requiresOrder, filterRules }) => {
    const target = repository();
    const evidence = captureReportQueryEvidence(target);

    await execute(target);

    expect(evidence.pages.length).toBeGreaterThan(0);
    assertReportQueryEvidence(evidence, requiresOrder, filterRules);
  });

});

describe("report query evidence hardening", () => {
  const repository = (): QueryRepository => ({
    getItems: async () => ({ items: [] }),
    getItemsByUrl: async () => ({ items: [] }),
    getAllItems: async () => [],
  });

  it.each([
    ["a full-scan fallback", "REPORT_QUERY_FULL_SCAN", async (target: QueryRepository) => target.getAllItems("TSS_Tickets")],
    ["an empty select", "REPORT_QUERY_SELECT_REQUIRED", async (target: QueryRepository) => target.getItems("TSS_Tickets", { top: 500, orderBy: [{ field: "Id" }] })],
    ["a nested lookup expand", "REPORT_QUERY_EXPAND_DEPTH_EXCEEDED", async (target: QueryRepository) => target.getItems("TSS_Tickets", { select: ["Id"], expand: ["CustomerId/Region"], top: 500, orderBy: [{ field: "Id" }] })],
    ["a missing top", "REPORT_QUERY_TOP_INVALID", async (target: QueryRepository) => target.getItems("TSS_Tickets", { select: ["Id"], orderBy: [{ field: "Id" }] })],
    ["an unbounded top", "REPORT_QUERY_TOP_INVALID", async (target: QueryRepository) => target.getItems("TSS_Tickets", { select: ["Id"], top: 5000, orderBy: [{ field: "Id" }] })],
    ["a not-equal filter", "REPORT_QUERY_FILTER_NOT_SCOPED", async (target: QueryRepository) => target.getItems("TSS_Tickets", { select: ["Id"], filter: "Status ne 'Closed'", top: 500, orderBy: [{ field: "Id" }] })],
    ["a missing deterministic order", "REPORT_QUERY_ORDER_REQUIRED", async (target: QueryRepository) => target.getItems("TSS_Tickets", { select: ["Id"], top: 500 })],
    ["a repeated continuation URL", "REPORT_QUERY_CONTINUATION_REPEATED", async (target: QueryRepository) => {
      await target.getItemsByUrl("https://tenant/_api/next?$skiptoken=opaque");
      await target.getItemsByUrl("https://tenant/_api/next?$skiptoken=opaque");
    }],
  ])("rejects %s", async (_name, errorCode, mutate) => {
    const target = repository();
    const evidence = captureReportQueryEvidence(target);

    await mutate(target);

    expect(() => assertReportQueryEvidence(evidence, true)).toThrow(errorCode);
  });

  it("rejects an omitted required family filter", async () => {
    const target = repository();
    const evidence = captureReportQueryEvidence(target);
    await target.getItems("TSS_Tickets", {
      select: ["Id"],
      top: 500,
      orderBy: [{ field: "Id" }],
    });

    expect(() => assertReportQueryEvidence(evidence, true, [{
      listTitle: "TSS_Tickets",
      allOf: ["Created lt '2026-08-01T00:00:00.000Z'"],
    }])).toThrow("REPORT_QUERY_FILTER_REQUIRED:TSS_Tickets");
  });

  it("rejects a wrong family filter", async () => {
    const target = repository();
    const evidence = captureReportQueryEvidence(target);
    await target.getItems("TSS_Tickets", {
      select: ["Id"],
      filter: "Created lt '2026-09-01T00:00:00.000Z'",
      top: 500,
      orderBy: [{ field: "Id" }],
    });

    expect(() => assertReportQueryEvidence(evidence, true, [{
      listTitle: "TSS_Tickets",
      allOf: ["Created lt '2026-08-01T00:00:00.000Z'"],
    }])).toThrow("REPORT_QUERY_FILTER_SCOPE_MISMATCH:TSS_Tickets");
  });

  it("rejects a required clause hidden inside a prefixed identifier", async () => {
    const target = repository();
    const evidence = captureReportQueryEvidence(target);
    await target.getItems("TSS_Tickets", {
      select: ["Id"],
      filter: "NotCreated lt '2026-08-01T00:00:00.000Z'",
      top: 500,
      orderBy: [{ field: "Id" }],
    });

    expect(() => assertReportQueryEvidence(evidence, true, [{
      listTitle: "TSS_Tickets",
      allOf: ["Created lt '2026-08-01T00:00:00.000Z'"],
    }])).toThrow("REPORT_QUERY_FILTER_SCOPE_MISMATCH:TSS_Tickets");
  });

  it("rejects a required clause embedded in an OData string literal", async () => {
    const target = repository();
    const evidence = captureReportQueryEvidence(target);
    await target.getItems("TSS_ReportSavedViews", {
      select: ["Id"],
      filter: "ViewName eq 'Fake OwnerId eq 42 marker'",
      top: 200,
      orderBy: [{ field: "Id" }],
    });

    expect(() => assertReportQueryEvidence(evidence, true, [{
      listTitle: "TSS_ReportSavedViews",
      allOf: ["OwnerId eq 42"],
    }])).toThrow("REPORT_QUERY_FILTER_SCOPE_MISMATCH:TSS_ReportSavedViews");
  });

  it("accepts required clauses at valid OData grouping boundaries", async () => {
    const target = repository();
    const evidence = captureReportQueryEvidence(target);
    await target.getItems("TSS_ReportSavedViews", {
      select: ["Id"],
      filter: "(OwnerId eq 42 or SharedScope eq 'team-a')",
      top: 200,
      orderBy: [{ field: "Id" }],
    });

    expect(() => assertReportQueryEvidence(evidence, true, [{
      listTitle: "TSS_ReportSavedViews",
      allOf: ["OwnerId eq 42", "SharedScope eq 'team-a'"],
    }])).not.toThrow();
  });
});
