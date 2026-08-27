import {
  doSlaEffectivePeriodsOverlap,
  fromDateTimeLocalInput,
  isSlaEffectiveAt,
  normalizePersistedSlaInstant,
  toDateTimeLocalInput,
  validateSlaEffectivePeriod,
} from "@features/supportSla/services/SlaEffectivePeriodPolicy";

describe("SlaEffectivePeriodPolicy", () => {
  it("requires timezone-aware ISO instants for new writes", () => {
    expect(() => validateSlaEffectivePeriod("2026-08-01")).toThrow(
      "ISO 8601 có timezone",
    );
    expect(() => validateSlaEffectivePeriod("2026-08-01T08:00:00"))
      .toThrow("ISO 8601 có timezone");
  });

  it("normalizes offsets to UTC and requires end after start", () => {
    expect(validateSlaEffectivePeriod(
      "2026-08-01T08:00:00+07:00",
      "2026-08-01T09:30:00+07:00",
    )).toEqual({
      effectiveFrom: "2026-08-01T01:00:00.000Z",
      effectiveTo: "2026-08-01T02:30:00.000Z",
    });
    expect(() => validateSlaEffectivePeriod(
      "2026-08-01T08:00:00+07:00",
      "2026-08-01T08:00:00+07:00",
    )).toThrow("phải sau");
  });

  it("uses half-open boundaries", () => {
    const from = "2026-08-01T00:00:00.000Z";
    const to = "2026-08-02T00:00:00.000Z";

    expect(isSlaEffectiveAt(from, to, new Date(from))).toBe(true);
    expect(isSlaEffectiveAt(from, to, new Date(to))).toBe(false);
    expect(doSlaEffectivePeriodsOverlap(
      from,
      to,
      to,
      "2026-08-03T00:00:00.000Z",
    )).toBe(false);
    expect(doSlaEffectivePeriodsOverlap(
      from,
      to,
      "2026-08-01T12:00:00.000Z",
      undefined,
    )).toBe(true);
  });

  it("supports nullable EffectiveTo", () => {
    expect(validateSlaEffectivePeriod(
      "2026-08-01T00:00:00.000Z",
      undefined,
    )).toEqual({ effectiveFrom: "2026-08-01T00:00:00.000Z" });
    expect(isSlaEffectiveAt(
      "2026-08-01T00:00:00.000Z",
      undefined,
      new Date("2030-01-01T00:00:00.000Z"),
    )).toBe(true);
  });

  it("round-trips UTC values through a datetime-local input", () => {
    const instant = "2026-08-01T01:15:00.000Z";
    expect(fromDateTimeLocalInput(toDateTimeLocalInput(instant))).toBe(instant);
  });

  it("round-trips datetime-local values in the selected SLA calendar timezone", () => {
    const instant = "2026-08-01T01:15:00.000Z";
    expect(toDateTimeLocalInput(instant, "Asia/Ho_Chi_Minh")).toBe("2026-08-01T08:15");
    expect(fromDateTimeLocalInput("2026-08-01T08:15", "Asia/Ho_Chi_Minh")).toBe(instant);
  });

  it("accepts date-only values only for explicit legacy normalization", () => {
    expect(normalizePersistedSlaInstant(
      "2026-08-01",
      "EffectiveFrom",
    )).toBe("2026-08-01T00:00:00.000Z");
  });
});
