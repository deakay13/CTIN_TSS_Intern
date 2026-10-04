import type { WebPartContext } from "@microsoft/sp-webpart-base";

jest.mock("../../../../src/features/reporting/repositories/SharePointReportSavedViewRepository", () => ({
  __esModule: true,
  default: jest.fn(),
}));

import type { IReportExportDatasetPort } from "../../../../src/features/reporting/domain/models/ReportExport";
import ReportFilterOptionService from "../../../../src/features/reporting/services/ReportFilterOptionService";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import ReportExportService from "../../../../src/features/reporting/services/ReportExportService";
import ReportSavedViewService from "../../../../src/features/reporting/services/ReportSavedViewService";
import { createReportPhase3Services } from "../../../../src/features/reporting/services/createReportPhase3Services";
import { dataset, request } from "../helpers/reportPhase3Fixtures";

describe("createReportPhase3Services", () => {
  it("wires one Saved Views service and a clock-configured export service", async () => {
    const datasetPort: jest.Mocked<IReportExportDatasetPort> = {
      count: jest.fn().mockResolvedValue(dataset.rows.length),
      load: jest.fn().mockResolvedValue(dataset),
    };
    const services = createReportPhase3Services({
      assertExportAllowed: jest.fn(),
      clock: () => new Date("2026-08-01T10:00:00.000Z"),
      context: {} as WebPartContext,
      dataset: datasetPort,
      filterOptions: new ReportFilterOptionService({ load: jest.fn(), loadGroup: jest.fn() }),
      maximumSynchronousRows: 500,
      query: new ReportQueryService(),
    });

    expect(services.savedViews).toBeInstanceOf(ReportSavedViewService);
    expect(services.export).toBeInstanceOf(ReportExportService);

    const preparation = await services.export.prepare(request);
    if (preparation.kind !== "confirm") throw new Error("expected confirmation");
    const result = await services.export.export(preparation.request);

    expect(result).toMatchObject({ kind: "ready", artifact: { fileName: "rep-dashboard-20260801.xlsx" } });
    expect(datasetPort.count).toHaveBeenCalledTimes(1);
    expect(datasetPort.load).toHaveBeenCalledTimes(1);
  });
});
