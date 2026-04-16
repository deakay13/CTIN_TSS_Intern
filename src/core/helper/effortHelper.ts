const HOURS_PER_WORKDAY = 8;

function roundTo(value: number, fractionDigits: number): number {
  const factor = 10 ** fractionDigits;
  return Math.round(value * factor) / factor;
}

export const EFFORT_DAY_MIN = 0.5;
export const EFFORT_DAY_MAX = 7;
export const EFFORT_DAY_STEP = 0.5;

export const EFFORT_HOUR_MIN = EFFORT_DAY_MIN * HOURS_PER_WORKDAY;
export const EFFORT_HOUR_MAX = EFFORT_DAY_MAX * HOURS_PER_WORKDAY;

export function hoursToDays(hours: number | null | undefined): number {
  return (hours || 0) / HOURS_PER_WORKDAY;
}

export function daysToHours(days: number | null | undefined): number {
  return (days || 0) * HOURS_PER_WORKDAY;
}

export function formatDaysValue(days: number | null | undefined, fractionDigits = 1): string {
  return roundTo(days || 0, fractionDigits).toFixed(fractionDigits);
}

export function formatEffortDaysFromHours(
  hours: number | null | undefined,
  fractionDigits = 1,
): string {
  return formatDaysValue(hoursToDays(hours), fractionDigits);
}

export function formatEffortWithDayUnitFromHours(
  hours: number | null | undefined,
  fractionDigits = 1,
): string {
  return `${formatEffortDaysFromHours(hours, fractionDigits)} ngày`;
}
