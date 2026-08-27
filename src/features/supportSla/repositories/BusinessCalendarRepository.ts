import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_BUSINESS_CALENDAR_DAYS_LIST_TITLE,
  ENV_TSS_BUSINESS_CALENDARS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type {
  BusinessCalendarStatus,
  IBusinessCalendar,
  IBusinessCalendarHoliday,
  IBusinessCalendarRepository,
} from "../models/IBusinessCalendar";
import type {
  CalendarExceptionDayType,
  ICalendarException,
} from "../models/ICalendarException";
import {
  areBusinessCalendarDatesConsecutive,
  businessCalendarRangeEndDate,
  validateBusinessCalendarDateRange,
} from "../policies/BusinessCalendarDateRangePolicy";
import SlaResolverService from "../services/SlaResolverService";
import BusinessCalendarPeriodRepository, {
  type IBusinessCalendarPeriodRecord,
} from "./BusinessCalendarPeriodRepository";

interface ICalendarItem {
  Id?: number;
  Title?: string;
  CalendarCode?: string;
  CalendarName?: string;
  TimeZoneId?: string;
  Status?: unknown;
}

interface ICalendarLookup {
  Id: number;
}

interface ICalendarExceptionLookup {
  Id?: number;
  ExceptionCode?: string;
  ExceptionName?: string;
  DayType?: unknown;
  Date?: string;
  EndDate?: string;
  Status?: unknown;
  Description?: string;
}

interface ICalendarDayItem {
  Id?: number;
  Title?: string;
  CalendarId?: ICalendarLookup;
  ExceptionId?: ICalendarExceptionLookup;
  Date?: string;
  EndDate?: string;
  DayType?: unknown;
  CalendarDateKey?: string;
}

const dateKey = (value: string): string => value.slice(0, 10);

const choiceText = (value: unknown): string => {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    return value.map(choiceText).find((item) => !!item) || "";
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return choiceText(
      record.Value ??
      record.value ??
      record.Label ??
      record.label ??
      record.Title ??
      record.results,
    );
  }
  return "";
};

