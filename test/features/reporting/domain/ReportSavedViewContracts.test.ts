import { REPORT_EXPORT_FORMATS } from "../../../../src/features/reporting/domain/models/ReportExport";
import { REPORT_TYPES } from "../../../../src/features/reporting/domain/models/ReportSavedView";
import type { IReportSavedViewRepository } from "../../../../src/features/reporting/repositories/interfaces/IReportSavedViewRepository";
import {
  access,
  dataset,
  request,
  view,
} from "../helpers/reportPhase3Fixtures";

describe("ReportSavedView contracts", () => {
  const repositoryContract: IReportSavedViewRepository = {
    listVisible: async () => [view],
    findOwnerName: async () => undefined,
    create: async () => view,
    update: async () => view,
  };

  it("defines only BA report types and synchronous formats", () => {
    expect(REPORT_TYPES).toEqual(["Dashboard", "Workload", "Customer", "SLA", "SlaRisk"]);
    expect(REPORT_EXPORT_FORMATS).toEqual(["xlsx", "print"]);
  });

  it("provides deterministic saved-view and export fixtures", async () => {
    await expect(repositoryContract.listVisible(access)).resolves.toEqual([view]);
    expect(view).toMatchObject({
      id: 9,
      etag: '"2"',
      viewName: "Báo cáo tuần",
      ownerEmail: "owner@ctin.vn",
      reportType: "Dashboard",
    });
    expect(request).toMatchObject({ reportType: "Dashboard", format: "xlsx" });
    expect(dataset).toMatchObject({
      columns: [
        { key: "metric", label: "Chỉ số" },
        { key: "value", label: "Giá trị" },
      ],
      rows: [{ metric: "Open", value: 4 }],
    });
  });
});
