import SharePointSupportCatalogManagement from "@features/supportCatalog/services/SharePointSupportCatalogManagement";
import { SupportProjectConcurrencyError } from "@features/supportCatalog/errors/SupportProjectConcurrencyError";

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

  it("reloads and merges device links once after a Project ETag conflict", async () => {
    const management = Object.create(SharePointSupportCatalogManagement.prototype) as any;
    management.projectRepo = {
      getById: jest.fn()
        .mockResolvedValueOnce({ id: 24, code: "DA-024", customerName: "KH-024", deviceIds: [3], etag: 'W/"1"' })
        .mockResolvedValueOnce({ id: 24, code: "DA-024", customerName: "KH-024", deviceIds: [3, 6], etag: 'W/"2"' }),
      update: jest.fn()
        .mockRejectedValueOnce(new SupportProjectConcurrencyError())
        .mockResolvedValueOnce({ id: 24 }),
    };
    management.lookupRepo = {
      findDeviceIdsBySerialNumbers: jest.fn().mockResolvedValue([{ id: 4, serialNumber: "SN-004" }]),
      invalidateProjectDeviceContext: jest.fn(),
    };

    await management.linkDevicesToProject(24, ["SN-004"]);

    expect(management.projectRepo.update).toHaveBeenNthCalledWith(
      2,
      24,
      expect.objectContaining({ deviceIds: [3, 6, 4], etag: 'W/"2"' }),
    );
  });

  it("preserves the latest Project fields while retrying an additive Device update", async () => {
    const management = Object.create(SharePointSupportCatalogManagement.prototype) as any;
    management.projectRepo = {
      getById: jest.fn()
        .mockResolvedValueOnce({ id: 24, code: "DA-024", projectName: "Phiên B2", customerName: "KH-024", deviceIds: [3], etag: 'W/"1"' })
        .mockResolvedValueOnce({ id: 24, code: "DA-024", projectName: "Phiên B3", customerName: "KH-024", deviceIds: [3, 6], etag: 'W/"2"' }),
      update: jest.fn()
        .mockRejectedValueOnce(new SupportProjectConcurrencyError())
        .mockResolvedValueOnce({ id: 24, projectName: "Phiên B3", deviceIds: [3, 6, 4] }),
    };
    management.lookupRepo = { invalidateProjectDeviceContext: jest.fn() };

    await expect(management.addDeviceIdsToProject(24, [4])).resolves.toEqual(
      expect.objectContaining({ projectName: "Phiên B3", deviceIds: [3, 6, 4] }),
    );

    expect(management.projectRepo.update).toHaveBeenNthCalledWith(
      2,
      24,
      expect.objectContaining({ projectName: "Phiên B3", deviceIds: [3, 6, 4], etag: 'W/"2"' }),
    );
  });
});
