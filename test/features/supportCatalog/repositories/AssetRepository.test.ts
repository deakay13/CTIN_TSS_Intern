import AssetRepository from "../../../../src/features/supportCatalog/repositories/AssetRepository";
import AssetSerialRepository from "../../../../src/features/supportCatalog/repositories/AssetSerialRepository";

const deviceRow = {
  Id: 1,
  DeviceCode: "TB-001",
  DeviceName: "Thiết bị Một",
  SerialNumberNormalized: "SN-001",
  VendorId: { Id: 7, VendorName: "Cisco" },
  PartNumber: "PN-001",
  Status: "Operating",
};

describe("AssetRepository.getPage", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("loads the first page with a bounded size, indexed order, and expanded Vendor lookup", async () => {
    const repository = new AssetRepository({} as never);
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([
      { Id: 10, DeviceId: { Id: 1 }, SupportStartAt: "2025-01-01", SupportEndAt: "2026-12-31", IsActive: true },
      { Id: 11, DeviceId: { Id: 1 }, SupportStartAt: "2027-01-01", SupportEndAt: "2028-12-31", IsActive: true },
    ]);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [deviceRow],
      nextLink: "https://tenant/_api/devices?$skiptoken=opaque-page-2",
    });

    const result = await repository.getPage({ pageSize: 10 });

    expect(result).toEqual({
      items: [expect.objectContaining({
        id: 1,
        assetCode: "TB-001",
        vendorName: "Cisco",
        warrantyStartAt: new Date("2027-01-01"),
        warrantyEndAt: new Date("2028-12-31"),
      })],
      nextLink: "https://tenant/_api/devices?$skiptoken=opaque-page-2",
    });
    expect(getItems).toHaveBeenCalledWith("TSS_Devices", expect.objectContaining({
      select: expect.arrayContaining(["DeviceCode", "VendorId/Id", "VendorId/VendorName"]),
      expand: ["VendorId"],
      orderBy: [{ field: "DeviceCode", ascending: true }],
      top: 10,
    }));
    expect(getAllItems).toHaveBeenCalledWith("TSS_ProjectPODevices", expect.objectContaining({
      filter: "(DeviceIdId eq 1)",
      select: expect.arrayContaining(["DeviceId/Id", "SupportStartAt", "SupportEndAt"]),
      expand: ["ProjectId", "ProjectPOId", "DeviceId"],
      top: 500,
    }));
  });

  it("uses the SharePoint continuation URL as an opaque nextLink", async () => {
    const repository = new AssetRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([]);
    const getItems = jest.spyOn(repository, "getItems");
    const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl").mockResolvedValue({
      items: [{ ...deviceRow, Id: 2, DeviceCode: "TB-002" }],
    });

    const result = await repository.getPage({
      pageSize: 10,
      nextLink: "https://tenant/_api/devices?$skiptoken=opaque-page-2",
    });

    expect(result.items.map((item) => item.assetCode)).toEqual(["TB-002"]);
    expect(getItems).not.toHaveBeenCalled();
    expect(getItemsByUrl).toHaveBeenCalledWith(
      "https://tenant/_api/devices?$skiptoken=opaque-page-2",
    );
  });

  it("does not filter TSS_Devices by a Project field owned by TSS_Projects", async () => {
    const repository = new AssetRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([]);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [],
    });

    await repository.getPage({ pageSize: 10, projectId: 202 });

    const query = getItems.mock.calls[0][1];
    expect(query?.filter).toBeUndefined();
  });

  it("includes legacy replaced values when filtering retired devices", async () => {
    const repository = new AssetRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([]);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });

    await repository.getPage({ pageSize: 10, status: "Retired" });

    expect(getItems.mock.calls[0][1]?.filter).toContain("Status eq 'Thay thế'");
    expect(getItems.mock.calls[0][1]?.filter).toContain("Status eq 'Replaced'");
    expect(getItems.mock.calls[0][1]?.filter).toContain("Status eq 'Ngưng sử dụng'");
  });

  it("uses exact indexed queries for a device code or serial number", async () => {
    const repository = new AssetRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([]);
    const getItems = jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce({ items: [{ ...deviceRow, SerialNumberNormalized: "HCM-01" }] });

    const result = await repository.getPage({ pageSize: 10, keyword: "HCM-01" });

    expect(result.items).toEqual([expect.objectContaining({ serialNumber: "HCM-01" })]);
    expect(result.nextLink).toBeUndefined();
    expect(getItems).toHaveBeenCalledTimes(2);
    expect(getItems.mock.calls.map(([, query]) => query.filter)).toEqual([
      "DeviceCode eq 'HCM-01'",
      "SerialNumberNormalized eq 'HCM-01'",
    ]);
    getItems.mock.calls.forEach(([, query]) => {
      expect(query).toEqual(expect.objectContaining({
        top: 10,
        orderBy: [{ field: "DeviceCode", ascending: true }],
      }));
      expect(query.keyword).toBeUndefined();
      expect(query.keywordFields).toBeUndefined();
    });
  });

  it("falls back to separate indexed prefix queries instead of substringof", async () => {
    const repository = new AssetRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([]);
    const getItems = jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce({ items: [{ ...deviceRow, DeviceName: "Router HCM" }] })
      .mockResolvedValue({ items: [] });

    await expect(repository.getPage({ pageSize: 10, keyword: "Router" }))
      .resolves.toMatchObject({ items: [expect.objectContaining({ assetName: "Router HCM" })] });

    expect(getItems.mock.calls.slice(2).map(([, query]) => query.filter)).toEqual([
      "startswith(DeviceCode,'Router')",
      "startswith(SerialNumberNormalized,'Router')",
      "startswith(DeviceName,'Router')",
      "startswith(PartNumber,'Router')",
      "startswith(InstallationLocation,'Router')",
    ]);
  });

  it("checks an exact indexed DeviceCode without loading the full device list", async () => {
    const repository = new AssetRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [{ Id: 5 }],
    });

    await expect(repository.checkAssetCodeExists("TB-001", 7)).resolves.toBe(true);
    expect(getItems).toHaveBeenCalledWith("TSS_Devices", {
      select: ["Id"],
      filter: "DeviceCode eq 'TB-001'",
      top: 2,
    });
  });
});

