import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_BUSINESS_CALENDAR_PERIODS_CALENDAR_LOOKUP_FIELD,
  ENV_TSS_BUSINESS_CALENDARS_LIST_TITLE,
  ENV_TSS_BUSINESS_CALENDAR_PERIODS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type {
  BusinessWeekday,
  IBusinessWorkingPeriod,
} from "../models/IBusinessCalendar";
import { resolveSharePointLookupInternalName } from "./SharePointLookupFieldResolver";

interface IPeriodLookup {
  Id?: number;
}

interface ICalendarPeriodItem {
  [field: string]: unknown;
  Id?: number;
  Title?: string;
  Weekday?: string;
  StartMinuteOfDay?: unknown;
  EndMinuteOfDay?: unknown;
  PeriodOrder?: unknown;
  PeriodKey?: string;
}

export interface IBusinessCalendarPeriodRecord extends IBusinessWorkingPeriod {
  calendarId: number;
}

const WEEKDAY_ORDER: Readonly<Record<BusinessWeekday, number>> = {
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
  Sunday: 7,
};

/** SharePoint adapter for the child rows that define a calendar's weekly hours. */
export default class BusinessCalendarPeriodRepository extends ListRepository {
  private calendarLookupFieldPromise?: Promise<string>;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAll(calendarId?: number): Promise<readonly IBusinessWorkingPeriod[]> {
    const records = await this.getAllRecords(calendarId);
    return records.map(({ calendarId: _calendarId, ...period }) => period);
  }

  public async getAllRecords(
    calendarId?: number,
  ): Promise<readonly IBusinessCalendarPeriodRecord[]> {
    const lookupField = await this.calendarLookupField();
    const items = await this.getAllItems<ICalendarPeriodItem>(this.listTitle(), {
      select: [
        "Id",
        "Title",
        `${lookupField}/Id`,
        "Weekday",
        "StartMinuteOfDay",
        "EndMinuteOfDay",
        "PeriodOrder",
        "PeriodKey",
      ],
      expand: [lookupField],
      filter: calendarId ? `${lookupField}Id eq ${calendarId}` : undefined,
      orderBy: [
        { field: "Weekday" },
        { field: "PeriodOrder" },
      ],
      top: 1000,
    });
    return items.map((item) => this.mapRecord(item, lookupField));
  }

  public async sync(
    calendarId: number,
    periods: readonly IBusinessWorkingPeriod[],
  ): Promise<void> {
    this.ensurePositiveId(calendarId);
    const lookupField = await this.calendarLookupField();
    const existing = await this.getItemsForCalendar(calendarId);
    const desired = this.normalize(periods).map((period) => ({
      period,
      key: this.periodKey(calendarId, period.weekday, period.periodOrder!),
    }));
    const desiredByKey = new Map(desired.map((item) => [item.key, item]));
    await Promise.all(existing.map(async (item) => {
      const key = item.PeriodKey?.trim();
      const match = (key && desiredByKey.get(key)) || this.findTupleMatch(item, desired);
      if (!match) {
        if (item.Id) await this.deleteItem(this.listTitle(), item.Id);
        return;
      }
      desiredByKey.delete(match.key);
      if (item.Id) {
        await this.updateItem(this.listTitle(), item.Id, this.toSharePointValues(
          calendarId,
          match.period,
          match.key,
          lookupField,
        ));
      }
    }));

    // Keep the lookup and the generated unique key in every newly created child row.
    await Promise.all(Array.from(desiredByKey.values()).map((item) =>
      this.addItem(this.listTitle(), this.toSharePointValues(
        calendarId,
        item.period,
        item.key,
        lookupField,
      ))));
  }

  private async getItemsForCalendar(calendarId: number): Promise<readonly ICalendarPeriodItem[]> {
    const lookupField = await this.calendarLookupField();
    return this.getAllItems<ICalendarPeriodItem>(this.listTitle(), {
      select: [
        "Id",
        "Title",
        `${lookupField}/Id`,
        "Weekday",
        "StartMinuteOfDay",
        "EndMinuteOfDay",
        "PeriodOrder",
        "PeriodKey",
      ],
      expand: [lookupField],
      filter: `${lookupField}Id eq ${calendarId}`,
      orderBy: [
        { field: "Weekday" },
        { field: "PeriodOrder" },
      ],
      top: 1000,
    });
  }

