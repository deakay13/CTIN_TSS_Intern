function roundTo(value: number, fractionDigits: number): number {
  const factor = 10 ** fractionDigits;
  return Math.round(value * factor) / factor;
}

export const EFFORT_DAY_MIN = 0.5;
export const EFFORT_DAY_MAX = 7;
export const EFFORT_DAY_STEP = 0.5;

export function formatDaysValue(days: number | null | undefined, fractionDigits = 1): string {
  return roundTo(days || 0, fractionDigits).toFixed(fractionDigits);
}

export function formatEffortDays(
  days: number | null | undefined,
  fractionDigits = 1,
): string {
  return formatDaysValue(days, fractionDigits);
}

export function formatEffortWithDayUnit(
  days: number | null | undefined,
  fractionDigits = 1,
): string {
  return `${formatEffortDays(days, fractionDigits)} ngày`;
}
