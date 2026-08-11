import BusinessCalendarPeriodRepository from "@features/supportSla/repositories/BusinessCalendarPeriodRepository";

describe("BusinessCalendarPeriodRepository", () => {
  it("writes the calendar lookup and generated PeriodKey for each period", async () => {
    const repository = new BusinessCalendarPeriodRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([]);
    const addItem = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 1 });

    await repository.sync(12, [
      { weekday: "Monday", startMinuteOfDay: 780, endMinuteOfDay: 1020 },
      { weekday: "Monday", startMinuteOfDay: 480, endMinuteOfDay: 720 },
    ]);

    expect(addItem).toHaveBeenCalledTimes(2);
    expect(addItem).toHaveBeenCalledWith("TSS_BusinessCalendarPeriods", expect.objectContaining({
      CalendarIdId: 12,
      Weekday: "Monday",
      PeriodOrder: 1,
      PeriodKey: "12|Monday|1",
    }));
    expect(addItem).toHaveBeenCalledWith("TSS_BusinessCalendarPeriods", expect.objectContaining({
      CalendarIdId: 12,
      Weekday: "Monday",
      PeriodOrder: 2,
      PeriodKey: "12|Monday|2",
    }));
  });
});
