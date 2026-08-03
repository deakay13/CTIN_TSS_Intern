import type { WebPartContext } from "@microsoft/sp-webpart-base";

jest.mock("@core/helper/httpHelper", () => ({
  fetchWithRetryAndTimeout: jest.fn(),
}));

describe("REP-4D production cutover", () => {
  it("creates a real reporting service bundle without legacy mock-backed services", () => {
    let constructorNames: readonly string[] = [];
    const forbiddenImportAttempts: string[] = [];

    jest.isolateModules(() => {
      jest.doMock("@features/supportMock", () => {
        forbiddenImportAttempts.push("src/features/supportMock");
        return {};
      });
      jest.doMock("@features/operationsDashboard", () => {
        forbiddenImportAttempts.push("src/features/operationsDashboard");
        return {};
      });

      const reporting = require("../../../../src/features/reporting") as typeof import("../../../../src/features/reporting");
      const services = reporting.createReportServices(
        { marker: "rep-4d-cutover" } as unknown as WebPartContext,
        reporting.createUnavailableReportRuntimeAccess("reporter@ctin.vn"),
      );

      const serviceInstances = [
        services.dashboard,
        services.rebuild,
        services.query,
        services.filterOptions,
      ] as const;
      constructorNames = serviceInstances.map((service) => service.constructor.name);
    });

    expect(constructorNames).toEqual([
      "ReportDashboardService",
      "ReportRebuildService",
      "ReportQueryService",
      "ReportFilterOptionService",
    ]);
    expect(constructorNames).not.toEqual(expect.arrayContaining([
      expect.stringMatching(/Mock/),
    ]));
    expect(forbiddenImportAttempts).toEqual([]);
  });
});
