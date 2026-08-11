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

interface ICalendarDayItem {
  Id?: number;
  Title?: string;
  CalendarId?: ICalendarLookup;
  Date?: string;
  DayType?: "Holiday" | "SpecialWorkday";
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
      this.syncCalendarDays(id, candidate.holidays, candidate.specialWorkdays || []),
      this.periodRepository.sync(id, candidate.workingPeriods),
    ]);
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
    return {
      id: item.Id,
      code,
      name,
      timeZone,
      workingPeriods: periods
        .filter((period) => period.calendarId === item.Id)
        .map((period) => ({ ...period })),
      holidays: days
        .filter((day) => day.DayType === "Holiday" && day.CalendarId?.Id === item.Id)
        .map((day) => this.mapHoliday(day)),
      specialWorkdays: days
        .filter((day) => day.DayType === "SpecialWorkday" && day.CalendarId?.Id === item.Id)
        .map((day) => this.mapHoliday(day)),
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
        "Date",
        "DayType",
        "CalendarDateKey",
      ],
      expand: [lookupField],
      filter: calendarId ? `${lookupField}Id eq ${calendarId}` : undefined,
      orderBy: [{ field: "Date" }],
      top: 1000,
    });
  }

  private async syncCalendarDays(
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
        DayType: dayType,
        CalendarDateKey: `${calendarId}|${dateKey(holiday.date)}`,
      })));
  }

  private mapHoliday(day: ICalendarDayItem): IBusinessCalendarHoliday {
    const date = this.dateOnly(day.Date);
    if (!date) throw new Error("Business calendar holiday is missing Date.");
    return { date, name: day.Title?.trim() || date };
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
    };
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
