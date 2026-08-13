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
    } as never, { loadSourceData: jest.fn().mockResolvedValue(source) });

    const result = await service.loadCustomerProject({ query, resolvedFilter });

    expect(result.rows).toEqual([
      expect.objectContaining({ ticketVolume: 1, responseTimeMinutes: 10, resolutionTimeMinutes: 20 }),
    ]);
    expect(result.dataQuality).toEqual({
      status: "partial",
      candidateTicketCount: 100,
      excludedTicketCount: 1,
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
