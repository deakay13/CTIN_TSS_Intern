import type { IReportExportDataset } from "../../../../src/features/reporting/domain/models/ReportExport";
import ReportCsvWriter from "../../../../src/features/reporting/services/ReportCsvWriter";

const dataset: IReportExportDataset = {
  columns: [{ key: "value", label: "Giá trị" }],
  rows: [{ value: "a,\"b\"" }],
};

const datasetWith = (value: string): IReportExportDataset => ({
  columns: [{ key: "value", label: "Giá trị" }],
  rows: [{ value }],
});

const decodeCsv = (bytes: Uint8Array): string =>
  new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");

describe("ReportCsvWriter", () => {
  it("writes a BOM-prefixed CRLF CSV artifact with escaped scalar cells", async () => {
    const writer = new ReportCsvWriter(() => new Date("2026-08-01T00:00:00.000Z"));

    const artifact = await writer.write("Dashboard", dataset);

    expect(artifact).toEqual({
      fileName: "rep-dashboard-20260801.csv",
      mimeType: "text/csv;charset=utf-8",
      bytes: expect.any(Uint8Array),
    });
    expect(Array.from(artifact.bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(decodeCsv(artifact.bytes)).toBe('Giá trị\r\n"a,\"\"b\"\""');
  });

  it.each(["=1+1", "+cmd", "-2+3", "@SUM(A1)"])(
    "neutralizes spreadsheet formula value %s",
    async (dangerous) => {
      const writer = new ReportCsvWriter(() => new Date("2026-08-01T00:00:00.000Z"));

      const artifact = await writer.write("Dashboard", datasetWith(dangerous));

      expect(decodeCsv(artifact.bytes)).toContain(`'${dangerous}`);
    },
  );

  it.each([
    ["tab", "\t=1+1"],
    ["carriage return", "\r=1+1"],
    ["line feed", "\n=1+1"],
    ["spaces", "  +cmd"],
    ["form feed", "\f@SUM(A1)"],
    ["vertical tab", "\v-2+3"],
  ])("neutralizes a formula marker after leading %s", async (_caseName, dangerous) => {
    const writer = new ReportCsvWriter(() => new Date("2026-08-01T00:00:00.000Z"));

    const artifact = await writer.write("Dashboard", datasetWith(dangerous));

    expect(decodeCsv(artifact.bytes)).toContain(`'${dangerous}`);
  });

  it.each([
    ["missing", {}],
    ["undefined", { value: undefined }],
    ["infinite", { value: Number.POSITIVE_INFINITY }],
  ])("rejects a %s cell instead of writing a non-scalar literal", async (_caseName, row) => {
    const writer = new ReportCsvWriter(() => new Date("2026-08-01T00:00:00.000Z"));

    await expect(writer.write("Dashboard", {
      columns: [{ key: "value", label: "Giá trị" }],
      rows: [row],
    } as unknown as IReportExportDataset)).rejects.toThrow("INVALID_REPORT_EXPORT_DATASET");
  });

  it("rejects an invalid runtime report type with a safe code", async () => {
    const writer = new ReportCsvWriter(() => new Date("2026-08-01T00:00:00.000Z"));

    await expect(writer.write("Other" as never, dataset)).rejects.toThrow("INVALID_REPORT_EXPORT_TYPE");
  });
});
