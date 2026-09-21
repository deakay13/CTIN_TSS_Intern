import type { IReportMetrics } from "../../../../src/features/reporting/domain/models/ReportMetrics";
import type { IReportTicketFact, IReportTicketSlaFact } from "../../../../src/features/reporting/domain/models/ReportFacts";
import type {
  IReportCustomerProjectMetrics,
  IReportSlaRiskRow,
  IReportSlaTimelineMetrics,
  IReportWorkloadRow,
} from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import type { IReportExportColumn } from "../../../../src/features/reporting/domain/models/ReportExport";
import type { IReportSummaryRecord } from "../../../../src/features/reporting/domain/models/ReportSummary";
import ReportExportDatasetAdapter, {
  type IReportExportDatasetAdapterServices,
} from "../../../../src/features/reporting/repositories/ReportExportDatasetAdapter";
import type { IReportAuthorizedRebuildScope } from "../../../../src/features/reporting/services/ReportRebuildService";
import { completeDataQuality, emptyQuarantineEvidence } from "../helpers/reportDataQualityFixtures";
import { options, query } from "../helpers/reportPhase2Fixtures";

const metrics: IReportMetrics = {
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
};

const record: IReportSummaryRecord = {
  id: 8,
  etag: '"2"',
  cacheKey: `REP1:${"a".repeat(64)}`,
  periodKey: "2026-07",
  buildStatus: "Ready",
  envelope: {
    schemaVersion: 1,
    query,
    result: {
      generatedAt: "2026-08-01T03:00:00.000Z",
      sourceCounts: { tickets: 20, relatedRows: 30 },
      metrics,
      dataQuality: completeDataQuality(20),
    },
  },
};

const workloadRows: readonly IReportWorkloadRow[] = [
  {
    groupKind: "Engineer" as const,
    groupKey: "engineer@ctin.vn",
    groupLabel: "Nguyễn Văn A",
    assigned: 5,
    inProgress: 2,
    waiting: 1,
    overdue: { kind: "unavailable" as const },
    closed: 2,
    worklogDuration: { kind: "minutes" as const, value: 90 },
  },
  {
    groupKind: "SupportTeam" as const,
    groupKey: "31",
    groupLabel: "Đội L1",
    assigned: 3,
    inProgress: 1,
    waiting: 1,
    overdue: { kind: "count" as const, value: 1 },
    closed: 0,
    worklogDuration: { kind: "unavailable" as const },
  },
];

const customerRows: readonly IReportCustomerProjectMetrics[] = [{
  grain: "CustomerProject" as const,
  customerCode: "CUS-A",
  projectCode: "PRJ-A",
  ticketVolume: 4,
  slaMetCount: 2,
  slaBreachedCount: 1,
  slaNotConfiguredCount: 1,
  responseTimeMinutes: undefined,
  resolutionTimeMinutes: 45,
  topTicketTypes: [],
  topRootCauses: [],
}];

const timelineRows: readonly IReportSlaTimelineMetrics[] = [{
  day: "2026-07-30",
  bucketStartUtc: "2026-07-29T17:00:00.000Z",
  bucketEndUtc: "2026-07-30T17:00:00.000Z",
  severityKey: "Critical",
  slaDefinitionKey: "SLA-01:v1",
  eligibleTicketSlaCount: 3,
  warning: { eventCount: 2, affectedTicketSlaCount: 1, rate: 1 / 3, availability: "available" },
  breach: { eventCount: 1, affectedTicketSlaCount: 1, rate: 1 / 3, availability: "available" },
  pause: { eventCount: 1, affectedTicketSlaCount: 1, rate: 1 / 3, availability: "available" },
  resume: { eventCount: 1, affectedTicketSlaCount: 1, rate: 1 / 3, availability: "available" },
  escalation: { eventCount: 0, affectedTicketSlaCount: 0, rate: null, availability: "unavailable" },
}];

const slaRiskRows: readonly IReportSlaRiskRow[] = [
  {
    ticketId: 1,
    ticketCode: "TK-001",
    slaStatus: "Breached" as const,
    severityCode: "High",
    customerCode: "CUS-1",
    projectCode: "PRJ-1",
    ticketType: "Incident",
    remainingMinutes: -30,
    resolutionDueAt: "2026-08-01T10:00:00Z",
    assigneeEmail: "engineer@ctin.vn",
    status: "In Progress" as const,
  },
  {
    ticketId: 2,
    ticketCode: "TK-002",
    slaStatus: "At Risk" as const,
    severityCode: "Critical",
    customerCode: "CUS-2",
    projectCode: "PRJ-2",
    ticketType: undefined,
    remainingMinutes: 15,
    resolutionDueAt: "2026-08-01T12:00:00Z",
    assigneeEmail: undefined,
    status: "New" as const,
  },
];

