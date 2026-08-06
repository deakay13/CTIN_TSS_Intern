import { parseReportExportSynchronousRowLimit } from "../../../../src/features/reporting/services/ReportExportLimitParser";

describe("parseReportExportSynchronousRowLimit", () => {
  it("accepts the configured production limit", () => {
    expect(parseReportExportSynchronousRowLimit("1000")).toBe(1000);
  });

  it.each([undefined, "", "rows", "1000.5", "0", "-1", "5000", "9000"])(
    "disables export for an invalid limit %j",
    (value) => {
      expect(parseReportExportSynchronousRowLimit(value)).toBeUndefined();
    },
  );
});
