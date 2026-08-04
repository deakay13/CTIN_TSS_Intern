import { REPORT_UNAVAILABLE_DISPLAY } from "../../../../src/features/reporting/components/phase2/ReportUnavailableDisplay";

describe("REPORT_UNAVAILABLE_DISPLAY", () => {
  it("uses an em dash as the REP unavailable-value display", () => {
    expect(REPORT_UNAVAILABLE_DISPLAY).toBe("—");
  });
});
