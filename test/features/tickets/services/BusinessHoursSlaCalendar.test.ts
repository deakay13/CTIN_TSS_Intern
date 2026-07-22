import { BusinessHoursSlaCalendar } from "@features/tickets";

describe("BusinessHoursSlaCalendar", () => {
  it("carries SLA time across non-working hours and configured holidays", () => {
    const calendar = new BusinessHoursSlaCalendar({
      workingWeekdays: [1, 2, 3, 4, 5],
      workdayStartsAtMinute: 8 * 60,
      workdayEndsAtMinute: 17 * 60,
      holidays: ["2026-07-21"],
    });

    const deadline = calendar.addWorkingMinutes(new Date(2026, 6, 20, 16, 30), 120);

    expect(deadline).toEqual(new Date(2026, 6, 22, 9, 30));
  });
});
