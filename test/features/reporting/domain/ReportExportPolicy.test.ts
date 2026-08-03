import type { IReportExportDataset } from "../../../../src/features/reporting/domain/models/ReportExport";
import ReportExportPolicy from "../../../../src/features/reporting/domain/policies/ReportExportPolicy";

const datasetWith = (value: string): IReportExportDataset => ({
  columns: [{ key: "value", label: "Giá trị" }],
  rows: [{ value }],
});

describe("ReportExportPolicy", () => {
  it.each(["=1+1", "+cmd", "-2+3", "@SUM(A1)"])(
    "neutralizes spreadsheet formula value %s",
    (dangerous) => {
      const policy = new ReportExportPolicy();

      expect(policy.project(datasetWith(dangerous)).rows).toEqual([{ value: `'${dangerous}` }]);
    },
  );

  it.each([
    ["tab", "\t=1+1"],
    ["carriage return", "\r=1+1"],
    ["line feed", "\n=1+1"],
    ["spaces before plus", "  +cmd"],
    ["form feed before at", "\f@SUM(A1)"],
    ["vertical tab before minus", "\v-2+3"],
  ])("neutralizes a formula marker after leading %s without removing input", (_caseName, dangerous) => {
    const policy = new ReportExportPolicy();

    expect(policy.project(datasetWith(dangerous)).rows).toEqual([{ value: `'${dangerous}` }]);
  });

  it("converts a null projected cell to an empty string", () => {
    const policy = new ReportExportPolicy();

    expect(policy.project({
      columns: [{ key: "value", label: "Giá trị" }],
      rows: [{ value: null }],
    }).rows).toEqual([{ value: "" }]);
  });

  it.each([
    ["a duplicate column key", { columns: [{ key: "value", label: "A" }, { key: "value", label: "B" }], rows: [] }],
    ["an empty column key", { columns: [{ key: "", label: "A" }], rows: [] }],
    ["a whitespace-only column key", { columns: [{ key: " \t ", label: "A" }], rows: [] }],
    ["an undeclared row key", { columns: [{ key: "value", label: "A" }], rows: [{ value: "ok", extra: "no" }] }],
    ["a missing declared cell", { columns: [{ key: "value", label: "A" }], rows: [{}] }],
    ["an undefined declared cell", { columns: [{ key: "value", label: "A" }], rows: [{ value: undefined }] }],
    ["a non-finite number", { columns: [{ key: "value", label: "A" }], rows: [{ value: Number.NaN }] }],
    ["positive infinity", { columns: [{ key: "value", label: "A" }], rows: [{ value: Number.POSITIVE_INFINITY }] }],
    ["an object cell", { columns: [{ key: "value", label: "A" }], rows: [{ value: { nested: true } }] }],
    ["a function cell", { columns: [{ key: "value", label: "A" }], rows: [{ value: () => "no" }] }],
  ])("rejects %s before an artifact can be written", (_caseName, dataset) => {
    const policy = new ReportExportPolicy();

    expect(() => policy.project(dataset as unknown as IReportExportDataset)).toThrow("INVALID_REPORT_EXPORT_DATASET");
  });

  it("projects finite numbers and booleans in declared column order", () => {
    const policy = new ReportExportPolicy();

    expect(policy.project({
      columns: [{ key: "enabled", label: "Enabled" }, { key: "count", label: "Count" }],
      rows: [{ count: 12.5, enabled: true }],
    }).rows).toEqual([{ enabled: true, count: 12.5 }]);
  });
});
