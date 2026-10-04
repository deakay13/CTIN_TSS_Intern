import type { IReportSourceData } from "../../../../src/features/reporting/repositories/interfaces/IReportRepository";
import ReportDetailReadService from "../../../../src/features/reporting/services/ReportDetailReadService";
import {
  completeDataQuality,
  emptyQuarantineEvidence,
  query,
  resolvedFilter,
} from "../helpers/reportPhase2Fixtures";

const source: IReportSourceData = {
  tickets: [
    { id: 2, ticketCode: "TKT-2", createdAt: "2026-07-01T00:00:00.000Z", currentStatus: "Assigned", customerId: 11, projectId: 21, ticketType: "Incident", severityCode: "Major" },
    { id: 1, ticketCode: "TKT-1", createdAt: "2026-07-01T00:00:00.000Z", currentStatus: "Assigned", customerId: 11, projectId: 21, ticketType: "Service Request", severityCode: "Normal" },
  ],
  ticketSla: [],
  statusActivities: [],
  slaEvents: [],
  dataQuality: completeDataQuality(100),
  quarantineEvidence: emptyQuarantineEvidence(),
};

describe("ReportDetailReadService Customer/Project", () => {
  it.each(["START", "BREACH"] as const)("uses %s at cutoff instead of a later MET snapshot", async (eventType) => {
    const cutoff = query.dateRange.toExclusive;
    const afterCutoff = new Date(Date.parse(cutoff) + 1000).toISOString();
    const service = new ReportDetailReadService({
      loadTicketRows: jest.fn().mockResolvedValue({ value: [{ ticketId: 1, ticketCode: "TKT-1", status: "Resolved", severityCode: "Normal", customerCode: "CUS-A", projectCode: "PRJ-A" }], quarantineEvidence: emptyQuarantineEvidence() }),
      loadSlaRows: jest.fn().mockResolvedValue({ value: [{ ticketSlaId: 1, ticketId: 1, slaStatus: "Met", responseMinutesActual: 10, resolutionMinutesActual: 20 }], quarantineEvidence: emptyQuarantineEvidence() }),
    } as never, { loadSourceData: jest.fn().mockResolvedValue({ ...source,
      tickets: [{ ...source.tickets[1], firstResponseAt: afterCutoff, resolvedAt: afterCutoff }],
      slaEvents: [{ id: 1, ticketId: 1, eventType, occurredAt: "2026-07-01T00:00:00.000Z" },
        { id: 2, ticketId: 1, eventType: "MET", occurredAt: afterCutoff }],
    }) });
    const result = await service.loadCustomerProject({ query, resolvedFilter });
    expect(result.rows[0]).toEqual(expect.objectContaining({ slaMetCount: 0,
      slaBreachedCount: eventType === "BREACH" ? 1 : 0,
      responseTimeMinutes: undefined, resolutionTimeMinutes: undefined }));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("emits a safe drilldown summary trace with counts and durations only", async () => {
    const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
    const loadTicketRows = jest.fn().mockResolvedValue({
      value: [
        { ticketId: 2, ticketCode: "TKT-2", status: "Assigned", severityCode: "Major", customerCode: "CUS-A", projectCode: "PRJ-A" },
      ],
      quarantineEvidence: emptyQuarantineEvidence(),
    });
    const service = new ReportDetailReadService({
      loadTicketRows,
    } as never, {
      loadSourceData: jest.fn().mockResolvedValue({
        ...source,
        tickets: [
          { ...source.tickets[0], primaryAssigneeEmail: "engineer@ctin.vn" },
        ],
      }),
    });

    await service.loadDrilldown({
      query,
      resolvedFilter,
      population: { kind: "WorkloadEngineer", assigneeEmail: "engineer@ctin.vn" },
      page: { pageSize: 10 },
    });

    const calls = info.mock.calls.filter(([tag]) => tag === "[TSS_REP_DRILLDOWN_TRACE]");
    expect(calls).toHaveLength(1);
    const payload = JSON.parse(String(calls[0][1]));
    expect(payload).toEqual(expect.objectContaining({
      populationKind: "WorkloadEngineer",
      pageSize: 10,
      requestedIdCount: 1,
      returnedRowCount: 1,
      totalItems: 1,
      hasNextLink: false,
      sourceCounts: expect.objectContaining({ tickets: 1 }),
      durationMs: expect.objectContaining({
        sourceLoad: expect.any(Number),
        hydrate: expect.any(Number),
        total: expect.any(Number),
      }),
    }));
    expect(String(calls[0][1])).not.toContain("engineer@ctin.vn");
  });

  it("hydrates only the selected Customer/Project page", async () => {
    const loadTicketRows = jest.fn().mockResolvedValue({
      value: [
        { ticketId: 1, ticketCode: "TKT-1", status: "Assigned", severityCode: "Major", customerCode: "CUS-A", projectCode: "PRJ-A" },
        { ticketId: 2, ticketCode: "TKT-2", status: "Assigned", severityCode: "Major", customerCode: "CUS-A", projectCode: "PRJ-A" },
      ],
      quarantineEvidence: emptyQuarantineEvidence(),
    });
    const service = new ReportDetailReadService({ loadTicketRows } as never, {
      loadSourceData: jest.fn().mockResolvedValue({
        ...source,
        tickets: [
          { ...source.tickets[1], customerCode: "CUS-A", projectCode: "PRJ-A" },
          { ...source.tickets[0], customerCode: "CUS-A", projectCode: "PRJ-A" },
          { ...source.tickets[0], id: 3, ticketCode: "TKT-3", customerCode: "CUS-A", projectCode: "PRJ-A" },
          { ...source.tickets[0], id: 4, ticketCode: "TKT-4", customerCode: "CUS-B", projectCode: "PRJ-B" },
        ],
      }),
    });

    const result = await service.loadDrilldown({
      query,
      resolvedFilter,
      population: { kind: "CustomerProject", customerCode: "CUS-A", projectCode: "PRJ-A" },
      page: { pageSize: 2 },
    });

    expect(loadTicketRows).toHaveBeenCalledWith([1, 2], expect.anything(), undefined, "rep.drilldown");
    expect(result).toEqual(expect.objectContaining({ totalItems: 3, nextLink: expect.any(String) }));
  });

  it("merges detail quarantine, removes the whole Ticket relation and returns partial quality", async () => {
    const ticketRows = jest.fn().mockResolvedValue({
      value: [
        { ticketId: 1, ticketCode: "TKT-1", status: "Assigned", severityCode: "Normal", customerCode: "CUS-A", projectCode: "PRJ-A" },
      ],
      quarantineEvidence: {
        ticketIds: [2],
        reasonCounts: { INVALID_DATE: 1 },
        listCounts: { TSS_Tickets: 1 },
      },
    });
    const slaRows = jest.fn().mockResolvedValue({
      value: [
        { ticketSlaId: 1, ticketId: 1, slaStatus: "Met", responseMinutesActual: 10, resolutionMinutesActual: 20 },
        { ticketSlaId: 2, ticketId: 2, slaStatus: "Breached", responseMinutesActual: 20, resolutionMinutesActual: 40 },
      ],
      quarantineEvidence: emptyQuarantineEvidence(),
    });
    const service = new ReportDetailReadService({
      loadTicketRows: ticketRows,
      loadSlaRows: slaRows,
    } as never, { loadSourceData: jest.fn().mockResolvedValue({ ...source,
      tickets: source.tickets.map((ticket) => ({ ...ticket, firstResponseAt: "2026-07-02T00:00:00.000Z", resolvedAt: "2026-07-03T00:00:00.000Z" })),
      slaEvents: [{ id: 1, ticketId: 1, occurredAt: "2026-07-01T00:00:00.000Z", eventType: "MET" }],
    }) });

    const result = await service.loadCustomerProject({ query, resolvedFilter });

    expect(result.rows).toEqual([
      expect.objectContaining({ ticketVolume: 1, responseTimeMinutes: 10, resolutionTimeMinutes: 20 }),
    ]);
    expect(result.dataQuality).toEqual({
      status: "partial",
      candidateTicketCount: 100,
      excludedTicketCount: 1,
      validTicketCount: 99,
      excludedRatioPercent: 1,
      severity: "moderate",
      reasonCounts: { INVALID_DATE: 1 },
    });
  });

  it("preserves the quality threshold error and skips detail reads", async () => {
    const loadTicketRows = jest.fn();
    const threshold = new Error("REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED");
    const service = new ReportDetailReadService({
      loadTicketRows,
      loadSlaRows: jest.fn(),
    } as never, { loadSourceData: jest.fn().mockRejectedValue(threshold) });

    await expect(service.loadCustomerProject({ query, resolvedFilter })).rejects.toBe(threshold);
    expect(loadTicketRows).not.toHaveBeenCalled();
  });
});

describe("ReportDetailReadService SLA Risk", () => {
  it("builds risk rows from source facts without detail hydration", async () => {
    const loadSlaRiskTicketRows = jest.fn();
    const loadSlaRows = jest.fn();
    const service = new ReportDetailReadService({ loadSlaRiskTicketRows, loadSlaRows } as never, {
      loadSourceData: jest.fn().mockResolvedValue({
        ...source,
        tickets: [{
          ...source.tickets[1],
          ticketCode: "TKT-RISK",
          customerCode: "CUS-1",
          projectCode: "PRJ-1",
          severityCode: "Critical",
        }],
        ticketSla: [{ id: 11, ticketId: 1, currentStatus: "Breached", resolutionDueAt: "2026-07-31T23:00:00.000Z" }],
        slaEvents: [{ id: 12, ticketId: 1, occurredAt: "2026-07-01T00:00:00.000Z", eventType: "START" }, { id: 13, ticketId: 1, occurredAt: "2026-07-02T00:00:00.000Z", eventType: "BREACH" }],
      }),
    });

    const result = await service.loadSlaRisk({
      query,
      resolvedFilter,
      asOfUtc: "2026-08-01T00:00:00.000Z",
      page: { pageSize: 10 },
    });

    expect(result.rows).toEqual([expect.objectContaining({
      ticketId: 1,
      ticketCode: "TKT-RISK",
      customerCode: "CUS-1",
      projectCode: "PRJ-1",
      resolutionDueAt: "2026-07-31T23:00:00.000Z",
    })]);
    expect(loadSlaRiskTicketRows).not.toHaveBeenCalled();
    expect(loadSlaRows).not.toHaveBeenCalled();
  });
});
