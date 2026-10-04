import type {
  IReportSlaEventFact,
  IReportStatusActivityFact,
  IReportTicketFact,
  IReportTicketSlaFact,
} from "../../../../src/features/reporting/domain/models/ReportFacts";
import type { IReportSourceData } from "../../../../src/features/reporting/repositories/interfaces/IReportRepository";
import ReportWorkloadReadService from "../../../../src/features/reporting/services/ReportWorkloadReadService";
import {
  completeDataQuality,
  emptyQuarantineEvidence,
  query,
  resolvedFilter,
} from "../helpers/reportPhase2Fixtures";

const cutoff = "2026-08-01T00:00:00.000Z";

const ticket = (overrides: Partial<IReportTicketFact> = {}): IReportTicketFact => ({
  id: 1,
  ticketCode: "TKT-0001",
  createdAt: "2026-07-01T00:00:00.000Z",
  currentStatus: "In Progress",
  customerId: 11,
  projectId: 21,
  assignedTeamId: 31,
  ticketType: "Incident",
  severityCode: "Critical",
  primaryAssigneeId: 41,
  primaryAssigneeEmail: "engineer@ctin.vn",
  ...overrides,
});

const ticketSla = (overrides: Partial<IReportTicketSlaFact> = {}): IReportTicketSlaFact => ({
  id: 101,
  ticketId: 1,
  currentStatus: "Breached",
  ...overrides,
});

const slaEvent = (overrides: Partial<IReportSlaEventFact> = {}): IReportSlaEventFact => ({
  id: 201,
  ticketId: 1,
  occurredAt: "2026-07-02T00:00:00.000Z",
  eventType: "BREACH",
  ...overrides,
});

const statusActivity = (overrides: Partial<IReportStatusActivityFact> = {}): IReportStatusActivityFact => ({
  id: 301,
  ticketId: 1,
  occurredAt: "2026-08-02T00:00:00.000Z",
  previousStatus: "In Progress",
  newStatus: "Closed",
  ...overrides,
});

const source = (overrides: Partial<IReportSourceData> = {}): IReportSourceData => ({
  tickets: [ticket()],
  ticketSla: [ticketSla()],
  slaEvents: [slaEvent()],
  statusActivities: [],
  dataQuality: completeDataQuality(1),
  quarantineEvidence: emptyQuarantineEvidence(),
  ...overrides,
});

const request = {
  query: {
    ...query,
    dateRange: {
      ...query.dateRange,
      fromInclusive: "2026-07-01T00:00:00.000Z",
      toExclusive: cutoff,
    },
  },
  resolvedFilter,
  groupOptions: {
    teams: [{ id: 31, key: "team-l1", label: "Đội L1" }],
    assignees: [{ id: 41, key: "engineer@ctin.vn", label: "Nguyễn Văn A", teamIds: [31] }],
  },
};

describe("ReportWorkloadReadService", () => {
  it("counts a Breached ticket that was active at cutoff, uses option labels, and reads Worklogs for the selected period", async () => {
    const loadSourceData = jest.fn().mockResolvedValue(source({
      tickets: [ticket({ currentStatus: "Closed" })],
      statusActivities: [statusActivity()],
    }));
    const loadWorklogs = jest.fn().mockResolvedValue({ value: [], quarantineEvidence: emptyQuarantineEvidence() });
    const service = new ReportWorkloadReadService({ loadWorklogs }, { loadSourceData });

    const result = await service.loadWorkload(request);

    expect(result.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ groupKind: "SupportTeam", groupLabel: "Đội L1", overdue: { kind: "count", value: 1 } }),
      expect.objectContaining({ groupKind: "Engineer", groupLabel: "Nguyễn Văn A", overdue: { kind: "count", value: 1 } }),
    ]));
    expect(loadSourceData).toHaveBeenCalledTimes(1);
    expect(loadWorklogs).toHaveBeenCalledTimes(1);
    expect(loadWorklogs).toHaveBeenCalledWith(expect.objectContaining({
      ticketIds: [1],
      fromInclusiveUtc: "2026-07-01T00:00:00.000Z",
      toExclusiveUtc: cutoff,
    }));
  });

  it("includes an older ticket that remains active at the cutoff", async () => {
    const loadWorklogs = jest.fn().mockResolvedValue({ value: [], quarantineEvidence: emptyQuarantineEvidence() });
    const service = new ReportWorkloadReadService(
      { loadWorklogs },
      { loadSourceData: jest.fn().mockResolvedValue(source({
        tickets: [ticket({ createdAt: "2026-06-01T00:00:00.000Z" })],
      })) },
    );

    const result = await service.loadWorkload(request);

    expect(result.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ groupKind: "Engineer", assigned: 1, inProgress: 1 }),
    ]));
    expect(loadWorklogs).toHaveBeenCalledWith(expect.objectContaining({ ticketIds: [1] }));
  });

  it("uses stable identifiers when an option snapshot has no matching label and does not log raw Workload data", async () => {
    const consoleLog = jest.spyOn(console, "log").mockImplementation();
    const service = new ReportWorkloadReadService(
      { loadWorklogs: jest.fn().mockResolvedValue({ value: [], quarantineEvidence: emptyQuarantineEvidence() }) },
      { loadSourceData: jest.fn().mockResolvedValue(source()) },
    );

    try {
      const result = await service.loadWorkload({
        ...request,
        groupOptions: { teams: [], assignees: [] },
      });

      expect(result.rows).toEqual(expect.arrayContaining([
        expect.objectContaining({ groupKind: "SupportTeam", groupLabel: "31" }),
        expect.objectContaining({ groupKind: "Engineer", groupLabel: "engineer@ctin.vn" }),
      ]));
      expect(consoleLog).not.toHaveBeenCalled();
    } finally {
      consoleLog.mockRestore();
    }
  });

  it("does not count overdue when the BREACH event occurred exactly at cutoff", async () => {
    const reportSource = source({ slaEvents: [
      slaEvent({ id: 201, eventType: "START", occurredAt: "2026-07-01T00:00:00.000Z" }),
      slaEvent({ id: 202, occurredAt: cutoff }),
    ] });
    const service = new ReportWorkloadReadService(
      { loadWorklogs: jest.fn().mockResolvedValue({ value: [], quarantineEvidence: emptyQuarantineEvidence() }) },
      { loadSourceData: jest.fn().mockResolvedValue(reportSource) },
    );

    const result = await service.loadWorkload(request);

    expect(result.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ overdue: { kind: "count", value: 0 } }),
    ]));
  });

  it("omits a ticket that was already closed before the selected period", async () => {
    const service = new ReportWorkloadReadService(
      { loadWorklogs: jest.fn().mockResolvedValue({ value: [], quarantineEvidence: emptyQuarantineEvidence() }) },
      { loadSourceData: jest.fn().mockResolvedValue(source({ tickets: [ticket({ currentStatus: "Closed", closedAt: "2026-06-20T00:00:00.000Z" })] })) },
    );

    await expect(service.loadWorkload(request)).resolves.toMatchObject({ rows: [] });
  });

  it("fails safely when a Ticket SLA has no reconstructable history at cutoff", async () => {
    const loadWorklogs = jest.fn().mockResolvedValue({ value: [], quarantineEvidence: emptyQuarantineEvidence() });
    const service = new ReportWorkloadReadService(
      { loadWorklogs },
      { loadSourceData: jest.fn().mockResolvedValue(source({ slaEvents: [] })) },
    );

    await expect(service.loadWorkload(request)).rejects.toThrow("REPORT_SLA_HISTORY_MISSING");
    expect(loadWorklogs).not.toHaveBeenCalled();
  });
});
