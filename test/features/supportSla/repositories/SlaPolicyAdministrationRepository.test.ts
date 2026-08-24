import {
  SlaPolicyAdministrationRepository,
  type ISlaPolicyAdministrationRecord,
} from "@features/supportSla";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";

jest.mock("@core/helper/httpHelper", () => ({
  fetchWithRetryAndTimeout: jest.fn(),
}));

const fetchMock = fetchWithRetryAndTimeout as jest.MockedFunction<
  typeof fetchWithRetryAndTimeout
>;

const policy: ISlaPolicyAdministrationRecord = {
  id: 22,
  code: "SLA-CRIT",
  description: "SLA nghiêm trọng",
  name: "SLA-CRIT",
  calendarType: "BusinessHours",
  businessCalendarId: 7,
  responseMinutes: 30,
  onsiteMinutes: 120,
  workaroundMinutes: 240,
  resolutionMinutes: 480,
  effectiveFrom: "2026-07-30T01:00:00.000Z",
  effectiveTo: "2026-08-30T01:00:00.000Z",
  revisionLabel: "2.0",
  version: 2,
  etag: '"2"',
  status: "Draft",
};

const sharePointItem = (overrides: Record<string, unknown> = {}) => ({
  Id: 12,
  SlaCode: "SLA-CRIT",
  OData__UIVersionString: "3.0",
  Description: "SLA nghiêm trọng",
  "@odata.etag": '"3"',
  EffectiveFrom: "2026-07-30T01:00:00Z",
  EffectiveTo: "2026-08-30T01:00:00Z",
  SeverityId: { Id: 3, Level: "Critical" },
  CalendarId: { Id: 7 },
  ResponseMinutes: 30,
  OnsiteHours: 2,
  WorkaroundHours: 4,
  ResolutionDays: 1,
  Status: "Published",
  ...overrides,
});

