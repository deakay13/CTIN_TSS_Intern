import type { IReportDetailReadService } from "../../../../src/features/reporting/services/interfaces/IReportDetailReadService";
import ReportFilterOptionService from "../../../../src/features/reporting/services/ReportFilterOptionService";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import ReportSlaTimelineService from "../../../../src/features/reporting/services/ReportSlaTimelineService";
import { options, query, resolvedFilter } from "../helpers/reportPhase2Fixtures";

it("normalizes and resolves the effective query before loading stored SLA Timeline metrics", async () => {
  const rows = [{
    severityKey: "Critical",
    slaDefinitionKey: "SLA-01:v2",
    ticketCount: 1,
    warningCount: 1,
    breachCount: 0,
    pauseCount: 0,
    resumeCount: 0,
    escalationCount: 0,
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