  private normalize(periods: readonly IBusinessWorkingPeriod[]): IBusinessWorkingPeriod[] {
    const grouped = new Map<BusinessWeekday, IBusinessWorkingPeriod[]>();
    periods.forEach((period) => {
      const weekday = this.toWeekday(period.weekday);
      if (!weekday) throw new Error("Business calendar period has an invalid weekday.");
      const list = grouped.get(weekday) || [];
      list.push({ ...period, weekday });
      grouped.set(weekday, list);
    });

    const result: IBusinessWorkingPeriod[] = [];
    Array.from(grouped.entries())
      .sort(([left], [right]) => WEEKDAY_ORDER[left] - WEEKDAY_ORDER[right])
      .forEach(([weekday, list]) => {
        list
          .sort((left, right) =>
            left.startMinuteOfDay - right.startMinuteOfDay ||
            left.endMinuteOfDay - right.endMinuteOfDay)
          .forEach((period, index) => {
            result.push({
              ...period,
              // PeriodOrder is a generated persistence field, not a value
              // entered by the calendar owner.
              periodOrder: index + 1,
            });
          });
      });
    return result;
  }

  private findTupleMatch(
    item: ICalendarPeriodItem,
    desired: readonly { period: IBusinessWorkingPeriod; key: string }[],
  ): { period: IBusinessWorkingPeriod; key: string } | undefined {
    const weekday = this.toWeekday(item.Weekday);
    const order = this.toInteger(item.PeriodOrder, "PeriodOrder");
    if (!weekday || !order) return undefined;
    return desired.find((candidate) =>
      candidate.period.weekday === weekday && candidate.period.periodOrder === order);
  }

  private toSharePointValues(
    calendarId: number,
    period: IBusinessWorkingPeriod,
    key: string,
    lookupField: string,
  ): Record<string, unknown> {
    const order = period.periodOrder!;
    const values: Record<string, unknown> = {
      Title: `${period.weekday} ${order}`,
      Weekday: period.weekday,
      StartMinuteOfDay: period.startMinuteOfDay,
      EndMinuteOfDay: period.endMinuteOfDay,
      PeriodOrder: order,
      PeriodKey: key,
    };
    values[`${lookupField}Id`] = calendarId;
    return values;
  }

  private mapRecord(
    item: ICalendarPeriodItem,
    lookupField: string,
  ): IBusinessCalendarPeriodRecord {
    const weekday = this.toWeekday(item.Weekday);
    if (!weekday) throw new Error("Business calendar period has an invalid Weekday.");
    const lookup = item[lookupField] as IPeriodLookup | undefined;
    const calendarId = lookup?.Id;
    if (!calendarId) throw new Error(`Business calendar period is missing ${lookupField}.`);
    return {
      calendarId,
      weekday,
      startMinuteOfDay: this.toInteger(item.StartMinuteOfDay, "StartMinuteOfDay"),
      endMinuteOfDay: this.toInteger(item.EndMinuteOfDay, "EndMinuteOfDay"),
      periodOrder: this.toInteger(item.PeriodOrder, "PeriodOrder"),
    };
  }

  private toWeekday(value: unknown): BusinessWeekday | undefined {
    return typeof value === "string" && value in WEEKDAY_ORDER
      ? value as BusinessWeekday
      : undefined;
  }

  private toInteger(value: unknown, field: string): number {
    const number = typeof value === "number" ? value : Number(value);
    if (!Number.isInteger(number)) throw new Error(`Business calendar period has invalid ${field}.`);
    return number;
  }

  private periodKey(calendarId: number, weekday: BusinessWeekday, order: number): string {
    return `${calendarId}|${weekday}|${order}`;
  }

  private ensurePositiveId(id: number): void {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error("Business calendar ID must be a positive integer.");
    }
  }

  private listTitle(): string {
    if (!ENV_TSS_BUSINESS_CALENDAR_PERIODS_LIST_TITLE) {
      throw new Error("TSS_BUSINESS_CALENDAR_PERIODS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_BUSINESS_CALENDAR_PERIODS_LIST_TITLE;
  }

  private calendarLookupField(): Promise<string> {
    if (!this.calendarLookupFieldPromise) {
      this.calendarLookupFieldPromise = resolveSharePointLookupInternalName({
        context: this.context,
        siteUrl: ENV_TSS_TARGET_SITE_URL,
        sourceListTitle: this.listTitle(),
        targetListTitle: ENV_TSS_BUSINESS_CALENDARS_LIST_TITLE,
        configuredInternalName: ENV_TSS_BUSINESS_CALENDAR_PERIODS_CALENDAR_LOOKUP_FIELD,
        displayNames: ["CalendarId", "Calendar", "BusinessCalendarId"],
      });
    }
    return this.calendarLookupFieldPromise;
  }
}
