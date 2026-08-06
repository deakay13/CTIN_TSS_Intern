import type { IReportDetailReadService } from "../../../../src/features/reporting/services/interfaces/IReportDetailReadService";
import ReportFilterOptionService from "../../../../src/features/reporting/services/ReportFilterOptionService";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import ReportSlaTimelineService from "../../../../src/features/reporting/services/ReportSlaTimelineService";
import { options, query, resolvedFilter } from "../helpers/reportPhase2Fixtures";
import type { IReportSlaTimelineMetrics } from "../../../../src/features/reporting/domain/models/ReportDetailModels";

it("normalizes and resolves the effective query before loading stored SLA Timeline metrics", async () => {
  const rows: readonly IReportSlaTimelineMetrics[] = [{
    day: "2026-07-30",
    bucketStartUtc: "2026-07-29T17:00:00.000Z",
    bucketEndUtc: "2026-07-30T17:00:00.000Z",
    severityKey: "Critical",
    slaDefinitionKey: "SLA-01:v2",
    eligibleTicketSlaCount: 1,
    warning: { eventCount: 1, affectedTicketSlaCount: 1, rate: 1, availability: "available" },
    breach: { eventCount: 0, affectedTicketSlaCount: 0, rate: 0, availability: "available" },
    pause: { eventCount: 0, affectedTicketSlaCount: 0, rate: 0, availability: "available" },
    resume: { eventCount: 0, affectedTicketSlaCount: 0, rate: 0, availability: "available" },
    escalation: { eventCount: 0, affectedTicketSlaCount: 0, rate: null, availability: "unavailable" },
  }];
  const repository = { loadSlaTimeline: jest.fn().mockResolvedValue(rows) } as unknown as IReportDetailReadService;
  const service = new ReportSlaTimelineService(repository, new ReportQueryService(), new ReportFilterOptionService({ load: jest.fn(), loadGroup: jest.fn() }));

  await expect(service.load(query, options)).resolves.toBe(rows);
  expect(repository.loadSlaTimeline).toHaveBeenCalledWith(expect.objectContaining({
    query,
    resolvedFilter,
  }));
});

it("maps an unexpected timeline repository failure to the safe timeline error", async () => {
  const repository = { loadSlaTimeline: jest.fn().mockRejectedValue(new Error("sharepoint read failed")) } as unknown as IReportDetailReadService;
  const service = new ReportSlaTimelineService(repository, new ReportQueryService(), new ReportFilterOptionService({ load: jest.fn(), loadGroup: jest.fn() }));
  await expect(service.load(query, options)).rejects.toThrow("REPORT_SLA_TIMELINE_QUERY_FAILED");
});
