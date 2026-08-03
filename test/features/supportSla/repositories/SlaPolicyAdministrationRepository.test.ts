import {
  SlaPolicyAdministrationRepository,
  type ISlaPolicyAdministrationRecord,
} from "@features/supportSla";

const policy: ISlaPolicyAdministrationRecord = {
  id: 0,
  code: "SLA-CRIT",
  name: "Critical v2",
  severity: "Critical",
  calendarType: "BusinessHours",
  businessCalendarId: 7,
  responseMinutes: 30,
  resolutionMinutes: 480,
  effectiveFrom: "2026-07-30",
  priority: 10,
  isDefault: false,
  version: 2,
  status: "Draft",
};

describe("SlaPolicyAdministrationRepository", () => {
  it("maps the live version and lookup fields", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 12,
      Title: "Critical v2",
      SlaCode: "SLA-CRIT",
      SlaCodeVersion: "SLA-CRIT-2",
      VersionSLA: 2,
      SeverityId: { Id: 3, Level: "Critical" },
      CalendarId: { Id: 7 },
      ResponseMinutes: 30,
      ResolutionMinutes: 480,
      Status: "Published",
      Created: "2026-07-30T08:00:00Z",
    }]);

    const result = await repository.getAll();

    expect(result[0]).toEqual(expect.objectContaining({
      id: 12,
      code: "SLA-CRIT",
      version: 2,
      businessCalendarId: 7,
      status: "Published",
    }));
  });

  it("keeps a valid Major severity returned by the shared severity catalog", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 13,
      SlaCode: "SLA-MAJOR",
      VersionSLA: 1,
      SeverityId: { Id: 4, Level: "Major", SeverityCode: "SVRT-04" },
      CalendarId: { Id: 7 },
      ResponseMinutes: 30,
      ResolutionMinutes: 480,
      Status: "Published",
      Created: "2026-07-30T08:00:00Z",
    }]);

    const result = await repository.getAll();

    expect(result).toHaveLength(1);
    expect(result[0].severity).toBe("Major");
  });

  it("publishes a new immutable item with the composite version key", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce({ items: [{ Id: 3, Level: "Critical" }] });
    const addItem = jest.spyOn(repository, "addItem")
      .mockResolvedValue({ Id: 22 });

    const result = await repository.publish(policy);

    expect(addItem).toHaveBeenCalledWith(
      "TSS_SLADefinitions",
      expect.objectContaining({
        SlaCode: "SLA-CRIT",
        SlaCodeVersion: "SLA-CRIT-2",
        VersionSLA: 2,
        SeverityIdId: 3,
        CalendarIdId: 7,
        Status: "Draft",
      }),
    );
    expect(result).toEqual(expect.objectContaining({
      id: 22,
      status: "Draft",
    }));
  });

  it("fails early when the required SharePoint calendar lookup is absent", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);

    await expect(repository.publish({
      ...policy,
      businessCalendarId: undefined,
      calendarType: "AlwaysOn",
    })).rejects.toThrow("requires a business calendar");
  });

  it("queries normalized code versions in descending version order", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    const getAllItems = jest.spyOn(repository, "getAllItems")
      .mockResolvedValue([]);

    await repository.getVersionsByCode(" sla-crit ");

    expect(getAllItems).toHaveBeenCalledWith(
      "TSS_SLADefinitions",
      expect.objectContaining({
        filter: "SlaCode eq 'SLA-CRIT'",
        orderBy: [{ field: "VersionSLA", ascending: false }],
        top: 200,
      }),
    );
  });

  it("queries the latest version with order desc and top 1", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems")
      .mockResolvedValue({ items: [] });

    await repository.getLatestVersionByCode(" sla-crit ");

    expect(getItems).toHaveBeenCalledWith(
      "TSS_SLADefinitions",
      expect.objectContaining({
        filter: "SlaCode eq 'SLA-CRIT'",
        orderBy: [{ field: "VersionSLA", ascending: false }],
        top: 1,
      }),
    );
  });

  it("does not add when the exact canonical version key already exists", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [{ Id: 21 }],
    });
    const addItem = jest.spyOn(repository, "addItem");

    await expect(repository.publish(policy)).rejects.toThrow(
      "Version SLA 'SLA-CRIT-2' đã tồn tại",
    );
    expect(addItem).not.toHaveBeenCalled();
  });

  it("maps a SharePoint unique constraint race to a business conflict", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce({
        items: [{ Id: 3, Level: "Critical" }],
      });
    jest.spyOn(repository, "addItem").mockRejectedValue(
      new Error("duplicate values are not allowed in a unique column"),
    );

    await expect(repository.publish(policy)).rejects.toThrow(
      "hãy tải lại danh sách và thử lại",
    );
  });
});
