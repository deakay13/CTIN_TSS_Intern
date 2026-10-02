import type { IReportExportDataset } from "../../../../src/features/reporting/domain/models/ReportExport";
import ReportExcelWriter from "../../../../src/features/reporting/services/ReportExcelWriter";
import { completeDataQuality } from "../helpers/reportDataQualityFixtures";

const dataset: IReportExportDataset = {
  columns: [{ key: "value", label: "Giá trị" }],
  rows: [{ value: "report" }],
  dataQuality: completeDataQuality(1),
};

describe("Report export writer", () => {
  it("writes the supported xlsx artifact", async () => {
    const artifact = await new ReportExcelWriter(() => new Date("2026-08-01T00:00:00.000Z"))
      .write("Dashboard", dataset);

    expect(artifact.fileName).toBe("rep-dashboard-20260801.xlsx");
    expect(artifact.mimeType).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(artifact.bytes).toBeInstanceOf(Uint8Array);
  });
});
