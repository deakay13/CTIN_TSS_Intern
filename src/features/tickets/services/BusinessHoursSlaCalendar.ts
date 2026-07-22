import type { IBusinessHoursSlaCalendar } from "../models/ISlaClock";

export interface IBusinessHoursSlaCalendarOptions {
  workingWeekdays: readonly number[];
  workdayStartsAtMinute: number;
  workdayEndsAtMinute: number;
  holidays?: readonly string[];
}

const MINUTES_PER_DAY = 24 * 60;

const toDateKey = (value: Date): string => [
  value.getFullYear(),
  String(value.getMonth() + 1).padStart(2, "0"),
  String(value.getDate()).padStart(2, "0"),
].join("-");

const withMinuteOfDay = (value: Date, minuteOfDay: number): Date => {
  const result = new Date(value);
  result.setHours(Math.floor(minuteOfDay / 60), minuteOfDay % 60, 0, 0);
  return result;
};

export default class BusinessHoursSlaCalendar implements IBusinessHoursSlaCalendar {
  public readonly kind = "BusinessHours" as const;

  private readonly workingWeekdays: ReadonlySet<number>;
  private readonly holidays: ReadonlySet<string>;

  public constructor(private readonly options: IBusinessHoursSlaCalendarOptions) {
    this.ensureConfiguration(options);
    this.workingWeekdays = new Set(options.workingWeekdays);
    this.holidays = new Set(options.holidays || []);
  }

  public addWorkingMinutes(startAt: Date, minutes: number): Date {
    if (minutes < 0) throw new Error("SLA working minutes cannot be negative.");

    let remainingMinutes = minutes;
    let cursor = this.moveToWorkingTime(startAt);
    while (remainingMinutes > 0) {
      const endOfWorkday = withMinuteOfDay(cursor, this.options.workdayEndsAtMinute);
      const availableMinutes = Math.floor((endOfWorkday.getTime() - cursor.getTime()) / 60000);
      if (remainingMinutes <= availableMinutes) {
        return new Date(cursor.getTime() + remainingMinutes * 60000);
      }

      remainingMinutes -= availableMinutes;
      cursor = this.moveToWorkingTime(this.nextDay(cursor));
    }

    return cursor;
  }

  public getWorkingMinutesBetween(startAt: Date, endAt: Date): number {
    if (endAt <= startAt) return 0;

    let totalMinutes = 0;
    let dayCursor = withMinuteOfDay(startAt, 0);
    while (dayCursor <= endAt) {
      if (this.isWorkingDay(dayCursor)) {
        const dayStart = withMinuteOfDay(dayCursor, this.options.workdayStartsAtMinute);
        const dayEnd = withMinuteOfDay(dayCursor, this.options.workdayEndsAtMinute);
        const intervalStart = startAt > dayStart ? startAt : dayStart;
        const intervalEnd = endAt < dayEnd ? endAt : dayEnd;
        if (intervalEnd > intervalStart) {
          totalMinutes += Math.floor((intervalEnd.getTime() - intervalStart.getTime()) / 60000);
        }
      }
      dayCursor = this.nextDay(dayCursor);
    }
    return totalMinutes;
  }

  private moveToWorkingTime(value: Date): Date {
    let cursor = new Date(value);
    while (true) {
      if (this.isWorkingDay(cursor) && this.getMinuteOfDay(cursor) < this.options.workdayStartsAtMinute) {
        return withMinuteOfDay(cursor, this.options.workdayStartsAtMinute);
      }
      if (this.isWorkingDay(cursor) && !this.isOutsideWorkday(cursor)) return cursor;
      cursor = this.nextDay(cursor);
    }
  }

  private isWorkingDay(value: Date): boolean {
    return this.workingWeekdays.has(value.getDay()) && !this.holidays.has(toDateKey(value));
  }

  private isOutsideWorkday(value: Date): boolean {
    return this.getMinuteOfDay(value) >= this.options.workdayEndsAtMinute;
  }

  private getMinuteOfDay(value: Date): number {
    return value.getHours() * 60 + value.getMinutes();
  }

  private nextDay(value: Date): Date {
    const result = new Date(value);
    result.setDate(result.getDate() + 1);
    return withMinuteOfDay(result, this.options.workdayStartsAtMinute);
  }

  private ensureConfiguration(options: IBusinessHoursSlaCalendarOptions): void {
    if (!options.workingWeekdays.length || options.workingWeekdays.some((day) => day < 0 || day > 6)) {
      throw new Error("SLA calendar must contain valid working weekdays.");
    }
    if (
      options.workdayStartsAtMinute < 0 ||
      options.workdayEndsAtMinute > MINUTES_PER_DAY ||
      options.workdayStartsAtMinute >= options.workdayEndsAtMinute
    ) {
      throw new Error("SLA calendar working hours are invalid.");
    }
  }
}
