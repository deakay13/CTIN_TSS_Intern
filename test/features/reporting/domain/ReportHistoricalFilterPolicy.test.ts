import ReportHistoricalFilterPolicy from "../../../../src/features/reporting/domain/policies/ReportHistoricalFilterPolicy";
import type { IReportSourceData } from "../../../../src/features/reporting/repositories/interfaces/IReportRepository";
import { completeDataQuality, emptyQuarantineEvidence } from "../helpers/reportDataQualityFixtures";

const source: IReportSourceData = {
  tickets: [
    { id: 1, ticketCode: "TKT-1", createdAt: "2026-07-01T00:00:00.000Z", currentStatus: "Closed", customerId: 1, projectId: 1, ticketType: "Incident", severityCode: "Normal" },
    { id: 2, ticketCode: "TKT-2", createdAt: "2026-07-01T00:00:00.000Z", currentStatus: "In Progress", customerId: 1, projectId: 1, ticketType: "Incident", severityCode: "Normal" },
  ],
  ticketSla: [{ id: 11, ticketId: 1, currentStatus: "Met" }, { id: 12, ticketId: 2, currentStatus: "At Risk" }],
  statusActivities: [],
  slaEvents: [],
  dataQuality: completeDataQuality(2),
  quarantineEvidence: emptyQuarantineEvidence(),
};

it("applies status and SLA filters to the reconstructed cutoff state", () => {
  const result = new ReportHistoricalFilterPolicy().apply(source, {
    ticketStatusByTicketId: new Map([[1, "In Progress"], [2, "Waiting"]]),
    slaStatusByTicketId: new Map([[1, "At Risk"], [2, "On Track"]]),
  }, {
    statuses: ["In Progress"],
    slaStatuses: ["At Risk"],
  });

  expect(result.tickets.map((ticket) => ticket.id)).toEqual([1]);
  expect(result.ticketSla.map((row) => row.ticketId)).toEqual([1]);
});
