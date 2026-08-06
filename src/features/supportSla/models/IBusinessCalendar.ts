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

export interface IBusinessWorkingPeriod {
  weekday: BusinessWeekday;
  startMinuteOfDay: number;
  endMinuteOfDay: number;
}

export interface IBusinessCalendarHoliday {
  date: string;
  name: string;
}

export interface IBusinessCalendar {
  id: number;
  code: string;
  name: string;
  timeZone: string;
  workingPeriods: readonly IBusinessWorkingPeriod[];
  holidays: readonly IBusinessCalendarHoliday[];
  /** Dates marked SpecialWorkday in TSS_BusinessCalendarDays. */
  specialWorkdays?: readonly IBusinessCalendarHoliday[];
  isActive: boolean;
}

export interface IBusinessCalendarRepository {
  getAll(): Promise<readonly IBusinessCalendar[]>;
  getById(id: number): Promise<IBusinessCalendar | undefined>;
  save(calendar: IBusinessCalendar): Promise<IBusinessCalendar>;
}
