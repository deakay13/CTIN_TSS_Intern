import {
  BusinessCalendarRepository,
  type IBusinessCalendar,
  type ICalendarException,
} from "@features/supportSla";

const calendar: IBusinessCalendar = {
  id: 0,
  code: "VN-BUSINESS",
  name: "Vietnam business hours",
  timeZone: "Asia/Ho_Chi_Minh",
  workingPeriods: [{ weekday: "Monday", startMinuteOfDay: 480, endMinuteOfDay: 1020 }],
  holidays: [],
  status: "Published",
  isActive: true,
};

describe("BusinessCalendarRepository", () => {
  it("implements getById and maps the verified SharePoint fields", async () => {
    const repository = new BusinessCalendarRepository({} as never);
    const periods = (repository as unknown as {
      periodRepository: { getAllRecords: jest.Mock };
    }).periodRepository;
    periods.getAllRecords = jest.fn().mockResolvedValue([]);
    const getItemById = jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 12,
      Title: "Legacy title",
      CalendarCode: "VN-BUSINESS",
      CalendarName: "Vietnam business hours",
      TimeZoneId: "Asia/Ho_Chi_Minh",
      Status: "Published",
    });
    jest.spyOn(repository, "getAllItems").mockResolvedValue([]);

    const result = await repository.getById(12);

    expect(getItemById).toHaveBeenCalledWith("TSS_BusinessCalendars", 12, expect.objectContaining({
      select: ["Id", "Title", "CalendarCode", "CalendarName", "TimeZoneId", "Status"],
    }));
    expect(result).toEqual(expect.objectContaining({
      id: 12,
      code: "VN-BUSINESS",
      name: "Vietnam business hours",
      timeZone: "Asia/Ho_Chi_Minh",
      status: "Published",
    }));
  });

  it("keeps incomplete rows visible without using SharePoint Title as the code", async () => {
    const repository = new BusinessCalendarRepository({} as never);
    const periods = (repository as unknown as {
      periodRepository: { getAllRecords: jest.Mock };
    }).periodRepository;
    periods.getAllRecords = jest.fn().mockResolvedValue([]);
    jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 12,
      Title: "CLD-02",
      TimeZoneId: "Asia/Ho_Chi_Minh",
      Status: " Draft ",
    });
    jest.spyOn(repository, "getAllItems").mockResolvedValue([]);

    await expect(repository.getById(12)).resolves.toEqual(expect.objectContaining({
      id: 12,
      code: "",
      name: "CLD-02",
      status: "Draft",
      isActive: false,
    }));
  });

  it("maps a SharePoint choice object for calendar status", async () => {
    const repository = new BusinessCalendarRepository({} as never);
    const periods = (repository as unknown as {
      periodRepository: { getAllRecords: jest.Mock };
    }).periodRepository;
    periods.getAllRecords = jest.fn().mockResolvedValue([]);
    jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 12,
      CalendarCode: "VN-BUSINESS",
      CalendarName: "Vietnam business hours",
      TimeZoneId: "Asia/Ho_Chi_Minh",
      Status: { Value: "Draft" },
    });
    jest.spyOn(repository, "getAllItems").mockResolvedValue([]);

    await expect(repository.getById(12)).resolves.toEqual(expect.objectContaining({
      status: "Draft",
      isActive: false,
    }));
  });

  it("returns the SharePoint ID after creating a calendar", async () => {
    const repository = new BusinessCalendarRepository({} as never);
    const addItem = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 13 });
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([]);
    const periods = (repository as unknown as {
      periodRepository: { sync: jest.Mock };
    }).periodRepository;
    periods.sync = jest.fn().mockResolvedValue(undefined);

    const result = await repository.save({ ...calendar, status: "Published" });

    expect(addItem).toHaveBeenCalledWith("TSS_BusinessCalendars", {
      Title: "Vietnam business hours",
      CalendarCode: "VN-BUSINESS",
      CalendarName: "Vietnam business hours",
      TimeZoneId: "Asia/Ho_Chi_Minh",
      Status: "Published",
    });
    expect(getAllItems).toHaveBeenCalledWith("TSS_BusinessCalendarDays", expect.any(Object));
    expect(result.id).toBe(13);
  });

  it("loads and writes holiday rows through the calendar lookup", async () => {
    const repository = new BusinessCalendarRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 12,
      Title: "Legacy title",
      CalendarCode: "VN-BUSINESS",
      CalendarName: "Vietnam business hours",
      TimeZoneId: "Asia/Ho_Chi_Minh",
      Status: "Published",
    });
    const periods = (repository as unknown as {
      periodRepository: { getAllRecords: jest.Mock; sync: jest.Mock };
    }).periodRepository;
    periods.getAllRecords = jest.fn().mockResolvedValue([{
      calendarId: 12,
      weekday: "Monday",
      startMinuteOfDay: 480,
      endMinuteOfDay: 1020,
      periodOrder: 1,
    }]);
    periods.sync = jest.fn().mockResolvedValue(undefined);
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
      holidays: [{ date: "2026-09-03", endDate: "2026-09-05", name: "Test holiday" }],
    });

    expect(loaded?.holidays).toEqual([{
      date: "2026-09-02",
      name: "National Day",
    }]);
    expect(getAllItems).toHaveBeenCalledWith(
      "TSS_BusinessCalendarDays",
      expect.objectContaining({
        filter: "CalendarIdId eq 12",
        select: expect.arrayContaining(["Date", "EndDate"]),
      }),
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
      EndDate: "2026-09-05",
      DayType: "Holiday",
      CalendarDateKey: "12|2026-09-03",
    });
  });

  it("maps an assigned reusable exception and keeps the runtime holiday projection", async () => {
    const repository = new BusinessCalendarRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 12,
      CalendarCode: "VN-BUSINESS",
      CalendarName: "Vietnam business hours",
      TimeZoneId: "Asia/Ho_Chi_Minh",
      Status: "Published",
    });
    const periods = (repository as unknown as {
      periodRepository: { getAllRecords: jest.Mock };
    }).periodRepository;
    periods.getAllRecords = jest.fn().mockResolvedValue([]);
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 31,
      Title: "Ngày Giải phóng miền Nam",
      CalendarId: { Id: 12 },
      ExceptionId: {
        Id: 7,
        ExceptionCode: "VN-2026-04-30",
        ExceptionName: "Ngày Giải phóng miền Nam",
        DayType: { Value: "Holiday" },
        Date: "2026-04-30T00:00:00Z",
        EndDate: "2026-04-30T00:00:00Z",
        Status: { Value: "Published" },
      },
      Date: "2026-04-30T00:00:00Z",
      EndDate: "2026-04-30T00:00:00Z",
      DayType: "Holiday",
      CalendarDateKey: "12|2026-04-30",
    }]);

    await expect(repository.getById(12)).resolves.toEqual(expect.objectContaining({
      exceptions: [{
        id: 7,
        code: "VN-2026-04-30",
        name: "Ngày Giải phóng miền Nam",
        dayType: "Holiday",
        date: "2026-04-30",
        endDate: "2026-04-30",
        status: "Published",
      }],
      holidays: [{
        date: "2026-04-30",
        name: "Ngày Giải phóng miền Nam",
      }],
      specialWorkdays: [],
    }));
    expect(getAllItems).toHaveBeenCalledWith(
      "TSS_BusinessCalendarDays",
      expect.objectContaining({
        select: expect.arrayContaining(["ExceptionId/Id"]),
      }),
    );
    expect(getAllItems.mock.calls[0][1].select).not.toEqual(
      expect.arrayContaining(["ExceptionId/DayType"]),
    );
  });

  it("writes the catalog lookup and CalendarExceptionKey while retaining legacy required fields", async () => {
    const repository = new BusinessCalendarRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 12,
      CalendarCode: "VN-BUSINESS",
      CalendarName: "Vietnam business hours",
      TimeZoneId: "Asia/Ho_Chi_Minh",
      Status: "Published",
    });
    const periods = (repository as unknown as {
      periodRepository: { getAllRecords: jest.Mock; sync: jest.Mock };
    }).periodRepository;
    periods.getAllRecords = jest.fn().mockResolvedValue([]);
    periods.sync = jest.fn().mockResolvedValue(undefined);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([]);
    const updateItem = jest.spyOn(repository, "updateItem")
      .mockResolvedValue({ Id: 12 });
    const addItem = jest.spyOn(repository, "addItem")
      .mockResolvedValue({ Id: 31 });
    const exception: ICalendarException = {
      id: 7,
      code: "VN-2026-04-30",
      name: "Ngày Giải phóng miền Nam",
      dayType: "Holiday",
      date: "2026-04-30",
      endDate: "2026-04-30",
      status: "Published",
    };

    await repository.save({
      ...calendar,
      id: 12,
      exceptions: [exception],
      holidays: [{ date: exception.date, name: exception.name }],
      specialWorkdays: [],
      status: "Published",
    });

    expect(updateItem).toHaveBeenCalledWith(
      "TSS_BusinessCalendars",
      12,
      expect.any(Object),
    );
    expect(addItem).toHaveBeenCalledWith("TSS_BusinessCalendarDays", {
      Title: "Ngày Giải phóng miền Nam",
      CalendarIdId: 12,
      ExceptionIdId: 7,
      Date: "2026-04-30",
      EndDate: "2026-04-30",
      DayType: "Holiday",
      CalendarDateKey: "12|2026-04-30",
      CalendarExceptionKey: "12|7",
    });
  });

  it("reads one persisted range and collapses legacy consecutive rows", async () => {
    const repository = new BusinessCalendarRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 12,
      CalendarCode: "VN-BUSINESS",
      CalendarName: "Vietnam business hours",
      TimeZoneId: "Asia/Ho_Chi_Minh",
      Status: "Published",
    });
    const periods = (repository as unknown as {
      periodRepository: { getAllRecords: jest.Mock };
    }).periodRepository;
    periods.getAllRecords = jest.fn().mockResolvedValue([]);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([
      {
        Id: 31,
        Title: "Quốc khánh",
        CalendarId: { Id: 12 },
        Date: "2026-08-31T00:00:00Z",
        EndDate: "2026-09-02T00:00:00Z",
        DayType: "Holiday",
      },
      {
        Id: 32,
        Title: "Tết Dương lịch",
        CalendarId: { Id: 12 },
        Date: "2027-01-01T00:00:00Z",
        DayType: "Holiday",
      },
      {
        Id: 33,
        Title: "Tết Dương lịch",
        CalendarId: { Id: 12 },
        Date: "2027-01-02T00:00:00Z",
        DayType: "Holiday",
      },
    ]);

    const loaded = await repository.getById(12);

    expect(loaded?.holidays).toEqual([
      { date: "2026-08-31", endDate: "2026-09-02", name: "Quốc khánh" },
      { date: "2027-01-01", endDate: "2027-01-02", name: "Tết Dương lịch" },
    ]);
  });

  it("rejects an invalid ID before querying SharePoint", async () => {
    const repository = new BusinessCalendarRepository({} as never);
    const getItemById = jest.spyOn(repository, "getItemById");

    await expect(repository.getById(0)).rejects.toThrow("positive integer");
    expect(getItemById).not.toHaveBeenCalled();
  });
});
