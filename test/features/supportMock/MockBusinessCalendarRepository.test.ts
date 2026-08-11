import type { IBusinessCalendar } from "@features/supportSla";
import { MockBusinessCalendarRepository } from "@features/supportMock";

const calendar: IBusinessCalendar = {
  id: 10,
  code: "VN-BUSINESS-HOURS",
  name: "Giờ hành chính Việt Nam",
  timeZone: "Asia/Ho_Chi_Minh",
  workingPeriods: [{ weekday: "Monday", startMinuteOfDay: 480, endMinuteOfDay: 1020 }],
  holidays: [{ date: "2026-09-02", name: "Quốc khánh" }],
  status: "Published",
  isActive: true,
};

describe("MockBusinessCalendarRepository", () => {
  it("persists a calendar update and returns cloned nested records", async () => {
    const storage = new Map<string, string>();
    const firstRepository = new MockBusinessCalendarRepository(storage, [calendar]);
    await firstRepository.save({ ...calendar, name: "Giờ hỗ trợ hành chính" });

    const secondRepository = new MockBusinessCalendarRepository(storage, [calendar]);
    const loaded = await secondRepository.getById(calendar.id);
    if (!loaded) throw new Error("Expected a calendar.");
    loaded.workingPeriods[0].startMinuteOfDay = 0;

    await expect(secondRepository.getById(calendar.id)).resolves.toMatchObject({
      name: "Giờ hỗ trợ hành chính",
      workingPeriods: [{ startMinuteOfDay: 480 }],
    });
  });
});
