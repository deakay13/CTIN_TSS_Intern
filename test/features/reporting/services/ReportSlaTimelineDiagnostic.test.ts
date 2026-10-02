import type { IReportSourceData } from "../../../../src/features/reporting/repositories/interfaces/IReportRepository";
import ReportDetailReadService from "../../../../src/features/reporting/services/ReportDetailReadService";
import { completeDataQuality, emptyQuarantineEvidence, query, resolvedFilter } from "../helpers/reportPhase2Fixtures";

const source: IReportSourceData = {
  tickets: [{
    id: 1,
    ticketCode: "TKT-1",
    createdAt: "2026-08-01T00:00:00.000Z",
    currentStatus: "Assigned",
    customerId: 11,
    projectId: 21,
    ticketType: "Incident",
    severityCode: "Major",
  }],
  ticketSla: [],
  statusActivities: [],
  slaEvents: [],
  dataQuality: completeDataQuality(1),
  quarantineEvidence: emptyQuarantineEvidence(),
};

describe("ReportDetailReadService SLA Timeline diagnostic", () => {
  it("identifies the TicketSLA when its SLA Definition cannot be loaded", async () => {
    const loadSlaTimelineSource = jest.fn().mockResolvedValue({
      value: {
        ticketSla: [{
          ticketSlaId: 1001,
          ticketId: 1,
          slaDefinitionId: 501,
          startedAt: "2026-08-01T00:00:00.000Z",
        }],
        slaDefinitions: [],
        events: [],
        escalations: [],
      },
      quarantineEvidence: emptyQuarantineEvidence(),
    });
    const service = new ReportDetailReadService(
      { loadSlaTimelineSource } as never,
      { loadSourceData: jest.fn().mockResolvedValue(source) },
    );

    await expect(service.loadSlaTimeline({ query, resolvedFilter })).rejects.toThrow(
      "REPORT_SLA_TIMELINE_SLA_DEFINITION_NOT_FOUND: ticketId=1; ticketSlaId=1001; slaDefinitionId=501",
    );
  });
});
