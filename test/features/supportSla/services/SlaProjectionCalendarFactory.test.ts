import { createSlaProjectionCalendar } from "@features/supportSla/services/SlaProjectionCalendarFactory";
import type { IBusinessCalendar } from "@features/supportSla/models/IBusinessCalendar";

const calendar: IBusinessCalendar = {
  id: 1,
  code: "VN-OFFICE",
  name: "Vietnam office",
  timeZone: "Asia/Ho_Chi_Minh",
  workingPeriods: [
    { weekday: "Monday", startMinuteOfDay: 480, endMinuteOfDay: 720 },
    { weekday: "Monday", startMinuteOfDay: 780, endMinuteOfDay: 1020 },
    { weekday: "Tuesday", startMinuteOfDay: 480, endMinuteOfDay: 720 },
    { weekday: "Tuesday", startMinuteOfDay: 780, endMinuteOfDay: 1020 },
    { weekday: "Wednesday", startMinuteOfDay: 480, endMinuteOfDay: 720 },
    { weekday: "Wednesday", startMinuteOfDay: 780, endMinuteOfDay: 1020 },
  ],
  holidays: [{ date: "2026-07-21", name: "Holiday" }],
  specialWorkdays: [{ date: "2026-07-25", name: "Saturday make-up" }],
  status: "Published",
  isActive: true,
};

describe("SlaProjectionCalendarFactory", () => {
  it("returns no projection when a calendar has not been configured with periods", () => {
    expect(createSlaProjectionCalendar({
      ...calendar,
      workingPeriods: [],
    })).toBeUndefined();
  });

  it("carries time across multiple periods on one weekday", () => {
    const projection = createSlaProjectionCalendar(calendar);
    if (!projection || projection.kind !== "BusinessHours") throw new Error("Expected BusinessHours calendar.");

    expect(projection.addWorkingMinutes(new Date(2026, 6, 20, 11, 30), 120))
      .toEqual(new Date(2026, 6, 20, 14, 30));
    expect(projection.getWorkingMinutesBetween(
      new Date(2026, 6, 20, 11, 30),
      new Date(2026, 6, 20, 14, 30),
    )).toBe(120);
  });

  it("skips holidays and uses the default profile for a weekend make-up day", () => {
    const projection = createSlaProjectionCalendar(calendar);
    if (!projection || projection.kind !== "BusinessHours") throw new Error("Expected BusinessHours calendar.");

    expect(projection.addWorkingMinutes(new Date(2026, 6, 21, 11, 30), 60))
      .toEqual(new Date(2026, 6, 22, 9, 0));
    expect(projection.addWorkingMinutes(new Date(2026, 6, 25, 9, 0), 60))
      .toEqual(new Date(2026, 6, 25, 10, 0));
  });

  it("skips every date in a persisted holiday range", () => {
    const projection = createSlaProjectionCalendar({
      ...calendar,
      holidays: [{ date: "2026-07-20", endDate: "2026-07-21", name: "Holiday range" }],
    });
    if (!projection || projection.kind !== "BusinessHours") throw new Error("Expected BusinessHours calendar.");

    expect(projection.addWorkingMinutes(new Date(2026, 6, 20, 11, 30), 60))
      .toEqual(new Date(2026, 6, 22, 9, 0));
  });
});
