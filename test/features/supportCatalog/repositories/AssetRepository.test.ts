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
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [deviceRow],
      nextLink: "https://tenant/_api/devices?$skiptoken=opaque-page-2",
    });

    const result = await repository.getPage({ pageSize: 10 });

    expect(result).toEqual({
      items: [expect.objectContaining({ id: 1, assetCode: "TB-001", vendorName: "Cisco" })],
      nextLink: "https://tenant/_api/devices?$skiptoken=opaque-page-2",
    });
    expect(getItems).toHaveBeenCalledWith("TSS_Devices", expect.objectContaining({
      select: expect.arrayContaining(["DeviceCode", "VendorId/Id", "VendorId/VendorName"]),
      expand: ["VendorId"],
      orderBy: [{ field: "DeviceCode", ascending: true }],
      top: 10,
    }));
  });

  it("uses the SharePoint continuation URL as an opaque nextLink", async () => {
    const repository = new AssetRepository({} as never);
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
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [],
    });

    await repository.getPage({ pageSize: 10, projectId: 202 });

    const query = getItems.mock.calls[0][1];
    expect(query?.filter).toBeUndefined();
  });

  it("matches the live Vietnamese Choice value when filtering replaced devices", async () => {
    const repository = new AssetRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });

    await repository.getPage({ pageSize: 10, status: "Replaced" });

    expect(getItems.mock.calls[0][1]?.filter).toContain("Status eq 'Thay thế'");
    expect(getItems.mock.calls[0][1]?.filter).toContain("Status eq 'Replaced'");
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
    ]);

    await expect(repository.getAssetMetrics()).resolves.toMatchObject({
      totalCount: 3,
      operatingCount: 1,
      replacedCount: 1,
      retiredCount: 1,
    });
    expect(getAllItems).toHaveBeenCalledWith(
      "TSS_Devices",
      { select: ["Id", "Status", "SupportEndAt"], top: 4999 },
    );
  });

  it("does not reuse metrics from a previous read", async () => {
    const repository = new AssetRepository({} as never);
    const getAllItems = jest.spyOn(repository, "getAllItems")
      .mockResolvedValueOnce([{ Id: 1, Status: "Operating" }])
      .mockResolvedValueOnce([
        { Id: 1, Status: "Operating" },
        { Id: 2, Status: "Operating" },
      ]);

    await expect(repository.getAssetMetrics()).resolves.toMatchObject({ totalCount: 1 });
    await expect(repository.getAssetMetrics()).resolves.toMatchObject({ totalCount: 2 });
    expect(getAllItems).toHaveBeenCalledTimes(2);
  });
});
