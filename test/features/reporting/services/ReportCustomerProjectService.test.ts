import type { IReportDetailReadService } from "../../../../src/features/reporting/services/interfaces/IReportDetailReadService";
import type { IReportCustomerProjectMetrics } from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import ReportCustomerProjectService from "../../../../src/features/reporting/services/ReportCustomerProjectService";
import ReportFilterOptionService from "../../../../src/features/reporting/services/ReportFilterOptionService";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import { completeDataQuality, options, query, resolvedFilter } from "../helpers/reportPhase2Fixtures";

it("normalizes and resolves the effective query before loading Customer/Project metrics", async () => {
  const rows: readonly IReportCustomerProjectMetrics[] = [{
    grain: "CustomerProject" as const,
    customerCode: "CUS-A",
    projectCode: "PRJ-A",
    ticketVolume: 1,
    slaMetCount: 1,
    slaBreachedCount: 0,
    slaNotConfiguredCount: 0,
    topTicketTypes: [{ key: "Incident", count: 1 }],
    topRootCauses: [],
  }];
  const result = { rows, dataQuality: completeDataQuality(1) };
  const repository = { loadCustomerProject: jest.fn().mockResolvedValue(result) } as unknown as IReportDetailReadService;
  const service = new ReportCustomerProjectService(repository, new ReportQueryService(), new ReportFilterOptionService({ load: jest.fn(), loadGroup: jest.fn() }));

  await expect(service.load(query, options)).resolves.toBe(result);
  expect(repository.loadCustomerProject).toHaveBeenCalledWith(expect.objectContaining({
    query,
    resolvedFilter,
  }));
});

it("maps customer/project repository failures to a safe error", async () => {
  const repository = { loadCustomerProject: jest.fn().mockRejectedValue(new Error("tenant detail")) } as unknown as IReportDetailReadService;
  const service = new ReportCustomerProjectService(repository, new ReportQueryService(), new ReportFilterOptionService({ load: jest.fn(), loadGroup: jest.fn() }));
  await expect(service.load(query, options)).rejects.toThrow("REPORT_CUSTOMER_PROJECT_QUERY_FAILED");
});

it("preserves the source quality threshold error", async () => {
  const threshold = new Error("REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED");
  const repository = { loadCustomerProject: jest.fn().mockRejectedValue(threshold) } as unknown as IReportDetailReadService;
  const service = new ReportCustomerProjectService(repository, new ReportQueryService(), new ReportFilterOptionService({ load: jest.fn(), loadGroup: jest.fn() }));
  await expect(service.load(query, options)).rejects.toBe(threshold);
});
