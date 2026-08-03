import { BusinessCalendarRepository, type IBusinessCalendar } from "@features/supportSla";

const calendar: IBusinessCalendar = {
  id: 0,
  code: "VN-BUSINESS",
  name: "Vietnam business hours",
  timeZone: "Asia/Ho_Chi_Minh",
  workingPeriods: [{ weekday: "Monday", startMinuteOfDay: 480, endMinuteOfDay: 1020 }],
  holidays: [],
  isActive: true,
};

describe("BusinessCalendarRepository", () => {
  it("implements getById and maps the verified SharePoint fields", async () => {
    const repository = new BusinessCalendarRepository({} as never);
    const getItemById = jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 12,
      Title: "VN-BUSINESS",
      TimeZoneId: "Asia/Ho_Chi_Minh",
    });

    const result = await repository.getById(12);

    expect(getItemById).toHaveBeenCalledWith("TSS_BusinessCalendars", 12, {
      select: ["Id", "Title", "TimeZoneId"],
    });
    expect(result).toEqual(expect.objectContaining({
      id: 12,
      code: "VN-BUSINESS",
      timeZone: "Asia/Ho_Chi_Minh",
    }));
  });

  it("returns the SharePoint ID after creating a calendar", async () => {
    const repository = new BusinessCalendarRepository({} as never);
    const addItem = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 13 });

    const result = await repository.save(calendar);

    expect(addItem).toHaveBeenCalledWith("TSS_BusinessCalendars", {
      Title: "VN-BUSINESS",
      TimeZoneId: "Asia/Ho_Chi_Minh",
    });
    expect(result.id).toBe(13);
  });

  it("loads and writes holiday rows through the calendar lookup", async () => {
    const repository = new BusinessCalendarRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 12,
      Title: "VN-BUSINESS",
      TimeZoneId: "Asia/Ho_Chi_Minh",
    });
    const getAllItems = jest.spyOn(repository, "getAllItems")
      .mockResolvedValueOnce([{
        Id: 31,
        Title: "National Day",
        CalendarId: { Id: 12 },
        Date: "2026-09-02T00:00:00Z",
        DayType: "Holiday",
      }])
      .mockResolvedValueOnce([]);
    const updateItem = jest.spyOn(repository, "updateItem")
      .mockResolvedValue({ Id: 12 });
    const addItem = jest.spyOn(repository, "addItem")
      .mockResolvedValue({ Id: 32 });

    const loaded = await repository.getById(12);
    await repository.save({
      ...(loaded as IBusinessCalendar),
      holidays: [{ date: "2026-09-03", name: "Test holiday" }],
    });

    expect(loaded?.holidays).toEqual([{
      date: "2026-09-02",
      name: "National Day",
    }]);
    expect(getAllItems).toHaveBeenCalledWith(
      "TSS_BusinessCalendarDays",
      expect.objectContaining({ filter: "CalendarIdId eq 12" }),
    );
    expect(updateItem).toHaveBeenCalledWith(
      "TSS_BusinessCalendars",
      12,
      expect.any(Object),
    );
    expect(addItem).toHaveBeenCalledWith("TSS_BusinessCalendarDays", {
      Title: "Test holiday",
      CalendarIdId: 12,
      Date: "2026-09-03",
      DayType: "Holiday",
    });
  });

  it("rejects an invalid ID before querying SharePoint", async () => {
    const repository = new BusinessCalendarRepository({} as never);
    const getItemById = jest.spyOn(repository, "getItemById");

    await expect(repository.getById(0)).rejects.toThrow("positive integer");
    expect(getItemById).not.toHaveBeenCalled();
  });
});
