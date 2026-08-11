import type { ISlaPolicy } from "@features/supportSla";
import {
  createSlaProjectionCalendar,
  type IBusinessCalendar,
  type ISlaProjectionCalendar,
} from "@features/supportSla";

const alwaysOnCalendar: ISlaProjectionCalendar = { kind: "AlwaysOn" };

export default class MockSlaCalendarProvider {
  public constructor(private readonly calendars: readonly IBusinessCalendar[]) {}

  public getForPolicy(policy: ISlaPolicy): ISlaProjectionCalendar {
    if (policy.calendarType === "AlwaysOn") return alwaysOnCalendar;
    if (!policy.businessCalendarId) throw new Error("Business-hours SLA policy has no business calendar.");

    const calendar = this.calendars.find(
      (candidate) => candidate.id === policy.businessCalendarId &&
        (candidate.status ? candidate.status === "Published" : candidate.isActive),
    );
    if (!calendar) throw new Error("Business-hours SLA calendar is unavailable.");
    const projection = createSlaProjectionCalendar(calendar);
    if (!projection) throw new Error("Business-hours SLA calendar is unavailable.");
    return projection;
  }
}
