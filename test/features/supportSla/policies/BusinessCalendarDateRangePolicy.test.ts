import {
  businessCalendarDateRangesOverlap,
  businessCalendarRangeEndDate,
  expandBusinessCalendarDateRange,
  validateBusinessCalendarDateRange,
} from "@features/supportSla/policies/BusinessCalendarDateRangePolicy";

describe("BusinessCalendarDateRangePolicy", () => {
  it("expands an inclusive date range across month boundaries", () => {
    expect(expandBusinessCalendarDateRange("2026-08-31", "2026-09-02", "Quốc khánh"))
      .toEqual([
        { date: "2026-08-31", name: "Quốc khánh" },
        { date: "2026-09-01", name: "Quốc khánh" },
        { date: "2026-09-02", name: "Quốc khánh" },
      ]);
  });

  it.each([
    ["", "2026-09-02", "required"],
    ["2026-09-02", "", "required"],
    ["2026-02-30", "2026-03-02", "invalid"],
    ["2026-09-03", "2026-09-02", "reversed"],
  ] as const)("validates %s to %s as %s", (startDate, endDate, error) => {
    expect(validateBusinessCalendarDateRange(startDate, endDate)).toBe(error);
  });

  it("rejects an invalid range before expanding it", () => {
    expect(() => expandBusinessCalendarDateRange("2026-09-03", "2026-09-02", "Ngày nghỉ"))
      .toThrow("Business calendar date range is invalid");
  });

  it("treats a legacy row without EndDate as a one-day range", () => {
    expect(businessCalendarRangeEndDate("2026-09-02")).toBe("2026-09-02");
    expect(businessCalendarDateRangesOverlap("2026-09-02", undefined, "2026-09-02", undefined)).toBe(true);
    expect(businessCalendarDateRangesOverlap("2026-09-02", undefined, "2026-09-03", undefined)).toBe(false);
  });

  it("uses inclusive boundaries when checking range overlap", () => {
    expect(businessCalendarDateRangesOverlap(
      "2026-09-01",
      "2026-09-03",
      "2026-09-03",
      "2026-09-05",
    )).toBe(true);
    expect(businessCalendarDateRangesOverlap(
      "2026-09-01",
      "2026-09-02",
      "2026-09-03",
      "2026-09-05",
    )).toBe(false);
  });
});
