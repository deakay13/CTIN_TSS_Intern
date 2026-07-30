import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_BUSINESS_CALENDARS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { IBusinessCalendar } from "../models/IBusinessCalendar";
import SlaResolverService from "../services/SlaResolverService";

type ICalendarItem = Record<string, string | number | boolean | undefined>;

/** Phase 03 SharePoint adapter for the verified calendar list baseline. */
export default class BusinessCalendarRepository extends ListRepository {
  public constructor(context: WebPartContext) { super(context, ENV_TSS_TARGET_SITE_URL); }

  public async getAll(): Promise<readonly IBusinessCalendar[]> {
    const items = await this.getAllItems<ICalendarItem>(this.listTitle(), { select: ["Id", "Title", "TimeZoneId"], orderBy: [{ field: "Title" }] });
    return items.map((item) => ({ id: Number(item.Id), code: String(item.Title), name: String(item.Title), timeZone: String(item.TimeZoneId), workingPeriods: [], holidays: [], isActive: true }));
  }

  public async save(calendar: IBusinessCalendar): Promise<IBusinessCalendar> {
    new SlaResolverService().validateCalendar(calendar);
    const values = { Title: calendar.code, TimeZoneId: calendar.timeZone };
    if (calendar.id > 0) await this.updateItem(this.listTitle(), calendar.id, values);
    else await this.addItem(this.listTitle(), values);
    return calendar;
  }

  private listTitle(): string { if (!ENV_TSS_BUSINESS_CALENDARS_LIST_TITLE) throw new Error("TSS_BUSINESS_CALENDARS_LIST_TITLE is not configured."); return ENV_TSS_BUSINESS_CALENDARS_LIST_TITLE; }
}
