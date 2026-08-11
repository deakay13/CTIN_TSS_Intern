import type { ISlaPolicy } from "@features/supportSla";
import type { IBusinessCalendar } from "@features/supportSla";

import MockSlaCalendarProvider from "@features/supportMock/MockSlaCalendarProvider";

const calendar: IBusinessCalendar = {
  id: 1,
  code: "VN-OFFICE",
  name: "Giờ hành chính",
  timeZone: "Asia/Ho_Chi_Minh",
  workingPeriods: [
    { weekday: "Monday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
    { weekday: "Tuesday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
  ],
  holidays: [],
  status: "Published",
  isActive: true,
};

const businessHoursPolicy: ISlaPolicy = {
  id: 501,
  code: "SLA-BH",
  supportProjectId: 101,
  severity: "Medium",
  calendarType: "BusinessHours",
  businessCalendarId: calendar.id,
  responseMinutes: 30,
  warningPercent: 60,
  riskPercent: 80,
  version: 1,
  isActive: true,
};

describe("MockSlaCalendarProvider", () => {
  it("creates a business-hours projection calendar from JSON calendar data", () => {
    const provider = new MockSlaCalendarProvider([calendar]);
    const result = provider.getForPolicy(businessHoursPolicy);

    expect(result.kind).toBe("BusinessHours");
    if (result.kind === "BusinessHours") {
      expect(result.addWorkingMinutes(new Date("2026-07-20T16:45:00"), 30)).toEqual(
        new Date("2026-07-21T08:15:00"),
      );
    }
  });
});
