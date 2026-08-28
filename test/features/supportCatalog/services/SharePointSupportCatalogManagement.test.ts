import SharePointSupportCatalogManagement from "@features/supportCatalog/services/SharePointSupportCatalogManagement";

describe("SharePointSupportCatalogManagement.saveProject", () => {
  it("invalidates the related device cache after saving a project", async () => {
    const management = Object.create(SharePointSupportCatalogManagement.prototype) as any;
    management.projectRepo = {
      create: jest.fn().mockResolvedValue({ id: 24, code: "DA-024", customerName: "Khách hàng Chín" }),
    };
    management.lookupRepo = {
      invalidateProjectDeviceContext: jest.fn(),
    };

    await management.saveProject({ code: "DA-024", customerName: "9" });

    expect(management.lookupRepo.invalidateProjectDeviceContext).toHaveBeenCalledWith(24);
  });

  it("links devices by updating the Project multi-lookup without scanning all assets", async () => {
    const management = Object.create(SharePointSupportCatalogManagement.prototype) as any;
    management.projectRepo = {
      getById: jest.fn().mockResolvedValue({
        id: 24,
        code: "DA-024",
        projectName: "Dự án Hai Mươi Bốn",
        customerName: "KH-024",
        deviceId: 3,
        deviceIds: [3],
      }),
      update: jest.fn().mockResolvedValue({ id: 24, code: "DA-024", deviceIds: [3, 4, 5] }),
    };
    management.lookupRepo = {
      findDeviceIdsBySerialNumbers: jest.fn().mockResolvedValue([
        { id: 4, serialNumber: "SN-004" },
        { id: 5, serialNumber: "SN-005" },
      ]),
      invalidateProjectDeviceContext: jest.fn(),
    };
    management.assetRepo = {
      getAll: jest.fn(),
      update: jest.fn(),
    };

    await management.linkDevicesToProject(24, ["SN-004", "SN-005"]);

    expect(management.lookupRepo.findDeviceIdsBySerialNumbers).toHaveBeenCalledWith(["sn-004", "sn-005"]);
    expect(management.projectRepo.update).toHaveBeenCalledWith(
      24,
      expect.objectContaining({ deviceId: 3, deviceIds: [3, 4, 5] }),
    );
    expect(management.lookupRepo.invalidateProjectDeviceContext).toHaveBeenCalledWith(24);
    expect(management.assetRepo.getAll).not.toHaveBeenCalled();
    expect(management.assetRepo.update).not.toHaveBeenCalled();
  });
});
