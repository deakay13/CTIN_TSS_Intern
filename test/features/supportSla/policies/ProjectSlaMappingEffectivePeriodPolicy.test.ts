import {
  getProjectSlaEffectiveEndDate,
  getProjectSlaEffectiveStartDate,
} from "@features/supportSla/policies/ProjectSlaMappingEffectivePeriodPolicy";

describe("ProjectSlaMappingEffectivePeriodPolicy", () => {
  it("caps an open-ended mapping at the project's service end date", () => {
    expect(getProjectSlaEffectiveEndDate(
      { effectiveTo: undefined },
      { serviceEndDate: "2026-08-29" },
    )).toBe("2026-08-29");
  });

  it("keeps the earlier end date when both boundaries exist", () => {
    expect(getProjectSlaEffectiveEndDate(
      { effectiveTo: "2026-08-20" },
      { serviceEndDate: "2026-08-29" },
    )).toBe("2026-08-20");
    expect(getProjectSlaEffectiveEndDate(
      { effectiveTo: "2026-09-10" },
      { serviceEndDate: "2026-08-29" },
    )).toBe("2026-08-29");
  });

  it("treats the persisted open-ended sentinel as no mapping boundary", () => {
    expect(getProjectSlaEffectiveEndDate(
      { effectiveTo: "9999-12-31" },
    )).toBeUndefined();
  });

  it("uses the later of mapping and project start dates", () => {
    expect(getProjectSlaEffectiveStartDate(
      { effectiveFrom: "2026-08-01" },
      { serviceStartDate: "2026-08-05" },
    )).toBe("2026-08-05");
  });
});
