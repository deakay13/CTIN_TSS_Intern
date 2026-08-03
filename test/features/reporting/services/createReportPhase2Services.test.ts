import type { WebPartContext } from "@microsoft/sp-webpart-base";

jest.mock("../../../../src/features/reporting/repositories/SharePointReportDetailRepository", () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock("../../../../src/features/reporting/repositories/SharePointReportRepository", () => ({
  __esModule: true,
  default: jest.fn(),
}));

import ReportFilterOptionService from "../../../../src/features/reporting/services/ReportFilterOptionService";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import { createReportPhase2Services } from "../../../../src/features/reporting/services/createReportPhase2Services";

it("shares bounded data sources while keeping detail and workload orchestration focused", () => {
  const query = new ReportQueryService();
  const filterOptions = new ReportFilterOptionService({ load: jest.fn(), loadGroup: jest.fn() });
  const bundle = createReportPhase2Services({ context: {} as WebPartContext, query, filterOptions });

  expect((bundle.drilldown as any).detailReader).not.toBe((bundle.workload as any).detailReader);
  expect((bundle.drilldown as any).detailReader.dataRepository).toBe((bundle.workload as any).detailReader.dataRepository);
  expect((bundle.customerProject as any).detailReader).toBe((bundle.slaTimeline as any).detailReader);
  expect((bundle.drilldown as any).queryService).toBe(query);
  expect((bundle.slaTimeline as any).optionService).toBe(filterOptions);
});
