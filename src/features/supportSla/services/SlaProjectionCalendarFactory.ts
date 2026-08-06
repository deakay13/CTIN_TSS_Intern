import type { IBusinessCalendar } from "../models/IBusinessCalendar";
import type { ISlaProjectionCalendar } from "../models/ITicketSla";

const WEEKDAY_INDEX: Readonly<Record<string, number>> = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};

/** Converts the persisted calendar shape into the calculator port used by SLA commands. */
export const createSlaProjectionCalendar = (
  calendar: IBusinessCalendar | undefined,
): ISlaProjectionCalendar | undefined => {
  if (!calendar) return undefined;
  if (!calendar.workingPeriods.length) {
    throw new Error("Business-hours SLA calendar has no working periods.");
  }
  const reference = calendar.workingPeriods[0];
  if (calendar.workingPeriods.some((period) =>
    period.startMinuteOfDay !== reference.startMinuteOfDay ||
    period.endMinuteOfDay !== reference.endMinuteOfDay,
  )) {
    throw new Error("Business-hours SLA calendar requires a uniform daily schedule.");
  }
  const weekdays = calendar.workingPeriods.map((period) => WEEKDAY_INDEX[period.weekday]);
  if (weekdays.some((day) => day === undefined)) {
    throw new Error("Business-hours SLA calendar has an invalid weekday.");
  }
  return new PersistedBusinessHoursCalendar(
    weekdays,
    reference.startMinuteOfDay,
    reference.endMinuteOfDay,
    calendar.holidays.map((holiday) => holiday.date),
    (calendar.specialWorkdays || []).map((holiday) => holiday.date),
  );
};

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
  private readonly weekdays: ReadonlySet<number>;
  private readonly holidays: ReadonlySet<string>;
  private readonly specialWorkdays: ReadonlySet<string>;

  public constructor(
    weekdays: readonly number[],
    private readonly startMinute: number,
    private readonly endMinute: number,
    holidays: readonly string[],
    specialWorkdays: readonly string[],
  ) {
    this.weekdays = new Set(weekdays);
    this.holidays = new Set(holidays);
    this.specialWorkdays = new Set(specialWorkdays);
  }

  public addWorkingMinutes(startAt: Date, minutes: number): Date {
    if (minutes < 0) throw new Error("SLA working minutes cannot be negative.");
    let remaining = minutes;
    let cursor = this.moveToWorkingTime(startAt);
    while (remaining > 0) {
      const endOfDay = atMinute(cursor, this.endMinute);
      const available = Math.floor((endOfDay.getTime() - cursor.getTime()) / 60000);
      if (remaining <= available) return new Date(cursor.getTime() + remaining * 60000);
      remaining -= available;
      cursor = this.moveToWorkingTime(this.nextDay(cursor));
    }
    return cursor;
  }

  public getWorkingMinutesBetween(startAt: Date, endAt: Date): number {
    if (endAt <= startAt) return 0;
    let total = 0;
    let day = atMinute(startAt, 0);
    while (day <= endAt) {
      if (this.isWorkingDay(day)) {
        const dayStart = atMinute(day, this.startMinute);
        const dayEnd = atMinute(day, this.endMinute);
        const from = startAt > dayStart ? startAt : dayStart;
        const to = endAt < dayEnd ? endAt : dayEnd;
        if (to > from) total += Math.floor((to.getTime() - from.getTime()) / 60000);
      }
      day = this.nextDay(day);
    }
    return total;
  }

  private isWorkingDay(value: Date): boolean {
    const key = dateKey(value);
    return this.specialWorkdays.has(key) ||
      (this.weekdays.has(value.getDay()) && !this.holidays.has(key));
  }

  private moveToWorkingTime(value: Date): Date {
    let cursor = new Date(value);
    while (true) {
      if (this.isWorkingDay(cursor) && this.minuteOfDay(cursor) < this.startMinute) {
        return atMinute(cursor, this.startMinute);
      }
      if (this.isWorkingDay(cursor) && this.minuteOfDay(cursor) < this.endMinute) return cursor;
      cursor = this.nextDay(cursor);
    }
  }

  private minuteOfDay(value: Date): number {
    return value.getHours() * 60 + value.getMinutes();
  }

  private nextDay(value: Date): Date {
    const result = new Date(value);
    result.setDate(result.getDate() + 1);
    return atMinute(result, this.startMinute);
  }
}

export default createSlaProjectionCalendar;
