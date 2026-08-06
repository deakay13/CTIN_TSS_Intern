import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_BUSINESS_CALENDAR_DAYS_LIST_TITLE,
  ENV_TSS_BUSINESS_CALENDARS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type {
  IBusinessCalendar,
  IBusinessCalendarHoliday,
  IBusinessCalendarRepository,
  IBusinessWorkingPeriod,
} from "../models/IBusinessCalendar";
import SlaResolverService from "../services/SlaResolverService";

interface ICalendarItem {
  Id?: number;
  Title?: string;
  TimeZoneId?: string;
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
}

const DEFAULT_WORKING_PERIODS: readonly IBusinessWorkingPeriod[] = [
  { weekday: "Monday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
  { weekday: "Tuesday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
  { weekday: "Wednesday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
  { weekday: "Thursday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
  { weekday: "Friday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
];

const dateKey = (value: string): string => value.slice(0, 10);

/** Phase 03 SharePoint adapter for the verified calendar list baseline. */
export default class BusinessCalendarRepository
  extends ListRepository
  implements IBusinessCalendarRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAll(): Promise<readonly IBusinessCalendar[]> {
    const [items, days] = await Promise.all([
      this.getAllItems<ICalendarItem>(this.listTitle(), {
        select: ["Id", "Title", "TimeZoneId"],
        orderBy: [{ field: "Title" }],
        top: 200,
      }),
      this.getCalendarDays(),
    ]);
    return items.reduce<IBusinessCalendar[]>((calendars, item) => {
      try {
        calendars.push(this.map(item, days));
      } catch (caught) {
        // An item without its SharePoint identity cannot be edited safely.
        // Keep the remaining SLA catalog available instead of failing load.
        console.warn("Ignoring invalid Business Calendar item.", {
          id: item.Id,
          title: item.Title,
          timeZoneId: item.TimeZoneId,
          error: caught,
        });
      }
      return calendars;
    }, []);
  }

  public async getById(id: number): Promise<IBusinessCalendar | undefined> {
    this.ensurePositiveId(id);
    const [item, days] = await Promise.all([
      this.getItemById<ICalendarItem>(this.listTitle(), id, {
        select: ["Id", "Title", "TimeZoneId"],
      }),
      this.getCalendarDays(id),
    ]);
    return item ? this.map(item, days) : undefined;
  }

  public async save(calendar: IBusinessCalendar): Promise<IBusinessCalendar> {
    new SlaResolverService().validateCalendar(calendar);
    const values = {
      Title: calendar.code,
      TimeZoneId: calendar.timeZone,
    };
    if (calendar.id > 0) {
      await this.updateItem(this.listTitle(), calendar.id, values);
      await this.syncCalendarDays(calendar.id, calendar.holidays, calendar.specialWorkdays || []);
      return this.cloneCalendar(calendar);
    }
    const created = await this.addItem<{ Id?: number }>(this.listTitle(), values);
    if (!created.Id) throw new Error("SharePoint did not return the created business calendar ID.");
    await this.syncCalendarDays(created.Id, calendar.holidays, calendar.specialWorkdays || []);
    return this.cloneCalendar({ ...calendar, id: created.Id });
  }

  private map(
    item: ICalendarItem,
    days: readonly ICalendarDayItem[],
  ): IBusinessCalendar {
    if (!item.Id || !item.Title?.trim()) {
      throw new Error("Business calendar item is missing Id or Title.");
    }
    const timeZone = item.TimeZoneId?.trim() || "";
    return {
      id: item.Id,
      code: item.Title,
      name: item.Title,
      timeZone,
      workingPeriods: DEFAULT_WORKING_PERIODS.map((period) => ({ ...period })),
      holidays: days
        .filter((day) =>
          day.DayType === "Holiday" && day.CalendarId?.Id === item.Id)
        .map((day) => this.mapHoliday(day)),
      specialWorkdays: days
        .filter((day) =>
          day.DayType === "SpecialWorkday" && day.CalendarId?.Id === item.Id)
        .map((day) => this.mapHoliday(day)),
      // A missing timezone is a recoverable SharePoint data issue. Show this
      // calendar in its own section for edit, but never expose it as an SLA
      // Definition lookup option until the owner completes TimeZoneId.
      isActive: !!timeZone,
    };
  }

  private async getCalendarDays(
    calendarId?: number,
  ): Promise<readonly ICalendarDayItem[]> {
    const lookupField = "CalendarId";
    return this.getAllItems<ICalendarDayItem>(this.calendarDaysListTitle(), {
      select: [
        "Id",
        "Title",
        `${lookupField}/Id`,
        "Date",
        "DayType",
      ],
      expand: [lookupField],
      filter: calendarId ? `${lookupField}Id eq ${calendarId}` : undefined,
      orderBy: [{ field: "Date" }],
      top: 500,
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
      desired.delete(date);
      if (day.Id) {
        await this.updateItem(this.calendarDaysListTitle(), day.Id, {
          Title: requested.holiday.name,
          CalendarIdId: calendarId,
          Date: requested.holiday.date,
          DayType: requested.dayType,
        });
      }
    }));

    await Promise.all(Array.from(desired.values()).map(({ holiday, dayType }) =>
      this.addItem(this.calendarDaysListTitle(), {
        Title: holiday.name,
        CalendarIdId: calendarId,
        Date: holiday.date,
        DayType: dayType,
      })));
  }

  private mapHoliday(day: ICalendarDayItem): IBusinessCalendarHoliday {
    const date = this.dateOnly(day.Date);
    if (!date) throw new Error("Business calendar holiday is missing Date.");
    return {
      date,
      name: day.Title?.trim() || date,
    };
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
      throw new Error(
        "TSS_BUSINESS_CALENDAR_DAYS_LIST_TITLE is not configured.",
      );
    }
    return ENV_TSS_BUSINESS_CALENDAR_DAYS_LIST_TITLE;
  }
}
