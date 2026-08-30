import type {
  IBusinessCalendar,
  IBusinessWorkingPeriod,
} from "../models/IBusinessCalendar";
import type { ISlaProjectionCalendar } from "../models/ITicketSla";
import {
  businessCalendarRangeEndDate,
  expandBusinessCalendarDateRange,
} from "../policies/BusinessCalendarDateRangePolicy";

const WEEKDAY_INDEX: Readonly<Record<string, number>> = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};

/** Converts persisted weekly periods and exception days into the SLA clock port. */
export const createSlaProjectionCalendar = (
  calendar: Pick<IBusinessCalendar, "workingPeriods" | "holidays" | "specialWorkdays"> | undefined,
): ISlaProjectionCalendar | undefined => {
  if (!calendar) return undefined;
  if (!calendar.workingPeriods.length) {
    return undefined;
  }

  const periodsByWeekday = new Map<number, IBusinessWorkingPeriod[]>();
  calendar.workingPeriods.forEach((period) => {
    const weekday = WEEKDAY_INDEX[period.weekday];
    if (weekday === undefined) throw new Error("Business-hours SLA calendar has an invalid weekday.");
    const periods = periodsByWeekday.get(weekday) || [];
    periods.push({ ...period });
    periodsByWeekday.set(weekday, periods);
  });
  periodsByWeekday.forEach((periods) => {
    periods.sort((left, right) =>
      left.startMinuteOfDay - right.startMinuteOfDay ||
      left.endMinuteOfDay - right.endMinuteOfDay);
    periods.forEach((period, index) => {
      if (!Number.isInteger(period.startMinuteOfDay) ||
        !Number.isInteger(period.endMinuteOfDay) ||
        period.startMinuteOfDay < 0 ||
        period.endMinuteOfDay > 1440 ||
        period.startMinuteOfDay >= period.endMinuteOfDay) {
        throw new Error("Business-hours SLA calendar has an invalid working period.");
      }
      const previous = periods[index - 1];
      if (previous && previous.endMinuteOfDay > period.startMinuteOfDay) {
        throw new Error("Business-hours SLA calendar has overlapping working periods.");
      }
    });
  });

  const defaultPeriods = periodsByWeekday.get(WEEKDAY_INDEX.Monday) ||
    Array.from(periodsByWeekday.values())[0] || [];
  return new PersistedBusinessHoursCalendar(
    periodsByWeekday,
    defaultPeriods,
    expandCalendarExceptionDates(calendar.holidays),
    expandCalendarExceptionDates(calendar.specialWorkdays || []),
  );
};

const expandCalendarExceptionDates = (
  days: IBusinessCalendar["holidays"],
): string[] => days.reduce<string[]>((dates, day) => [
  ...dates,
  ...expandBusinessCalendarDateRange(
    day.date,
    businessCalendarRangeEndDate(day.date, day.endDate),
    day.name,
  ).map((entry) => entry.date),
], []);

const dateKey = (value: Date): string => [
  value.getFullYear(),
  String(value.getMonth() + 1).padStart(2, "0"),
  String(value.getDate()).padStart(2, "0"),
].join("-");

const atMinute = (value: Date, minute: number): Date => {
  const result = new Date(value);
  result.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
  return result;
};

class PersistedBusinessHoursCalendar {
  public readonly kind = "BusinessHours" as const;
  private readonly holidays: ReadonlySet<string>;
  private readonly specialWorkdays: ReadonlySet<string>;

  public constructor(
    private readonly periodsByWeekday: ReadonlyMap<number, readonly IBusinessWorkingPeriod[]>,
    private readonly defaultPeriods: readonly IBusinessWorkingPeriod[],
    holidays: readonly string[],
    specialWorkdays: readonly string[],
  ) {
    this.holidays = new Set(holidays.map((value) => value.slice(0, 10)));
    this.specialWorkdays = new Set(specialWorkdays.map((value) => value.slice(0, 10)));
  }

  public addWorkingMinutes(startAt: Date, minutes: number): Date {
    if (minutes < 0) throw new Error("SLA working minutes cannot be negative.");
    let remaining = minutes;
    let cursor = this.moveToWorkingTime(startAt);
    while (remaining > 0) {
      const period = this.periodAt(cursor);
      if (!period) {
        cursor = this.moveToWorkingTime(this.nextDay(cursor));
        continue;
      }
      const periodEnd = atMinute(cursor, period.endMinuteOfDay);
      const available = Math.floor((periodEnd.getTime() - cursor.getTime()) / 60000);
      if (remaining <= available) return new Date(cursor.getTime() + remaining * 60000);
      remaining -= available;
      cursor = this.moveToWorkingTime(periodEnd);
    }
    return cursor;
  }

  public getWorkingMinutesBetween(startAt: Date, endAt: Date): number {
    if (endAt <= startAt) return 0;
    let total = 0;
    let day = atMinute(startAt, 0);
    while (day <= endAt) {
      this.periodsForDate(day).forEach((period) => {
        const periodStart = atMinute(day, period.startMinuteOfDay);
        const periodEnd = atMinute(day, period.endMinuteOfDay);
        const from = startAt > periodStart ? startAt : periodStart;
        const to = endAt < periodEnd ? endAt : periodEnd;
        if (to > from) total += Math.floor((to.getTime() - from.getTime()) / 60000);
      });
      day = this.nextDay(day);
    }
    return total;
  }

  private periodsForDate(value: Date): readonly IBusinessWorkingPeriod[] {
    const key = dateKey(value);
    if (this.holidays.has(key)) return [];
    const configured = this.periodsByWeekday.get(value.getDay());
    if (this.specialWorkdays.has(key)) return configured || this.defaultPeriods;
    return configured || [];
  }

  private periodAt(value: Date): IBusinessWorkingPeriod | undefined {
    const minute = this.minuteOfDay(value);
    return this.periodsForDate(value).find((period) =>
      minute >= period.startMinuteOfDay && minute < period.endMinuteOfDay);
  }

  private moveToWorkingTime(value: Date): Date {
    let cursor = new Date(value);
    for (let guard = 0; guard < 10000; guard += 1) {
      const minute = this.minuteOfDay(cursor);
      const periods = this.periodsForDate(cursor);
      const next = periods.find((period) => minute < period.endMinuteOfDay);
      if (next) {
        return minute < next.startMinuteOfDay
          ? atMinute(cursor, next.startMinuteOfDay)
          : cursor;
      }
      cursor = this.nextDay(cursor);
    }
    throw new Error("Unable to find the next working period in the configured calendar.");
  }

  private minuteOfDay(value: Date): number {
    return value.getHours() * 60 + value.getMinutes();
  }

  private nextDay(value: Date): Date {
    const result = new Date(value);
    result.setDate(result.getDate() + 1);
    return atMinute(result, 0);
  }
}

export default createSlaProjectionCalendar;
