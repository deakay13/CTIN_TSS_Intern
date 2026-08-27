export const CALENDAR_EXCEPTION_DAY_TYPES = [
  "Holiday",
  "SpecialWorkday",
] as const;

export type CalendarExceptionDayType =
  (typeof CALENDAR_EXCEPTION_DAY_TYPES)[number];

export const CALENDAR_EXCEPTION_STATUSES = [
  "Draft",
  "Published",
  "Archived",
] as const;

export type CalendarExceptionStatus =
  (typeof CALENDAR_EXCEPTION_STATUSES)[number];

/** A reusable holiday or compensatory workday from TSS_CalendarExceptions. */
export interface ICalendarException {
  id: number;
  code: string;
  name: string;
  dayType: CalendarExceptionDayType;
  /** Inclusive date-only range start. */
  date: string;
  /** Inclusive date-only range end. */
  endDate: string;
  status: CalendarExceptionStatus;
  description?: string;
}

export interface ICalendarExceptionRepository {
  getAll(): Promise<readonly ICalendarException[]>;
  save(exception: ICalendarException): Promise<ICalendarException>;
}
