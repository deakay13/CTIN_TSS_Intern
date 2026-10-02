import { detectActivePreset, getCustomPeriodLabel } from "../../../../src/features/reporting/helpers/reportDatePresets";

describe("report date preset recognition", () => {
  it("labels the default rolling period without mislabeling a historical range", () => {
    const range = { fromInclusive: "2026-09-02T17:00:00.000Z",
      toExclusive: "2026-10-02T02:52:00.000Z", timeZone: "Asia/Ho_Chi_Minh" as const };
    expect(getCustomPeriodLabel(range, new Date(range.toExclusive))).toBe("30 ngày gần nhất");
    expect(getCustomPeriodLabel(range, new Date("2026-10-03T02:52:00.000Z"))).toBe("Khoảng ngày tùy chọn");
  });
  it.each([
    ["2026-07-31T17:00:00.000Z", "thisMonth"],
    ["2026-06-30T17:00:00.000Z", "thisQuarter"],
  ])("retains %s after a slow calculation", (fromInclusive, expected) => {
    expect(detectActivePreset({
      fromInclusive,
      toExclusive: "2026-08-12T10:00:00.000Z",
      timeZone: "Asia/Ho_Chi_Minh",
    }, new Date("2026-08-12T10:05:00.000Z"))).toBe(expected);
  });

  it("does not label an arbitrary earlier cutoff as the current month", () => {
    expect(detectActivePreset({
      fromInclusive: "2026-07-31T17:00:00.000Z",
      toExclusive: "2026-08-05T10:00:00.000Z",
      timeZone: "Asia/Ho_Chi_Minh",
    }, new Date("2026-08-12T10:05:00.000Z"))).toBe("custom");
  });
});