/** SharePoint adapter for SLA Business Calendars and their child rows. */
export default class BusinessCalendarRepository
  extends ListRepository
  implements IBusinessCalendarRepository {
  private readonly periodRepository: BusinessCalendarPeriodRepository;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.periodRepository = new BusinessCalendarPeriodRepository(context);
  }

  public async getAll(): Promise<readonly IBusinessCalendar[]> {
    const [items, days, periods] = await Promise.all([
      this.getAllItems<ICalendarItem>(this.listTitle(), {
        select: ["Id", "Title", "CalendarCode", "CalendarName", "TimeZoneId", "Status"],
        orderBy: [{ field: "CalendarCode" }],
        top: 500,
      }),
      this.getCalendarDays(),
      this.periodRepository.getAllRecords(),
    ]);
    return items.reduce<IBusinessCalendar[]>((calendars, item) => {
      try {
        calendars.push(this.map(item, days, periods));
      } catch (caught) {
        // Keep other SLA definitions available while exposing valid rows for repair.
        console.warn("Ignoring invalid Business Calendar item.", {
          id: item.Id,
          title: item.Title,
          calendarCode: item.CalendarCode,
          error: caught,
        });
      }
      return calendars;
    }, []);
  }

  public async getById(id: number): Promise<IBusinessCalendar | undefined> {
    this.ensurePositiveId(id);
    const [item, days, periods] = await Promise.all([
      this.getItemById<ICalendarItem>(this.listTitle(), id, {
        select: ["Id", "Title", "CalendarCode", "CalendarName", "TimeZoneId", "Status"],
      }),
      this.getCalendarDays(id),
      this.periodRepository.getAllRecords(id),
    ]);
    return item ? this.map(item, days, periods) : undefined;
  }

  public async save(calendar: IBusinessCalendar): Promise<IBusinessCalendar> {
    const status = this.resolveStatus(calendar);
    const candidate: IBusinessCalendar = {
      ...calendar,
      code: calendar.code.trim().toUpperCase(),
      name: calendar.name.trim(),
      timeZone: calendar.timeZone.trim(),
      status,
      isActive: status === "Published",
    };
    new SlaResolverService().validateCalendar(candidate);
    const values = {
      // Title is retained only because SharePoint commonly requires it. It is
      // never read as the business code by this adapter.
      Title: candidate.name,
      CalendarCode: candidate.code,
      CalendarName: candidate.name,
      TimeZoneId: candidate.timeZone,
      Status: candidate.status,
    };
    const id = candidate.id > 0
      ? candidate.id
      : (await this.addItem<{ Id?: number }>(this.listTitle(), values)).Id;
    if (!id) throw new Error("SharePoint did not return the created business calendar ID.");
    if (candidate.id > 0) await this.updateItem(this.listTitle(), id, values);
    await Promise.all([
      this.syncCalendarDays(id, candidate),
      this.periodRepository.sync(id, candidate.workingPeriods),
    ]);
    if (candidate.exceptions !== undefined) {
      const hydrated = await this.getById(id);
      if (hydrated) return hydrated;
    }
    return this.cloneCalendar({ ...candidate, id });
  }

  private map(
    item: ICalendarItem,
    days: readonly ICalendarDayItem[],
    periods: readonly IBusinessCalendarPeriodRecord[],
  ): IBusinessCalendar {
    if (!item.Id) throw new Error("Business calendar item is missing Id.");
    const code = item.CalendarCode?.trim() || "";
    // Title is a display fallback for legacy/incomplete rows only. It is never
    // copied into code because CalendarCode is the business key.
    const name = item.CalendarName?.trim() || item.Title?.trim() || "";
    const timeZone = item.TimeZoneId?.trim() || "";
    const status = this.parseStatus(item.Status);
    if (!code || !item.CalendarName?.trim() || !timeZone) {
      console.warn("Business calendar is incomplete and needs repair.", {
        id: item.Id,
        code,
        name,
        timeZone,
        status,
      });
    }
    const scopedDays = days.filter((day) => day.CalendarId?.Id === item.Id);
    const assignedExceptions = scopedDays
      .map((day) => this.mapException(day))
      .filter((exception): exception is ICalendarException => !!exception);
    const legacyDays = scopedDays.filter((day) => !day.ExceptionId?.Id);
    const holidayEntries = [
      ...legacyDays
        .filter((day) => this.parseDayType(day.DayType) === "Holiday")
        .map((day) => this.mapHoliday(day)),
      ...assignedExceptions
        .filter((exception) => exception.dayType === "Holiday")
        .map((exception) => this.toHoliday(exception)),
    ];
    const specialWorkdayEntries = [
      ...legacyDays
        .filter((day) => this.parseDayType(day.DayType) === "SpecialWorkday")
        .map((day) => this.mapHoliday(day)),
      ...assignedExceptions
        .filter((exception) => exception.dayType === "SpecialWorkday")
        .map((exception) => this.toHoliday(exception)),
    ];
    return {
      id: item.Id,
      code,
      name,
      timeZone,
      workingPeriods: periods
        .filter((period) => period.calendarId === item.Id)
        .map((period) => ({ ...period })),
      // An empty exception collection is meaningful for a new catalog-backed
      // calendar. Legacy rows without ExceptionId use undefined so an old
      // caller can still be migrated without being silently rewritten.
      exceptions: assignedExceptions.length || scopedDays.length === 0
        ? assignedExceptions.map((exception) => ({ ...exception }))
        : undefined,
      holidays: this.collapseCalendarDayRanges(holidayEntries),
      specialWorkdays: this.collapseCalendarDayRanges(specialWorkdayEntries),
      status,
      isActive: status === "Published",
    };
  }

  private async getCalendarDays(calendarId?: number): Promise<readonly ICalendarDayItem[]> {
    const lookupField = "CalendarId";
    return this.getAllItems<ICalendarDayItem>(this.calendarDaysListTitle(), {
      select: [
        "Id",
        "Title",
        `${lookupField}/Id`,
        // The live SharePoint lookup accepts its ID projection, but rejects
        // custom target fields such as ExceptionId/DayType with HTTP 400.
        // The bridge's required legacy fields remain the read projection for
        // date, type and display data.
        "ExceptionId/Id",
        "Date",
        "EndDate",
        "DayType",
        "CalendarDateKey",
      ],
      expand: [lookupField, "ExceptionId"],
      filter: calendarId ? `${lookupField}Id eq ${calendarId}` : undefined,
      orderBy: [{ field: "Date" }],
      top: 1000,
    });
  }

  private async syncCalendarDays(
    calendarId: number,
    calendar: IBusinessCalendar,
  ): Promise<void> {
    if (calendar.exceptions !== undefined) {
      await this.syncSelectedCalendarExceptions(calendarId, calendar.exceptions);
      return;
    }
    await this.syncLegacyCalendarDays(
      calendarId,
      calendar.holidays,
      calendar.specialWorkdays || [],
    );
  }

  private async syncSelectedCalendarExceptions(
    calendarId: number,
    exceptions: readonly ICalendarException[],
  ): Promise<void> {
    const existing = await this.getCalendarDays(calendarId);
    const desired = new Map<number, ICalendarException>();
    exceptions
      .filter((exception) => Number.isInteger(exception.id) && exception.id > 0)
      .forEach((exception) => desired.set(exception.id, exception));

    await Promise.all(existing.map(async (day) => {
      const exceptionId = day.ExceptionId?.Id;
      // Keep pre-catalog rows intact until the migration has linked them to a
      // TSS_CalendarExceptions item. This prevents an edit from deleting data.
      if (!exceptionId) return;
      const requested = desired.get(exceptionId);
      if (!requested) {
        if (day.Id) await this.deleteItem(this.calendarDaysListTitle(), day.Id);
        return;
      }
      desired.delete(exceptionId);
      if (day.Id) {
        await this.updateItem(
          this.calendarDaysListTitle(),
          day.Id,
          this.assignmentValues(calendarId, requested),
        );
      }
    }));

    await Promise.all(Array.from(desired.values()).map((exception) =>
      this.addItem(this.calendarDaysListTitle(), this.assignmentValues(calendarId, exception))));
  }

  private assignmentValues(
    calendarId: number,
    exception: ICalendarException,
  ): Record<string, unknown> {
    const date = dateKey(exception.date);
    const endDate = dateKey(businessCalendarRangeEndDate(exception.date, exception.endDate));
    return {
      // The legacy required fields remain synchronized for SharePoint schema compatibility.
      Title: exception.name,
      CalendarIdId: calendarId,
      ExceptionIdId: exception.id,
      Date: date,
      EndDate: endDate,
      DayType: exception.dayType,
      CalendarDateKey: `${calendarId}|${date}`,
      CalendarExceptionKey: `${calendarId}|${exception.id}`,
    };
  }

  private async syncLegacyCalendarDays(
    calendarId: number,
    holidays: readonly IBusinessCalendarHoliday[],
    specialWorkdays: readonly IBusinessCalendarHoliday[],
  ): Promise<void> {
    const existing = await this.getCalendarDays(calendarId);
    const desired = new Map<string, {
      holiday: IBusinessCalendarHoliday;
      dayType: "Holiday" | "SpecialWorkday";
    }>();
    holidays.forEach((holiday) => desired.set(dateKey(holiday.date), {
      holiday,
      dayType: "Holiday",
    }));
    specialWorkdays.forEach((holiday) => desired.set(dateKey(holiday.date), {
      holiday,
      dayType: "SpecialWorkday",
    }));

    await Promise.all(existing.map(async (day) => {
      const date = this.dateOnly(day.Date);
      const requested = desired.get(dateKey(date));
      if (!requested) {
        if (day.Id) await this.deleteItem(this.calendarDaysListTitle(), day.Id);
        return;
      }
      desired.delete(dateKey(date));
      if (day.Id) {
        await this.updateItem(this.calendarDaysListTitle(), day.Id, {
          Title: requested.holiday.name,
          CalendarIdId: calendarId,
          Date: dateKey(requested.holiday.date),
          EndDate: dateKey(businessCalendarRangeEndDate(requested.holiday.date, requested.holiday.endDate)),
          DayType: requested.dayType,
          CalendarDateKey: `${calendarId}|${dateKey(requested.holiday.date)}`,
        });
      }
    }));

    await Promise.all(Array.from(desired.values()).map(({ holiday, dayType }) =>
      this.addItem(this.calendarDaysListTitle(), {
        Title: holiday.name,
        CalendarIdId: calendarId,
        Date: dateKey(holiday.date),
        EndDate: dateKey(businessCalendarRangeEndDate(holiday.date, holiday.endDate)),
        DayType: dayType,
        CalendarDateKey: `${calendarId}|${dateKey(holiday.date)}`,
      })));
  }

  private mapHoliday(day: ICalendarDayItem): IBusinessCalendarHoliday {
    const date = this.dateOnly(day.Date);
    if (!date) throw new Error("Business calendar holiday is missing Date.");
    const endDate = this.dateOnly(day.EndDate) || date;
    if (validateBusinessCalendarDateRange(date, endDate)) {
      throw new Error("Business calendar holiday has an invalid Date/EndDate range.");
    }
    return endDate === date
      ? { date, name: day.Title?.trim() || date }
      : { date, endDate, name: day.Title?.trim() || date };
  }

  private mapException(day: ICalendarDayItem): ICalendarException | undefined {
    const lookup = day.ExceptionId;
    const id = lookup?.Id;
    if (!id) return undefined;
    const date = this.dateOnly(lookup.Date) || this.dateOnly(day.Date);
    const endDate = this.dateOnly(lookup.EndDate) || this.dateOnly(day.EndDate) || date;
    const name = lookup.ExceptionName?.trim() || day.Title?.trim() || date;
    const code = lookup.ExceptionCode?.trim() || `EXCEPTION-${id}`;
    if (!date || !endDate) return undefined;
    const dayType = this.parseDayType(lookup.DayType || day.DayType);
    const status = this.parseExceptionStatus(lookup.Status);
    if (validateBusinessCalendarDateRange(date, endDate)) return undefined;
    return {
      id,
      code,
      name,
      dayType,
      date,
      endDate,
      status,
      description: lookup.Description,
    };
  }

  private toHoliday(exception: ICalendarException): IBusinessCalendarHoliday {
    return exception.endDate === exception.date
      ? { date: exception.date, name: exception.name }
      : { date: exception.date, endDate: exception.endDate, name: exception.name };
  }

  private collapseCalendarDayRanges(
    days: readonly IBusinessCalendarHoliday[],
  ): IBusinessCalendarHoliday[] {
    const ranges: IBusinessCalendarHoliday[] = [];
    days
      .slice()
      .sort((left, right) => left.date.localeCompare(right.date))
      .forEach((day) => {
        const previous = ranges[ranges.length - 1];
        if (previous && previous.name === day.name && areBusinessCalendarDatesConsecutive(
          businessCalendarRangeEndDate(previous.date, previous.endDate),
          day.date,
        )) {
          ranges[ranges.length - 1] = {
            ...previous,
            endDate: businessCalendarRangeEndDate(day.date, day.endDate),
          };
          return;
        }
        ranges.push({ ...day });
      });

    return ranges.map((day) => {
      const endDate = businessCalendarRangeEndDate(day.date, day.endDate);
      return endDate === day.date
        ? { date: day.date, name: day.name }
        : { ...day, endDate };
    });
  }

  private dateOnly(value: string | undefined): string {
    return value?.slice(0, 10) || "";
  }

  private cloneCalendar(calendar: IBusinessCalendar): IBusinessCalendar {
    return {
      ...calendar,
      workingPeriods: calendar.workingPeriods.map((period) => ({ ...period })),
      holidays: calendar.holidays.map((holiday) => ({ ...holiday })),
      specialWorkdays: (calendar.specialWorkdays || []).map((holiday) => ({ ...holiday })),
      exceptions: calendar.exceptions?.map((exception) => ({ ...exception })),
    };
  }

  private parseDayType(value: unknown): CalendarExceptionDayType {
    const text = choiceText(value);
    if (text === "Holiday" || text === "SpecialWorkday") return text;
    return "Holiday";
  }

  private parseExceptionStatus(value: unknown): "Draft" | "Published" | "Archived" {
    const text = choiceText(value);
    if (text === "Published" || text === "Archived") return text;
    return "Draft";
  }

  private resolveStatus(calendar: IBusinessCalendar): BusinessCalendarStatus {
    return calendar.status || (calendar.isActive ? "Published" : "Draft");
  }

  private parseStatus(value: unknown): BusinessCalendarStatus {
    const text = choiceText(value);
    if (!text) return "Draft";
    switch (text.toLowerCase()) {
      case "draft":
        return "Draft";
      case "published":
        return "Published";
      case "archived":
        return "Archived";
      default:
        throw new Error(`Business calendar has invalid Status '${text}'.`);
    }
  }

  private ensurePositiveId(id: number): void {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error("Business calendar ID must be a positive integer.");
    }
  }

  private listTitle(): string {
    if (!ENV_TSS_BUSINESS_CALENDARS_LIST_TITLE) {
      throw new Error("TSS_BUSINESS_CALENDARS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_BUSINESS_CALENDARS_LIST_TITLE;
  }

  private calendarDaysListTitle(): string {
    if (!ENV_TSS_BUSINESS_CALENDAR_DAYS_LIST_TITLE) {
      throw new Error("TSS_BUSINESS_CALENDAR_DAYS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_BUSINESS_CALENDAR_DAYS_LIST_TITLE;
  }
}