type MockServices = {
  [TKey in keyof IReportExportDatasetAdapterServices]: jest.Mocked<
  IReportExportDatasetAdapterServices[TKey]
  >;
};

const createServices = (): MockServices => ({
  dashboard: {
    load: jest.fn().mockResolvedValue({ state: "ready", metrics, dataQuality: completeDataQuality(20), record }),
  },
  filterOptions: {
    load: jest.fn().mockResolvedValue(options),
  },
  workload: {
    load: jest.fn().mockResolvedValue({ rows: workloadRows, dataQuality: completeDataQuality(2) }),
  },
  customerProject: {
    load: jest.fn().mockResolvedValue({ rows: customerRows, dataQuality: completeDataQuality(2) }),
  },
  slaTimeline: {
    load: jest.fn().mockResolvedValue({ rows: timelineRows, dataQuality: completeDataQuality(2) }),
  },
  drilldown: {
    loadSlaRisk: jest.fn().mockResolvedValue({ rows: slaRiskRows, dataQuality: completeDataQuality(2) }),
  },
});

describe("ReportExportDatasetAdapter", () => {
  it("prepares and exports SlaRisk dataset with Vietnamese labels and fallback values", async () => {
    const services = createServices();
    const adapter = new ReportExportDatasetAdapter(services);

    await expect(adapter.count({ reportType: "SlaRisk", query })).resolves.toBe(2);
    const dataset = await adapter.load({ reportType: "SlaRisk", query });

    expect(services.drilldown.loadSlaRisk).toHaveBeenCalledTimes(1);
    expect(dataset.columns.map((c: IReportExportColumn) => c.key)).toEqual([
      "ticketCode", "slaStatus", "severityCode", "projectCode", "ticketType", "remainingMinutes", "resolutionDueAt", "assigneeEmail",
    ]);
    expect(dataset.rows).toEqual([
      {
        ticketCode: "TK-001",
        slaStatus: "Đã quá hạn",
        severityCode: "High",
        projectCode: "PRJ-1",
        ticketType: "Incident",
        remainingMinutes: -30,
        resolutionDueAt: "2026-08-01T10:00:00Z",
        assigneeEmail: "engineer@ctin.vn",
      },
      {
        ticketCode: "TK-002",
        slaStatus: "Có nguy cơ quá hạn",
        severityCode: "Critical",
        projectCode: "PRJ-2",
        ticketType: "Chưa phân loại",
        remainingMinutes: 15,
        resolutionDueAt: "2026-08-01T12:00:00Z",
        assigneeEmail: "Chưa phân công",
      },
    ]);
  });
  it("reuses and consumes the exact prepared Workload dataset", async () => {
    const services = createServices();
    const adapter = new ReportExportDatasetAdapter(services);

    await expect(adapter.count({ reportType: "Workload", query })).resolves.toBe(2);
    const dataset = await adapter.load({ reportType: "Workload", query });

    expect(services.filterOptions.load).toHaveBeenCalledTimes(1);
    expect(services.workload.load).toHaveBeenCalledTimes(1);
    expect(dataset.columns.map((column: IReportExportColumn) => column.key)).toEqual([
      "groupKind", "groupKey", "groupLabel", "assigned", "inProgress",
      "waiting", "overdue", "closed", "worklogDurationMinutes",
    ]);
    expect(dataset.rows).toEqual([
      {
        groupKind: "Engineer", groupKey: "engineer@ctin.vn", groupLabel: "Nguyễn Văn A",
        assigned: 5, inProgress: 2, waiting: 1, overdue: null, closed: 2,
        worklogDurationMinutes: 90,
      },
      {
        groupKind: "SupportTeam", groupKey: "31", groupLabel: "Đội L1",
        assigned: 3, inProgress: 1, waiting: 1, overdue: 1, closed: 0,
        worklogDurationMinutes: null,
      },
    ]);
    expect(Object.isFrozen(dataset)).toBe(true);
    expect(Object.isFrozen(dataset.columns)).toBe(true);
    expect(dataset.columns.every(Object.isFrozen)).toBe(true);
    expect(Object.isFrozen(dataset.rows)).toBe(true);
    expect(dataset.rows.every(Object.isFrozen)).toBe(true);

    await expect(adapter.load({ reportType: "Workload", query }))
      .rejects.toThrow("REPORT_EXPORT_NOT_PREPARED");
  });

  it("keys prepared datasets by the exact query object and report type", async () => {
    const services = createServices();
    const adapter = new ReportExportDatasetAdapter(services);
    const equalQuery = {
      ...query,
      dateRange: { ...query.dateRange },
      filter: { ...query.filter },
    };

    await adapter.count({ reportType: "Workload", query });

    await expect(adapter.load({ reportType: "Workload", query: equalQuery }))
      .rejects.toThrow("REPORT_EXPORT_NOT_PREPARED");
    await expect(adapter.load({ reportType: "Dashboard", query }))
      .rejects.toThrow("REPORT_EXPORT_NOT_PREPARED");
    await expect(adapter.load({ reportType: "Workload", query })).resolves
      .toHaveProperty("rows", expect.any(Array));
  });

  it("uses stable Dashboard metric order and preserves a missing metric as null", async () => {
    const services = createServices();
    const incompleteMetrics = { ...metrics, open: undefined } as unknown as IReportMetrics;
    services.dashboard.load.mockResolvedValueOnce({
      state: "ready",
      metrics: incompleteMetrics,
      dataQuality: completeDataQuality(10),
      record: { ...record, envelope: { ...record.envelope, result: { ...record.envelope.result!, metrics: incompleteMetrics } } },
    });
    const adapter = new ReportExportDatasetAdapter(services);

    await expect(adapter.count({ reportType: "Dashboard", query })).resolves.toBe(10);
    const dataset = await adapter.load({ reportType: "Dashboard", query });

    expect(dataset.columns).toEqual([
      { key: "metric", label: "Chỉ số" },
      { key: "value", label: "Giá trị" },
    ]);
    expect(dataset.rows).toEqual([
      { metric: "New", value: 1 },
      { metric: "Open", value: null },
      { metric: "In Progress", value: 3 },
      { metric: "Waiting", value: 4 },
      { metric: "Resolved", value: 5 },
      { metric: "Closed", value: 6 },
      { metric: "Critical", value: 7 },
      { metric: "Unassigned", value: 8 },
      { metric: "At Risk", value: 9 },
      { metric: "Breached", value: 10 },
    ]);
  });

  it("adds filtered ticket details as a second Dashboard sheet", async () => {
    const sourceTicket: IReportTicketFact = {
      id: 1,
      ticketCode: "TKT-0001",
      subject: "Không truy cập được hệ thống",
      priority: "High",
      requesterName: "Nguyễn Văn B",
      requesterEmail: "requester@ctin.vn",
      createdAt: "2026-07-20T03:00:00.000Z",
      currentStatus: "In Progress",
      customerId: 11,
      customerCode: "CUS-A",
      customerName: "Khách A",
      projectId: 21,
      projectCode: "PRJ-A",
      projectName: "Dự án A",
      assignedTeamId: 31,
      ticketType: "Incident",
      severityCode: "Critical",
      primaryAssigneeId: 41,
      primaryAssigneeEmail: "engineer@ctin.vn",
      resolvedAt: undefined,
      closedAt: undefined,
      resolution: undefined,
    };
    const sourceSla: IReportTicketSlaFact = {
      id: 101,
      ticketId: 1,
      currentStatus: "At Risk",
      resolutionDueAt: "2026-07-20T11:00:00.000Z",
    };
    const baseServices = createServices();
    const services = {
      ...baseServices,
      filterOptions: {
        ...baseServices.filterOptions,
        resolve: jest.fn().mockReturnValue({
          customerIds: [], projectIds: [], teamIds: [], assigneeIds: [],
          ticketTypes: [], severityIds: [], statuses: [], slaStatuses: [],
        }),
      },
      query: { normalize: jest.fn((value: typeof query) => value) },
      sourceRepository: {
        loadSourceData: jest.fn().mockResolvedValue({
          tickets: [sourceTicket],
          ticketSla: [sourceSla],
          slaEvents: [],
          statusActivities: [],
          dataQuality: completeDataQuality(1),
          quarantineEvidence: emptyQuarantineEvidence(),
        }),
      },
    };
    const adapter = new ReportExportDatasetAdapter(services);

    await expect(adapter.count({ reportType: "Dashboard", query })).resolves.toBe(1);
    const dataset = await adapter.load({ reportType: "Dashboard", query });
    const detail = dataset.additionalSheets?.[0];

    expect(services.filterOptions.resolve).toHaveBeenCalledWith(query.filter, options);
    expect(services.sourceRepository.loadSourceData).toHaveBeenCalledWith(expect.objectContaining({
      fromInclusiveUtc: query.dateRange.fromInclusive,
      toExclusiveUtc: query.dateRange.toExclusive,
      dataScope: expect.objectContaining({ all: true }),
    }));
    expect(dataset.rows).toHaveLength(10);
    expect(detail).toEqual(expect.objectContaining({
      name: "Chi tiết phiếu",
      kind: "detail",
      columns: expect.arrayContaining([
        { key: "subject", label: "Tiêu đề" },
        { key: "assigneeName", label: "Kỹ sư xử lý" },
      ]),
      rows: [expect.objectContaining({
        ticketCode: "TKT-0001",
        status: "Đang xử lý",
        priority: "High",
        customer: "Khách A",
        project: "Dự án A",
        requesterName: "Nguyễn Văn B",
        assigneeName: "Nguyễn Văn A",
        teamName: "Đội L1",
        ticketType: "Sự cố",
        slaStatus: "Có nguy cơ quá hạn",
      })],
    }));
  });

  it("loads options and only the matching service once for every closed report type", async () => {
    const services = createServices();
    const adapter = new ReportExportDatasetAdapter(services);

    await expect(adapter.count({ reportType: "Dashboard", query })).resolves.toBe(10);
    await expect(adapter.count({ reportType: "Workload", query })).resolves.toBe(2);
    await expect(adapter.count({ reportType: "Customer", query })).resolves.toBe(1);
    await expect(adapter.count({ reportType: "SLA", query })).resolves.toBe(1);

    expect(services.filterOptions.load).toHaveBeenCalledTimes(4);
    expect(services.dashboard.load).toHaveBeenCalledTimes(1);
    expect(services.workload.load).toHaveBeenCalledTimes(1);
    expect(services.customerProject.load).toHaveBeenCalledTimes(1);
    expect(services.slaTimeline.load).toHaveBeenCalledTimes(1);
  });

  it("passes the already intersected export/content scope to the source service", async () => {
    const authorizedScope: IReportAuthorizedRebuildScope = {
      dataScope: {
        all: false,
        customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [],
        constraints: [
          { all: false, customerIds: [11], projectIds: [], teamIds: [], participantTicketIds: [] },
          { all: false, customerIds: [], projectIds: [21], teamIds: [], participantTicketIds: [] },
        ],
      },
      scopeFingerprint: "report-export:v1:content:export",
    };
    const services = {
      ...createServices(),
      getExportScope: jest.fn().mockResolvedValue(authorizedScope),
    };
    const adapter = new ReportExportDatasetAdapter(services);

    await adapter.count({ reportType: "Workload", query });

    expect(services.getExportScope).toHaveBeenCalledWith("Workload", query, options, undefined);
    expect(services.workload.load).toHaveBeenCalledWith(
      query,
      options,
      undefined,
      authorizedScope.dataScope,
    );
  });

  it("uses closed Customer and SLA projections without manufacturing missing values", async () => {
    const adapter = new ReportExportDatasetAdapter(createServices());

    await adapter.count({ reportType: "Customer", query });
    const customer = await adapter.load({ reportType: "Customer", query });
    expect(customer.rows).toEqual([{
      grain: "CustomerProject",
      customerCode: "CUS-A",
      projectCode: "PRJ-A",
      ticketVolume: 4,
      slaMetCount: 2,
      slaBreachedCount: 1,
      slaNotConfiguredCount: 1,
      responseTimeMinutes: null,
      resolutionTimeMinutes: 45,
      topTicketTypes: null,
      topRootCauses: null,
    }]);

    await adapter.count({ reportType: "SLA", query });
    const timeline = await adapter.load({ reportType: "SLA", query });
    expect(timeline.rows).toEqual([expect.objectContaining({
      day: "2026-07-30", eligibleTicketSlaCount: 3,
      warningEventCount: 2, warningAffectedTicketSlaCount: 1, warningRate: 1 / 3,
      escalationEventCount: 0, escalationAffectedTicketSlaCount: 0, escalationRate: null,
    })]);
  });

  it("maps non-ready Dashboard and failed Lane A results to a safe unavailable error", async () => {
    const services = createServices();
    const adapter = new ReportExportDatasetAdapter(services);
    services.dashboard.load.mockResolvedValueOnce({ state: "empty" });

    await expect(adapter.count({ reportType: "Dashboard", query }))
      .rejects.toThrow("REPORT_EXPORT_DATA_UNAVAILABLE");
    await expect(adapter.load({ reportType: "Dashboard", query }))
      .rejects.toThrow("REPORT_EXPORT_NOT_PREPARED");

    services.customerProject.load.mockRejectedValueOnce(
      new Error("REPORT_CUSTOMER_PROJECT_QUERY_FAILED"),
    );
    await expect(adapter.count({ reportType: "Customer", query }))
      .rejects.toThrow("REPORT_EXPORT_DATA_UNAVAILABLE");

    services.slaTimeline.load.mockRejectedValueOnce(
      new Error("REPORT_SLA_TIMELINE_QUERY_FAILED"),
    );
    await expect(adapter.count({ reportType: "SLA", query }))
      .rejects.toThrow("REPORT_EXPORT_DATA_UNAVAILABLE");
  });

  it("clears a previous prepared dataset when replacement count aborts or fails", async () => {
    const services = createServices();
    const adapter = new ReportExportDatasetAdapter(services);
    await adapter.count({ reportType: "Dashboard", query });
    await adapter.count({ reportType: "Workload", query });
    const abortError = new Error("Aborted");
    abortError.name = "AbortError";
    services.workload.load.mockRejectedValueOnce(abortError);

    await expect(adapter.count({ reportType: "Workload", query }))
      .rejects.toMatchObject({ name: "AbortError" });
    await expect(adapter.load({ reportType: "Workload", query }))
      .rejects.toThrow("REPORT_EXPORT_NOT_PREPARED");
    await expect(adapter.load({ reportType: "Dashboard", query })).resolves
      .toHaveProperty("rows", expect.any(Array));

    await adapter.count({ reportType: "Workload", query });
    services.filterOptions.load.mockRejectedValueOnce(new Error("tenant details"));
    await expect(adapter.count({ reportType: "Workload", query }))
      .rejects.toThrow("REPORT_EXPORT_DATA_UNAVAILABLE");
    await expect(adapter.load({ reportType: "Workload", query }))
      .rejects.toThrow("REPORT_EXPORT_NOT_PREPARED");
  });

  it("consumes the exact prepared dataset when load is aborted", async () => {
    const adapter = new ReportExportDatasetAdapter(createServices());
    await adapter.count({ reportType: "Workload", query });

    await expect(adapter.load(
      { reportType: "Workload", query },
      { aborted: true } as AbortSignal,
    ))
      .rejects.toMatchObject({ name: "AbortError" });
    await expect(adapter.load({ reportType: "Workload", query }))
      .rejects.toThrow("REPORT_EXPORT_NOT_PREPARED");
  });

  it("does not let an older failed count delete a newer prepared dataset", async () => {
    const services = createServices();
    let rejectOlder!: (reason: Error) => void;
    const olderRows = new Promise<import("../../../../src/features/reporting/domain/models/ReportDataQuality").IReportRowsResult<IReportWorkloadRow>>((_resolve, reject) => {
      rejectOlder = reject;
    });
    services.workload.load
      .mockImplementationOnce(() => olderRows)
      .mockResolvedValueOnce({ rows: workloadRows, dataQuality: completeDataQuality(2) });
    const adapter = new ReportExportDatasetAdapter(services);

    const olderCount = adapter.count({ reportType: "Workload", query });
    const newerCount = adapter.count({ reportType: "Workload", query });
    await expect(newerCount).resolves.toBe(2);
    rejectOlder(new Error("older source failed"));
    await expect(olderCount).rejects.toThrow("REPORT_EXPORT_DATA_UNAVAILABLE");

    await expect(adapter.load({ reportType: "Workload", query })).resolves
      .toHaveProperty("rows", expect.any(Array));
  });
});
