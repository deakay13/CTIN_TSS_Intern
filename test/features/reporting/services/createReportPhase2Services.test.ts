import type { WebPartContext } from "@microsoft/sp-webpart-base";

jest.mock("../../../../src/features/reporting/repositories/SharePointReportDetailRepository", () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock("../../../../src/features/reporting/repositories/SharePointReportRepository", () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock("../../../../src/features/reporting/repositories/SharePointReportRootCauseRepository", () => ({
  __esModule: true,
  default: jest.fn(),
}));

import ReportFilterOptionService from "../../../../src/features/reporting/services/ReportFilterOptionService";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import SharePointReportRootCauseRepository from "../../../../src/features/reporting/repositories/SharePointReportRootCauseRepository";
import { createReportPhase2Services } from "../../../../src/features/reporting/services/createReportPhase2Services";

it("creates capability-gated phase-two service entry points", () => {
  const query = new ReportQueryService();
  const filterOptions = new ReportFilterOptionService({ load: jest.fn(), loadGroup: jest.fn() });
  const bundle = createReportPhase2Services({
    context: {} as WebPartContext,
    query,
    filterOptions,
    getDataScope: () => ({ all: true, customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [] }),
  });

  expect(typeof bundle.drilldown.loadPage).toBe("function");
  expect(typeof bundle.drilldown.loadSlaRisk).toBe("function");
  expect(typeof bundle.workload.load).toBe("function");
  expect(typeof bundle.customerProject.load).toBe("function");
  expect(typeof bundle.slaTimeline.load).toBe("function");
  expect(SharePointReportRootCauseRepository).toHaveBeenCalledWith(expect.any(Object));
});
