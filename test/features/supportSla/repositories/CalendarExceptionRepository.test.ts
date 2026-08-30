import { CalendarExceptionRepository, type ICalendarException } from "@features/supportSla";

const exception: ICalendarException = {
  id: 0,
  code: "vn-2026-04-30",
  name: "Ngày Giải phóng miền Nam",
  dayType: "Holiday",
  date: "2026-04-30",
  endDate: "2026-05-01",
  status: "Published",
  description: "Ngày nghỉ lễ",
};

describe("CalendarExceptionRepository", () => {
  it("maps the verified catalog fields and SharePoint choice objects", async () => {
    const repository = new CalendarExceptionRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 7,
      Title: "VN-2026-04-30",
      ExceptionCode: "VN-2026-04-30",
      ExceptionName: "Ngày Giải phóng miền Nam",
      DayType: { Value: "Holiday" },
      Date: "2026-04-30T00:00:00Z",
      EndDate: "2026-05-01T00:00:00Z",
      ExceptionDateKey: "Holiday|2026-04-30|2026-05-01",
      Status: { Value: "Published" },
      Description: "Ngày nghỉ lễ",
    }]);

    await expect(repository.getAll()).resolves.toEqual([{
      id: 7,
      code: "VN-2026-04-30",
      name: "Ngày Giải phóng miền Nam",
      dayType: "Holiday",
      date: "2026-04-30",
      endDate: "2026-05-01",
      status: "Published",
      description: "Ngày nghỉ lễ",
    }]);
  });

  it("normalizes a new catalog item and persists its technical Title separately from ExceptionName", async () => {
    const repository = new CalendarExceptionRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    const addItem = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 7 });

    await expect(repository.save(exception)).resolves.toEqual({
      ...exception,
      id: 7,
      code: "VN-2026-04-30",
      description: "Ngày nghỉ lễ",
    });

    expect(addItem).toHaveBeenCalledWith("TSS_CalendarExceptions", {
      Title: "VN-2026-04-30",
      ExceptionCode: "VN-2026-04-30",
      ExceptionName: "Ngày Giải phóng miền Nam",
      DayType: "Holiday",
      Date: "2026-04-30",
      EndDate: "2026-05-01",
      ExceptionDateKey: "Holiday|2026-04-30|2026-05-01",
      Status: "Published",
      Description: "Ngày nghỉ lễ",
    });
  });

  it("rejects a duplicate business code before writing", async () => {
    const repository = new CalendarExceptionRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [{ Id: 99 }],
    });
    const addItem = jest.spyOn(repository, "addItem");

    await expect(repository.save(exception)).rejects.toThrow("VN-2026-04-30");
    expect(addItem).not.toHaveBeenCalled();
  });
});
