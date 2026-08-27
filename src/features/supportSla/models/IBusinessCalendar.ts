import type { ICalendarException } from "./ICalendarException";

export const BUSINESS_WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export type BusinessWeekday = (typeof BUSINESS_WEEKDAYS)[number];

export const BUSINESS_CALENDAR_STATUSES = [
  "Draft",
  "Published",
  "Archived",
] as const;

export type BusinessCalendarStatus = (typeof BUSINESS_CALENDAR_STATUSES)[number];

export interface IBusinessWorkingPeriod {
  weekday: BusinessWeekday;
  startMinuteOfDay: number;
  endMinuteOfDay: number;
  /** Stable order within a weekday; SharePoint persists this as PeriodOrder. */
  periodOrder?: number;
}

export interface IBusinessCalendarHoliday {
  /** Inclusive start date persisted in the SharePoint Date column. */
  date: string;
  /** Inclusive end date persisted in the SharePoint EndDate column. */
  endDate?: string;
  name: string;
}

export interface IBusinessCalendar {
  id: number;
  code: string;
  name: string;
  timeZone: string;
  workingPeriods: readonly IBusinessWorkingPeriod[];
  holidays: readonly IBusinessCalendarHoliday[];
  /** Reusable exceptions selected from TSS_CalendarExceptions. */
  exceptions?: readonly ICalendarException[];
  /** Dates marked SpecialWorkday in TSS_BusinessCalendarDays. */
  specialWorkdays?: readonly IBusinessCalendarHoliday[];
  /** Draft/Published/Archived from TSS_BusinessCalendars.Status. */
  status: BusinessCalendarStatus;
  /** Compatibility flag for existing mock/runtime consumers. */
  isActive: boolean;
}

export interface IBusinessCalendarRepository {
  getAll(): Promise<readonly IBusinessCalendar[]>;
  getById(id: number): Promise<IBusinessCalendar | undefined>;
  save(calendar: IBusinessCalendar): Promise<IBusinessCalendar>;
}
