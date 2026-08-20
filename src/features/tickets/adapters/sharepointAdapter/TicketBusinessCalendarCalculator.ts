export interface IWorkingPeriod {
  readonly weekday: number;
  readonly startMinuteOfDay: number;
  readonly endMinuteOfDay: number;
}

export interface IWorkingCalendar {
  readonly timeZone: string;
  readonly holidays: ReadonlySet<string>;
  readonly specialWorkdays: ReadonlySet<string>;
  readonly periods: readonly IWorkingPeriod[];
  readonly defaultPeriods: readonly IWorkingPeriod[];
}

interface ILocalParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly minuteOfDay: number;
  readonly weekday: number;
}

const localParts = (date: Date, timeZone: string): ILocalParts => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(date);
  const value = (type: string): number => Number(parts.find((part) => part.type === type)?.value);
  const year = value("year");
  const month = value("month");
  const day = value("day");
  const hour = value("hour") % 24;
  const minute = value("minute");
  return { year, month, day, hour, minute, minuteOfDay: hour * 60 + minute, weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() };
};

const localToUtc = (local: ILocalParts, timeZone: string): Date => {
  let candidate = new Date(Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute));
  const target = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
  for (let index = 0; index < 3; index += 1) {
    const actual = localParts(candidate, timeZone);
    const actualAsUtc = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute);
    candidate = new Date(candidate.getTime() + target - actualAsUtc);
  }
  return candidate;
};

const moveWallMinutes = (date: Date, timeZone: string, minutes: number): Date => {
  const local = localParts(date, timeZone);
  const wall = new Date(Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute + minutes));
  return localToUtc({ ...localParts(wall, "UTC"), minuteOfDay: wall.getUTCHours() * 60 + wall.getUTCMinutes(), weekday: wall.getUTCDay() }, timeZone);
};

const dateKey = (local: ILocalParts): string =>
  `${local.year}-${String(local.month).padStart(2, "0")}-${String(local.day).padStart(2, "0")}`;

const periodsForDate = (local: ILocalParts, calendar: IWorkingCalendar): readonly IWorkingPeriod[] => {
  const key = dateKey(local);
  if (calendar.holidays.has(key)) return [];
  const configured = calendar.periods.filter((period) => period.weekday === local.weekday);
  return calendar.specialWorkdays.has(key) ? (configured.length ? configured : calendar.defaultPeriods) : configured;
};

export const addBusinessMinutes = (start: Date, minutes: number, calendar: IWorkingCalendar): Date => {
  if (minutes < 0) throw new Error("SLA minutes cannot be negative.");
  let cursor = new Date(start.getTime());
  let remaining = minutes;
  for (let guard = 0; remaining > 0 && guard < 10000; guard += 1) {
    const local = localParts(cursor, calendar.timeZone);
    const period = periodsForDate(local, calendar).find((candidate) => local.minuteOfDay < candidate.endMinuteOfDay);
    if (!period) { cursor = moveWallMinutes(cursor, calendar.timeZone, 1440 - local.minuteOfDay); continue; }
    if (local.minuteOfDay < period.startMinuteOfDay) {
      cursor = localToUtc({ ...local, hour: Math.floor(period.startMinuteOfDay / 60), minute: period.startMinuteOfDay % 60, minuteOfDay: period.startMinuteOfDay }, calendar.timeZone);
      continue;
    }
    const consumed = Math.min(remaining, period.endMinuteOfDay - local.minuteOfDay);
    cursor = moveWallMinutes(cursor, calendar.timeZone, consumed);
    remaining -= consumed;
  }
  if (remaining > 0) throw new Error("Unable to calculate SLA deadline from the configured business calendar.");
  return cursor;
};

export const businessMinutesBetween = (start: Date, end: Date, calendar: IWorkingCalendar): number => {
  if (end.getTime() <= start.getTime()) return 0;
  let cursor = new Date(start.getTime());
  let totalMilliseconds = 0;
  for (let guard = 0; cursor.getTime() < end.getTime() && guard < 10000; guard += 1) {
    const local = localParts(cursor, calendar.timeZone);
    const period = periodsForDate(local, calendar).find((candidate) => local.minuteOfDay < candidate.endMinuteOfDay);
    if (!period) { cursor = moveWallMinutes(cursor, calendar.timeZone, 1440 - local.minuteOfDay); continue; }
    if (local.minuteOfDay < period.startMinuteOfDay) {
      cursor = localToUtc({ ...local, hour: Math.floor(period.startMinuteOfDay / 60), minute: period.startMinuteOfDay % 60, minuteOfDay: period.startMinuteOfDay }, calendar.timeZone);
      continue;
    }
    const availableMilliseconds = Math.min(
      (period.endMinuteOfDay - local.minuteOfDay) * 60000,
      end.getTime() - cursor.getTime(),
    );
    if (availableMilliseconds <= 0) break;
    totalMilliseconds += availableMilliseconds;
    cursor = new Date(cursor.getTime() + availableMilliseconds);
  }
  return Math.floor(totalMilliseconds / 60000);
};

export const toWorkingPeriod = (weekdayValue: unknown, startValue: unknown, endValue: unknown, calendarId: number): IWorkingPeriod => {
  const weekdays: Readonly<Record<string, number>> = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };
  if (typeof weekdayValue !== "string" || weekdays[weekdayValue] === undefined) throw new Error(`Business Calendar has invalid Weekday '${String(weekdayValue)}'.`);
  const startMinuteOfDay = Number(startValue);
  const endMinuteOfDay = Number(endValue);
  if (!Number.isInteger(startMinuteOfDay) || !Number.isInteger(endMinuteOfDay)) throw new Error(`SLA configuration is missing Business Calendar #${calendarId} working period.`);
  if (startMinuteOfDay < 0 || endMinuteOfDay > 1440 || startMinuteOfDay >= endMinuteOfDay) throw new Error(`Business Calendar #${calendarId} has an invalid working period.`);
  return { weekday: weekdays[weekdayValue], startMinuteOfDay, endMinuteOfDay };
};

export const assertWorkingPeriodsDoNotOverlap = (periods: readonly IWorkingPeriod[], calendarId: number): void => {
  const byWeekday = new Map<number, IWorkingPeriod[]>();
  periods.forEach((period) => { const list = byWeekday.get(period.weekday) || []; list.push(period); byWeekday.set(period.weekday, list); });
  byWeekday.forEach((list) => {
    list.sort((left, right) => left.startMinuteOfDay - right.startMinuteOfDay);
    list.forEach((period, index) => {
      if (index > 0 && list[index - 1].endMinuteOfDay > period.startMinuteOfDay) throw new Error(`Business Calendar #${calendarId} has overlapping working periods.`);
    });
  });
};