describe("AssetSerialRepository.checkSerialExists", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("fails closed when SharePoint cannot verify serial uniqueness", async () => {
    const repository = new AssetSerialRepository({} as never);
    jest.spyOn(repository, "getItems").mockRejectedValue(new Error("SharePoint unavailable"));

    await expect(repository.checkSerialExists("SN-001")).rejects.toThrow("SharePoint unavailable");
  });
});

describe("AssetRepository metrics", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("uses the complete device scan for totals and status counts", async () => {
    const repository = new AssetRepository({} as never);
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([
      { Id: 1, Status: "Operating" },
      { Id: 2, Status: "Thay thế" },
      { Id: 3, Status: "Retired" },
    ]).mockResolvedValueOnce([
      { Id: 1, Status: "Operating" },
      { Id: 2, Status: "Thay thế" },
      { Id: 3, Status: "Retired" },
    ]).mockResolvedValueOnce([
      { Id: 20, DeviceId: { Id: 1 }, SupportEndAt: "2100-01-01", IsActive: true },
    ]);

    await expect(repository.getAssetMetrics()).resolves.toMatchObject({
      totalCount: 3,
      operatingCount: 1,
      replacedCount: 0,
      retiredCount: 2,
      supportActiveCount: 1,
      supportNotPurchasedCount: 2,
    });
    expect(getAllItems).toHaveBeenNthCalledWith(1,
      "TSS_Devices",
      { select: ["Id", "Status"], top: 4999 },
    );
    expect(getAllItems).toHaveBeenNthCalledWith(2, "TSS_ProjectPODevices", expect.objectContaining({
      filter: "(DeviceIdId eq 1 or DeviceIdId eq 2 or DeviceIdId eq 3)",
    }));
  });

  it("does not reuse metrics from a previous read", async () => {
    const repository = new AssetRepository({} as never);
    const getAllItems = jest.spyOn(repository, "getAllItems")
      .mockResolvedValueOnce([{ Id: 1, Status: "Operating" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { Id: 1, Status: "Operating" },
        { Id: 2, Status: "Operating" },
      ])
      .mockResolvedValueOnce([]);

    await expect(repository.getAssetMetrics()).resolves.toMatchObject({ totalCount: 1 });
    await expect(repository.getAssetMetrics()).resolves.toMatchObject({ totalCount: 2 });
    expect(getAllItems).toHaveBeenCalledTimes(4);
  });
});
