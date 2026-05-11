/**
 * Week helper utilities.
 * Tuần làm việc: Thứ 2 → Thứ 6.
 * Đánh số tuần theo ISO 8601 (getISOWeek).
 */

export interface IWeekInfo {
  week: number;
  year: number;
}

export interface IWeekRange {
  start: Date;   // Monday
  end: Date;     // Friday
  label: string; // "Tuần 12 (17/03 – 21/03)"
}

/**
 * Get ISO week number and ISO Year for a given date.
 */
function getISOWeekAndYear(date: Date): { week: number; year: number } {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7; // Sunday = 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum); // Thursday of this week
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { week, year: d.getUTCFullYear() };
}

/**
 * Get ISO week number for a given date.
 * @deprecated Use getISOWeekAndYear instead to ensure year matches week accurately
 */
function getISOWeekNumber(date: Date): number {
  return getISOWeekAndYear(date).week;
}

/**
 * Get the current week and year dynamically aligned to ISO 8601.
 */
export function getCurrentWeek(): IWeekInfo {
  const now = new Date();
  return getISOWeekAndYear(now);
}

/**
 * Get Monday of a given ISO week.
 */
function getMondayOfWeek(week: number, year: number): Date {
  const jan4 = new Date(year, 0, 4);
  const dayOfWeek = jan4.getDay() || 7;
  const monday = new Date(jan4);
  monday.setDate(jan4.getDate() - dayOfWeek + 1 + (week - 1) * 7);
  return monday;
}

/**
 * Get the date range (Mon–Fri) and label for a given week.
 */
export function getWeekRange(week: number, year: number): IWeekRange {
  const monday = getMondayOfWeek(week, year);
  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);

  const fmt = (d: Date): string =>
    `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;

  return {
    start: monday,
    end: friday,
    label: `Tuần ${week} (${fmt(monday)} – ${fmt(friday)})`,
  };
}

/**
 * Get full label with year.
 */
export function getWeekLabel(week: number, year: number): string {
  const range = getWeekRange(week, year);
  return `${range.label}/${year}`;
}

/**
 * Navigate to previous or next week.
 */
export function navigateWeek(
  week: number,
  year: number,
  direction: "prev" | "next",
): IWeekInfo {
  if (direction === "prev") {
    if (week <= 1) {
      return { week: getMaxWeekOfYear(year - 1), year: year - 1 };
    }
    return { week: week - 1, year };
  }
  const maxWeek = getMaxWeekOfYear(year);
  if (week >= maxWeek) {
    return { week: 1, year: year + 1 };
  }
  return { week: week + 1, year };
}

/**
 * Get the max week number for a year (52 or 53).
 */
function getMaxWeekOfYear(year: number): number {
  const dec31 = new Date(year, 11, 31);
  const w = getISOWeekNumber(dec31);
  return w === 1 ? 52 : w;
}

/**
 * Get list of weeks for a year (for dropdown).
 */
export function getWeeksInYear(year: number, limitToCurrentWeek: boolean = false): { value: number; label: string }[] {
  let max = getMaxWeekOfYear(year);
  if (limitToCurrentWeek) {
    max = Math.min(max, getCurrentWeek().week);
  }
  const result = [];
  for (let w = 1; w <= max; w++) {
    const range = getWeekRange(w, year);
    result.push({ value: w, label: range.label });
  }
  return result;
}
