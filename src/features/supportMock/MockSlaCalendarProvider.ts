import type { ISlaPolicy } from "@features/supportCatalog";
import type { IBusinessCalendar, ISlaProjectionCalendar } from "@features/supportSla";
import BusinessHoursSlaCalendar from "@features/tickets/services/BusinessHoursSlaCalendar";

const WEEKDAY_INDEX: Record<string, number> = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};

const alwaysOnCalendar: ISlaProjectionCalendar = { kind: "AlwaysOn" };

export default class MockSlaCalendarProvider {
  public constructor(private readonly calendars: readonly IBusinessCalendar[]) {}

  public getForPolicy(policy: ISlaPolicy): ISlaProjectionCalendar {
    if (policy.calendarType === "AlwaysOn") return alwaysOnCalendar;
    if (!policy.businessCalendarId) throw new Error("Business-hours SLA policy has no business calendar.");

    const calendar = this.calendars.find(
      (candidate) => candidate.id === policy.businessCalendarId && candidate.isActive,
    );
    if (!calendar) throw new Error("Business-hours SLA calendar is unavailable.");
    if (calendar.workingPeriods.length === 0) throw new Error("Business-hours SLA calendar has no working periods.");

    const referencePeriod = calendar.workingPeriods[0];
    if (calendar.workingPeriods.some((period) =>
      period.startMinuteOfDay !== referencePeriod.startMinuteOfDay ||
      period.endMinuteOfDay !== referencePeriod.endMinuteOfDay,
    )) {
      throw new Error("Mock business-hours SLA calendar requires a uniform daily schedule.");
    }

    return new BusinessHoursSlaCalendar({
      workingWeekdays: calendar.workingPeriods.map((period) => WEEKDAY_INDEX[period.weekday]),
      workdayStartsAtMinute: referencePeriod.startMinuteOfDay,
      workdayEndsAtMinute: referencePeriod.endMinuteOfDay,
      holidays: calendar.holidays.map((holiday) => holiday.date),
    });
  }
}
