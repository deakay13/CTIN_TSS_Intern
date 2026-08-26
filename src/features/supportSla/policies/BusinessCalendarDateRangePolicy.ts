import type { IBusinessCalendarHoliday } from "../models/IBusinessCalendar";

export type BusinessCalendarDateRangeError = "required" | "invalid" | "reversed";

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const parseDateOnly = (value: string): Date | undefined => {
  const match = DATE_ONLY_PATTERN.exec(value.trim());
  if (!match) return undefined;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? date
    : undefined;
};

const formatDateOnly = (value: Date): string =>
  `${String(value.getUTCFullYear()).padStart(4, "0")}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;

export const businessCalendarRangeEndDate = (
  startDate: string,
  endDate?: string,
): string => endDate?.trim() || startDate.trim();

export const validateBusinessCalendarDateRange = (
  startDate: string,
  endDate: string,
): BusinessCalendarDateRangeError | undefined => {
  if (!startDate.trim() || !endDate.trim()) return "required";

  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  if (!start || !end) return "invalid";
  if (start.getTime() > end.getTime()) return "reversed";
  return undefined;
};

export const businessCalendarDateRangesOverlap = (
  leftStartDate: string,
  leftEndDate: string | undefined,
  rightStartDate: string,
  rightEndDate: string | undefined,
): boolean => {
  const leftStart = parseDateOnly(leftStartDate);
  const leftEnd = parseDateOnly(businessCalendarRangeEndDate(leftStartDate, leftEndDate));
  const rightStart = parseDateOnly(rightStartDate);
  const rightEnd = parseDateOnly(businessCalendarRangeEndDate(rightStartDate, rightEndDate));
  if (!leftStart || !leftEnd || !rightStart || !rightEnd) return false;
  return leftStart.getTime() <= rightEnd.getTime() &&
    rightStart.getTime() <= leftEnd.getTime();
};

export const areBusinessCalendarDatesConsecutive = (
  leftDate: string,
  rightDate: string,
): boolean => {
  const left = parseDateOnly(leftDate);
  const right = parseDateOnly(rightDate);
  if (!left || !right) return false;
  left.setUTCDate(left.getUTCDate() + 1);
  return formatDateOnly(left) === rightDate.trim();
};

export const expandBusinessCalendarDateRange = (
  startDate: string,
  endDate: string,
  name: string,
): IBusinessCalendarHoliday[] => {
  const error = validateBusinessCalendarDateRange(startDate, endDate);
  if (error) throw new Error(`Business calendar date range is invalid: ${error}.`);

  const start = parseDateOnly(startDate)!;
  const end = parseDateOnly(endDate)!;
  const entries: IBusinessCalendarHoliday[] = [];
  for (const cursor = new Date(start.getTime()); cursor.getTime() <= end.getTime(); cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    entries.push({ date: formatDateOnly(cursor), name: name.trim() });
  }
  return entries;
};