describe("SlaPolicyAdministrationRepository", () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("maps SharePoint VersionLabel, ETag and explicit effective fields", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([
      sharePointItem(),
    ]);

    const result = await repository.getAll();

    expect(result[0]).toEqual(expect.objectContaining({
      id: 12,
      code: "SLA-CRIT",
      severityId: 3,
      revisionLabel: "3.0",
      version: 3,
      etag: '"3"',
      effectiveFrom: "2026-07-30T01:00:00.000Z",
      effectiveTo: "2026-08-30T01:00:00.000Z",
      businessCalendarId: 7,
      status: "Published",
    }));
  });

  it("converts SharePoint rich-text descriptions into plain text", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([
      sharePointItem({
        Description: '<div class="ExternalClass4513125793D84B01AE4FE818B13E51C9">MANE14-CIENA</div>',
      }),
    ]);

    const result = await repository.getAll();

    expect(result[0].description).toBe("MANE14-CIENA");
  });

  it("skips definitions that have no SharePoint VersionLabel", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([
      sharePointItem({
        OData__UIVersionString: undefined,
        VersionSLA: 8,
      }),
    ]);
    jest.spyOn(console, "warn").mockImplementation(() => undefined);

    await expect(repository.getAll()).resolves.toEqual([]);
    expect(getAllItems.mock.calls[0][1]?.select).not.toContain("VersionSLA");
  });

  it("falls back to legacy Created when effective columns are not migrated", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    const getAllItems = jest.spyOn(repository, "getAllItems")
      .mockRejectedValueOnce(new Error(
        "The field or property 'EffectiveFrom' does not exist.",
      ))
      .mockResolvedValueOnce([
        sharePointItem({
          EffectiveFrom: undefined,
          EffectiveTo: undefined,
          Created: "2026-07-30T01:00:00Z",
        }),
      ]);
    jest.spyOn(console, "warn").mockImplementation(() => undefined);

    const result = await repository.getAll();

    expect(result).toHaveLength(1);
    expect(result[0].effectiveFrom).toBe("2026-07-30T01:00:00.000Z");
    expect(getAllItems).toHaveBeenCalledTimes(2);
    expect(getAllItems.mock.calls[1][1].select).toContain("Created");
    expect(getAllItems.mock.calls[1][1].select).not.toContain("EffectiveFrom");
    await expect(repository.publish(policy)).rejects.toThrow(
      "chưa có cột EffectiveFrom/EffectiveTo",
    );
  });

  it("checks the effective schema before the first direct write", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    jest.spyOn(repository, "getItems").mockRejectedValue(
      new Error("The field or property 'EffectiveFrom' does not exist."),
    );

    await expect(repository.publish(policy)).rejects.toThrow(
      /EffectiveFrom\/EffectiveTo/,
    );
  });

  it("keeps an unbackfilled legacy row visible after effective columns exist", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([
      sharePointItem({
        EffectiveFrom: undefined,
        EffectiveTo: undefined,
        Created: "2026-07-30T01:00:00Z",
      }),
    ]);

    const result = await repository.getAll();

    expect(result).toHaveLength(1);
    expect(result[0].effectiveFrom).toBe("2026-07-30T01:00:00.000Z");
  });

  it("does not hide unrelated SharePoint read errors", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockRejectedValue(
      new Error("Access denied"),
    );

    await expect(repository.getAll()).rejects.toThrow("Access denied");
  });

  it("keeps a valid Major severity returned by the shared catalog", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([
      sharePointItem({
        Id: 13,
        SlaCode: "SLA-MAJOR",
        SeverityId: { Id: 4, Level: "Major", SeverityCode: "SVRT-04" },
      }),
    ]);

    const result = await repository.getAll();

    expect(result).toHaveLength(1);
  });

  it("creates one stable item without writing legacy version columns", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [{ Id: 3, Level: "Critical" }],
    });
    const addItem = jest.spyOn(repository, "addItem")
      .mockResolvedValue({ Id: 22 });
    jest.spyOn(repository, "getById").mockResolvedValue({ ...policy });

    const result = await repository.publish(policy);

    expect(addItem).toHaveBeenCalledWith(
      "TSS_SLADefinitions",
      expect.objectContaining({
        SlaCode: "SLA-CRIT",
        Description: "SLA nghiêm trọng",
        OnsiteHours: 2,
        WorkaroundHours: 4,
        ResolutionDays: 1,
        CalendarIdId: 7,
        EffectiveFrom: "2026-07-30T01:00:00.000Z",
        EffectiveTo: "2026-08-30T01:00:00.000Z",
        Status: "Draft",
      }),
    );
    const payload = addItem.mock.calls[0][1];
    expect(payload).not.toHaveProperty("VersionSLA");
    expect(payload).not.toHaveProperty("SlaCodeVersion");
    expect(result).toEqual(expect.objectContaining({ id: 22 }));
  });

  it("fails early when the required SharePoint calendar lookup is absent", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);

    await expect(repository.publish({
      ...policy,
      businessCalendarId: undefined,
      calendarType: "AlwaysOn",
    })).rejects.toThrow("requires a business calendar");
  });

  it("queries a normalized stable code ordered by EffectiveFrom", async () => {
    const repository = new SlaPolicyAdministrationRepository({} as never);
    const getAllItems = jest.spyOn(repository, "getAllItems")
      .mockResolvedValue([]);

    await repository.getVersionsByCode(" sla-crit ");

    expect(getAllItems).toHaveBeenCalledWith(
      "TSS_SLADefinitions",
      expect.objectContaining({
        filter: "SlaCode eq 'SLA-CRIT'",
        orderBy: [{ field: "EffectiveFrom", ascending: false }],
        top: 200,
      }),
    );
  });

  it("updates the same item with the exact ETag and no legacy version fields", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 204,
      text: async () => "",
    } as never);
    const repository = new SlaPolicyAdministrationRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [{ Id: 3, Level: "Critical" }],
    });
    jest.spyOn(repository, "getById").mockResolvedValue({
      ...policy,
      revisionLabel: "3.0",
      version: 3,
      etag: '"3"',
    });

    const result = await repository.updateDraft(policy);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const options = fetchMock.mock.calls[0][3]!;
    expect(options.headers).toEqual(expect.objectContaining({
      "IF-MATCH": '"2"',
      "X-HTTP-Method": "MERGE",
    }));
    const body = JSON.parse(String(options.body));
    expect(body).not.toHaveProperty("VersionSLA");
    expect(body).not.toHaveProperty("SlaCodeVersion");
    expect(result.revisionLabel).toBe("3.0");
  });

  it("surfaces an ETag conflict without retrying as another revision", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 412,
      text: async () => "Precondition Failed",
    } as never);
    const repository = new SlaPolicyAdministrationRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [{ Id: 3, Level: "Critical" }],
    });

    await expect(repository.updateDraft(policy)).rejects.toThrow(
      "được người khác cập nhật",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
