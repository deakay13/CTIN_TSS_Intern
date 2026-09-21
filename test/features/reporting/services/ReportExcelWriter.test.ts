import type * as ExcelJSModule from "exceljs";

import type { IReportExportDataset } from "../../../../src/features/reporting/domain/models/ReportExport";
import ReportExcelWriter from "../../../../src/features/reporting/services/ReportExcelWriter";
import { completeDataQuality } from "../helpers/reportDataQualityFixtures";

const ExcelJS = require("exceljs/dist/exceljs.min.js") as typeof ExcelJSModule;

const dataset: IReportExportDataset = {
  columns: [
    { key: "value", label: "Giá trị" },
    { key: "url", label: "URL" },
    { key: "enabled", label: "Enabled" },
    { key: "count", label: "Count" },
  ],
  rows: [{ value: "normal", url: "https://ctin.vn/report", enabled: true, count: 12.5 }],
  dataQuality: completeDataQuality(1),
};

const datasetWith = (value: string): IReportExportDataset => ({
  columns: [{ key: "value", label: "Giá trị" }],
  rows: [{ value }],
  dataQuality: completeDataQuality(1),
});

const dashboardWithDetail: IReportExportDataset = {
  columns: [{ key: "metric", label: "Chỉ số" }, { key: "value", label: "Giá trị" }],
  rows: [{ metric: "Mới", value: 1 }],
  dataQuality: completeDataQuality(1),
  metadata: "Kỳ báo cáo: 2026-08-01",
  additionalSheets: [{
    name: "Chi tiết phiếu",
    title: "DANH SÁCH PHIẾU HỖ TRỢ",
    columns: [
      { key: "ticketCode", label: "Mã phiếu" },
      { key: "subject", label: "Tiêu đề" },
      { key: "createdAt", label: "Ngày tạo" },
    ],
    rows: [{
      ticketCode: "TKT-001",
      subject: "Kiểm tra SLA",
      createdAt: "2026-09-15T03:31:31.000Z",
    }],
    dataQuality: completeDataQuality(1),
    kind: "detail",
  }],
};

describe("ReportExcelWriter", () => {
  it("creates a readable xlsx workbook without formulas or links", async () => {
    const excel = new ReportExcelWriter(() => new Date("2026-08-01T00:00:00.000Z"));

    const artifact = await excel.write("Workload", dataset);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(artifact.bytes as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];

    expect(artifact.fileName).toBe("rep-workload-20260801.xlsx");
    expect(artifact.mimeType).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(workbook.worksheets).toHaveLength(1);
    expect(sheet.name).toBe("Workload");
    expect(sheet.getCell("A4").value).toBe("Giá trị");
    expect(sheet.getCell("A5").type).not.toBe(ExcelJS.ValueType.Formula);
    expect(sheet.getCell("A5").hyperlink).toBeUndefined();
    expect(sheet.getCell("B5").value).toBe("https://ctin.vn/report");
    expect(sheet.getCell("B5").hyperlink).toBeUndefined();
    expect(sheet.getCell("C5").value).toBe("true");
    expect(sheet.getCell("D5").value).toBe(12.5);
    expect(sheet.views).toEqual(expect.arrayContaining([expect.objectContaining({ state: "frozen", ySplit: 4 })]));
  });

  it("creates a readable xlsx workbook for SlaRisk report type", async () => {
    const excel = new ReportExcelWriter(() => new Date("2026-08-01T00:00:00.000Z"));

    const artifact = await excel.write("SlaRisk", dataset);
    expect(artifact.fileName).toBe("rep-sla-risk-20260801.xlsx");
    expect(artifact.mimeType).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  });

  it("adds a filterable, blue-styled ticket detail sheet for Dashboard exports", async () => {
    const excel = new ReportExcelWriter(() => new Date("2026-08-01T00:00:00.000Z"));

    const artifact = await excel.write("Dashboard", dashboardWithDetail);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(artifact.bytes as unknown as ArrayBuffer);
    const detail = workbook.getWorksheet("Chi tiết phiếu");

    expect(detail).toBeDefined();
    expect(detail?.getCell("A1").value).toBe("DANH SÁCH PHIẾU HỖ TRỢ");
    expect(detail?.getCell("A4").value).toBe("Mã phiếu");
    expect(detail?.getCell("A4").fill).toEqual(expect.objectContaining({
      fgColor: expect.objectContaining({ argb: "FF1F4E78" }),
    }));
    expect(detail?.autoFilter).toBeDefined();
    expect(detail?.getCell("B5").alignment?.wrapText).toBe(true);
    expect(detail?.getCell("C5").value).toBeInstanceOf(Date);
    expect((detail?.getCell("C5").value as Date).toISOString()).toBe("2026-09-15T10:31:31.000Z");
    expect(detail?.getCell("C5").numFmt).toBe("dd/mm/yyyy hh:mm");
    expect(detail?.views).toEqual(expect.arrayContaining([expect.objectContaining({ state: "frozen", ySplit: 4 })]));
  });

  it.each(["=1+1", "+cmd", "-2+3", "@SUM(A1)"])(
    "writes formula-leading value %s as plain text",
    async (dangerous) => {
      const excel = new ReportExcelWriter(() => new Date("2026-08-01T00:00:00.000Z"));
      const artifact = await excel.write("Dashboard", datasetWith(dangerous));
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(artifact.bytes as unknown as ArrayBuffer);
      const cell = workbook.worksheets[0].getCell("A5");

      expect(cell.value).toBe(`'${dangerous}`);
      expect(cell.type).not.toBe(ExcelJS.ValueType.Formula);
    },
  );

  it.each([
    ["tab", "\t=1+1", "'\t=1+1"],
    ["carriage return", "\r=1+1", "'\n=1+1"],
    ["line feed", "\n=1+1", "'\n=1+1"],
    ["spaces", "  +cmd", "'  +cmd"],
    ["form feed", "\f@SUM(A1)", "'@SUM(A1)"],
    ["vertical tab", "\v-2+3", "'-2+3"],
  ])("writes a formula marker after leading %s as plain text", async (_caseName, dangerous, expectedRoundTrip) => {
    const excel = new ReportExcelWriter(() => new Date("2026-08-01T00:00:00.000Z"));
    const artifact = await excel.write("Dashboard", datasetWith(dangerous));
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(artifact.bytes as unknown as ArrayBuffer);
    const cell = workbook.worksheets[0].getCell("A5");

    expect(cell.value).toBe(expectedRoundTrip);
    expect(cell.type).not.toBe(ExcelJS.ValueType.Formula);
    expect(cell.hyperlink).toBeUndefined();
  });

  it.each([
    ["missing", {}],
    ["undefined", { value: undefined }],
    ["infinite", { value: Number.POSITIVE_INFINITY }],
  ])("rejects a %s cell before creating a workbook", async (_caseName, row) => {
    const excel = new ReportExcelWriter(() => new Date("2026-08-01T00:00:00.000Z"));

    await expect(excel.write("Dashboard", {
      columns: [{ key: "value", label: "Giá trị" }],
      rows: [row],
      dataQuality: completeDataQuality(1),
    } as unknown as IReportExportDataset)).rejects.toThrow("INVALID_REPORT_EXPORT_DATASET");
  });

  it("rejects an invalid runtime report type with a safe code", async () => {
    const excel = new ReportExcelWriter(() => new Date("2026-08-01T00:00:00.000Z"));

    await expect(excel.write("Other" as never, dataset)).rejects.toThrow("INVALID_REPORT_EXPORT_TYPE");
  });
});
