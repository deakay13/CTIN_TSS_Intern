import type { WebPartContext } from "@microsoft/sp-webpart-base";

jest.mock("@core/helper/httpHelper", () => ({
  fetchWithRetryAndTimeout: jest.fn(),
}));

import {
  createReportRuntimeAccess,
  createReportServices,
  REPORT_PERMISSION_ACTION_CODE_LIST,
  type IReportEffectiveDataScope,
  type IReportRuntimeAccess,
} from "../../../src/features/reporting";
import * as reportingBoundary from "../../../src/features/reporting";
import ReportFilterOptionRepository from "../../../src/features/reporting/repositories/ReportFilterOptionRepository";
import SharePointReportRepository from "../../../src/features/reporting/repositories/SharePointReportRepository";
import ReportDashboardService from "../../../src/features/reporting/services/ReportDashboardService";
import ReportFilterOptionService from "../../../src/features/reporting/services/ReportFilterOptionService";
import ReportRebuildService from "../../../src/features/reporting/services/ReportRebuildService";

const createRuntimeAccess = (
  maximumSynchronousRows: number,
  assertExportAllowed?: jest.Mock,
): IReportRuntimeAccess => {
  const scope: IReportEffectiveDataScope = {
    actorEmail: "reporter@ctin.vn", all: true, regions: [], customers: [], projects: [], teams: [],
    own: false, assigned: false, participating: false, grants: [], fingerprint: "all",
  };
  const runtimeAccess = createReportRuntimeAccess({
    principalEmail: "reporter@ctin.vn",
    decisions: REPORT_PERMISSION_ACTION_CODE_LIST.reduce((decisions, action) => {
      decisions[action] = { action, allowed: true, scope };
      return decisions;
    }, {} as any),
  });
  return {
    ...runtimeAccess,
    maximumSynchronousRows,
    ...(assertExportAllowed ? { assertExportAllowed } : {}),
  };
};

describe("reporting feature boundary", () => {
  it("does not expose concrete repository and core service implementations", () => {
    expect(reportingBoundary).not.toHaveProperty("SharePointReportRepository");
    expect(reportingBoundary).not.toHaveProperty("ReportDashboardService");
    expect(reportingBoundary).not.toHaveProperty("ReportFilterOptionService");
    expect(reportingBoundary).not.toHaveProperty("ReportRebuildService");
  });
  it("builds one real SharePoint-backed service bundle for the supplied context and runtime access", () => {
    const context = { marker: "report-context" } as unknown as WebPartContext;
    const runtimeAccess = createRuntimeAccess(250);

    const services = createReportServices(context, runtimeAccess);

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

  it("composes REP-2 and REP-3 from the same query and filter-option instances", async () => {
    const context = { marker: "integrated-report-context" } as unknown as WebPartContext;
    const assertExportAllowed = jest.fn().mockRejectedValue(
      new Error("REPORT_EXPORT_PERMISSION_UNAVAILABLE"),
    );
    const runtimeAccess = createRuntimeAccess(250, assertExportAllowed);

    const services = createReportServices(context, runtimeAccess);

    expect(services.phase2.drilldown).toBeDefined();
    expect(services.phase2.workload).toBeDefined();
    expect(services.phase2.customerProject).toBeDefined();
    expect(services.phase2.slaTimeline).toBeDefined();
    expect(services.phase3.savedViews).toBeDefined();
    expect(services.phase3.export).toBeDefined();
    expect(services.phase2.drilldown.loadPage).toEqual(expect.any(Function));
    expect(services.phase2.workload.load).toEqual(expect.any(Function));
    expect(services.phase2.customerProject.load).toEqual(expect.any(Function));
    expect(services.phase2.slaTimeline.load).toEqual(expect.any(Function));

    const dataset = (services.phase3.export as any).dataset;
    expect(dataset.services.dashboard).toBe(services.dashboard);
    expect(dataset.services.filterOptions).toBe(services.filterOptions);
    expect(dataset.services.workload).toBe(services.phase2.workload);
    expect(dataset.services.customerProject).toBe(services.phase2.customerProject);
    expect(dataset.services.slaTimeline).toBe(services.phase2.slaTimeline);
    expect((services.phase3.export as any).maximumSynchronousRows).toBe(250);

    await expect(services.phase3.export.prepare({
      reportType: "Dashboard",
      format: "csv",
      query: services.query.createDefaultQuery(new Date("2026-08-01T03:00:00.000Z")),
    })).rejects.toThrow("REPORT_EXPORT_PERMISSION_UNAVAILABLE");
    expect(assertExportAllowed).toHaveBeenCalledWith();
  });
});
