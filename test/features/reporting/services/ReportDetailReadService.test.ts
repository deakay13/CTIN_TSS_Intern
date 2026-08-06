import type { IReportSourceData } from "../../../../src/features/reporting/repositories/interfaces/IReportRepository";
import ReportDetailReadService from "../../../../src/features/reporting/services/ReportDetailReadService";
import { query, resolvedFilter } from "../helpers/reportPhase2Fixtures";

const source: IReportSourceData = {
  tickets: [
    { id: 2, ticketCode: "TKT-2", createdAt: "2026-07-01T00:00:00.000Z", currentStatus: "Assigned", customerId: 11, projectId: 21, ticketType: "Incident", severityCode: "Major" },
    { id: 1, ticketCode: "TKT-1", createdAt: "2026-07-01T00:00:00.000Z", currentStatus: "Assigned", customerId: 11, projectId: 21, ticketType: "Service Request", severityCode: "Normal" },
  ],
  ticketSla: [],
  statusActivities: [],
  slaEvents: [],
};

describe("ReportDetailReadService Customer/Project", () => {
  it("loads RootCause in parallel for the scoped Ticket IDs with the same budget and signal", async () => {
    const ticketRows = jest.fn().mockResolvedValue([
      { ticketId: 1, ticketCode: "TKT-1", status: "Assigned", severityCode: "Normal", customerCode: "CUS-A", projectCode: "PRJ-A" },
      { ticketId: 2, ticketCode: "TKT-2", status: "Assigned", severityCode: "Major", customerCode: "CUS-A", projectCode: "PRJ-A" },
    ]);
    const slaRows = jest.fn().mockResolvedValue([
      { ticketSlaId: 1, ticketId: 1, slaStatus: "Met", responseMinutesActual: 10, resolutionMinutesActual: 20 },
      { ticketSlaId: 2, ticketId: 2, slaStatus: "Met", responseMinutesActual: 20, resolutionMinutesActual: 40 },
    ]);
    const rootCause = { loadByTicketIds: jest.fn().mockResolvedValue([
      { responseId: 10, ticketId: 1, submittedAt: "2026-07-02T00:00:00.000Z", category: "Network" },
    ]) };
    const service = new ReportDetailReadService({
      loadTicketRows: ticketRows,
      loadSlaRows: slaRows,
    } as never, { loadSourceData: jest.fn().mockResolvedValue(source) }, rootCause);
    const controller = new AbortController();

    const rows = await service.loadCustomerProject({ query, resolvedFilter, signal: controller.signal });

    expect(rows[0]).toMatchObject({ responseTimeMinutes: 15, resolutionTimeMinutes: 30, topRootCauses: [{ key: "Network", count: 1 }] });
    expect(rootCause.loadByTicketIds).toHaveBeenCalledWith([1, 2], expect.anything(), controller.signal);
    expect(rootCause.loadByTicketIds.mock.calls[0][1]).toBe(ticketRows.mock.calls[0][1]);
    expect(rootCause.loadByTicketIds.mock.calls[0][1]).toBe(slaRows.mock.calls[0][1]);
  });
});
