import { validateEffectivePeriod } from "@features/dynamicForms/services/policies/effectivePeriodPolicy";

describe("effectivePeriodPolicy", () => {
  it.each([
    ["2026-07-30T08:00:00.000Z", "2026-07-30T08:00:00.000Z"],
    ["2026-07-30T09:00:00.000Z", "2026-07-30T08:00:00.000Z"],
  ])("rejects an equal or reversed range", (effectiveFrom, effectiveTo) => {
    expect(validateEffectivePeriod(effectiveFrom, effectiveTo)).toContainEqual(
      expect.objectContaining({
        code: "INVALID_EFFECTIVE_PERIOD",
        severity: "blocking",
        fieldCode: "EffectiveTo",
      }),
    );
  });

  it.each([
    [undefined, undefined],
    ["2026-07-30T08:00:00.000Z", undefined],
    [undefined, "2026-07-30T09:00:00.000Z"],
    ["2026-07-30T08:00:00.000Z", "2026-07-30T09:00:00.000Z"],
  ])("accepts an open or strictly increasing period", (effectiveFrom, effectiveTo) => {
    expect(validateEffectivePeriod(effectiveFrom, effectiveTo)).toEqual([]);
  });
});
