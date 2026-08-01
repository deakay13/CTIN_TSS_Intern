import type { WebPartContext } from "@microsoft/sp-webpart-base";

jest.mock("@core/helper/httpHelper", () => ({
  fetchWithRetryAndTimeout: jest.fn(),
}));

import {
  createReportServices,
  ReportDashboardService,
  ReportFilterOptionService,
  ReportRebuildService,
  SharePointReportRepository,
} from "../../../src/features/reporting";
import ReportFilterOptionRepository from "../../../src/features/reporting/repositories/ReportFilterOptionRepository";

describe("reporting feature boundary", () => {
  it("builds one real SharePoint-backed service bundle for the supplied context", () => {
    const context = { marker: "report-context" } as unknown as WebPartContext;

    const services = createReportServices(context);

    expect(services.dashboard).toBeInstanceOf(ReportDashboardService);
    expect(services.rebuild).toBeInstanceOf(ReportRebuildService);
    expect(services.query).toBeDefined();
    expect(services.filterOptions).toBeInstanceOf(ReportFilterOptionService);
    expect((services.dashboard as any).repository).toBeInstanceOf(SharePointReportRepository);
    expect((services.dashboard as any).repository.context).toBe(context);
    expect((services.rebuild as any).repository).toBe((services.dashboard as any).repository);
    expect((services.rebuild as any).optionService).toBe(services.filterOptions);
    expect((services.rebuild as any).optionService.repository).toBeInstanceOf(
      ReportFilterOptionRepository,
    );
    expect((services.rebuild as any).optionService.repository.context).toBe(context);
  });
});
