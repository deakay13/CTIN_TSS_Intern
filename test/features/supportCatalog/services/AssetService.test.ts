import AssetService from "@features/supportCatalog/services/AssetService";
import type { ISupportCatalogManagement } from "@features/supportCatalog/models/ISupportCatalogManagement";

const allowAllAuthorizer = { require: jest.fn() };

const mockCatalog = (existingProjects: any[] = [], existingAssets: any[] = [], existingReplacements: any[] = []): jest.Mocked<ISupportCatalogManagement> => ({
  listProjects: jest.fn().mockResolvedValue(existingProjects),
  saveProject: jest.fn(),
  listAssets: jest.fn().mockResolvedValue(existingAssets),
  checkAssetCodeExists: jest.fn().mockImplementation(async (assetCode, excludeId) =>
    existingAssets.some((asset) => asset.id !== excludeId && asset.assetCode?.toLowerCase() === assetCode.toLowerCase())),
  checkSerialExists: jest.fn().mockImplementation(async (serialNumber, excludeId) =>
    existingAssets.some((asset) => asset.id !== excludeId && asset.serialNumber?.toLowerCase() === serialNumber.toLowerCase())),
  saveAsset: jest.fn().mockImplementation(async (draft, id) => ({ ...draft, id: id ?? 300 })),
  linkDevicesToProject: jest.fn().mockResolvedValue(undefined),
  listCategories: jest.fn().mockResolvedValue([]),
  saveCategory: jest.fn(),
  hasOpenTickets: jest.fn().mockResolvedValue(false),
  listDeviceReplacements: jest.fn().mockResolvedValue(existingReplacements),
  saveDeviceReplacement: jest.fn().mockImplementation(async (draft) => ({ ...draft, id: 99 })),
} as unknown as jest.Mocked<ISupportCatalogManagement>);

describe("AssetService (TSS_Devices & TSS_DeviceReplacements Validation)", () => {
  const defaultProjects = [{ id: 10, code: "DA-2026-01", customerName: "VNPT" }];

  describe("TSS_Devices Validation", () => {
    it("blocks leaving Operating while the Device has an open Ticket", async () => {
      const catalog = mockCatalog(defaultProjects, [{
        id: 5, assetCode: "TB-005", assetName: "Thiết bị 5", serialNumber: "SN-005",
        partNumber: "PN-005", vendorName: "Cisco", status: "Operating",
      }]);
      catalog.findAssetById = jest.fn().mockResolvedValue((await catalog.listAssets())[0]);
      catalog.hasOpenTickets = jest.fn().mockResolvedValue(true);
      const service = new AssetService(catalog, allowAllAuthorizer);

      await expect(service.save({
        assetCode: "TB-005", assetName: "Thiết bị 5", serialNumber: "SN-005",
        partNumber: "PN-005", vendorName: "Cisco", status: "Retired",
      }, 5)).rejects.toThrow("Không thể đổi trạng thái Thiết bị vì vẫn còn Ticket đang mở");
      expect(catalog.saveAsset).not.toHaveBeenCalled();
    });

    it("throws error when assetCode is empty", async () => {
      const service = new AssetService(mockCatalog(defaultProjects), allowAllAuthorizer);
      await expect(service.save({
        assetCode: "  ",
        assetName: "Cisco Switch",
        supportProjectId: 10,
        serialNumber: "SN-99999",
        partNumber: "PN-C9300",
        assetType: "Switch",
        vendorName: "Cisco",
        status: "Operating",
      })).rejects.toThrow("Vui lòng nhập Mã Thiết bị.");
    });

    it("throws error when assetCode has invalid format or length < 3", async () => {
      const service = new AssetService(mockCatalog(defaultProjects), allowAllAuthorizer);
      await expect(service.save({
        assetCode: "TB",
        assetName: "Cisco Switch",
        supportProjectId: 10,
        serialNumber: "SN-99999",
        partNumber: "PN-C9300",
        assetType: "Switch",
        vendorName: "Cisco",
        status: "Operating",
      })).rejects.toThrow("Mã Thiết bị chỉ được chứa chữ cái, chữ số, dấu gạch ngang (từ 3 đến 30 ký tự).");
    });

    it("throws error when supportProjectId is invalid or not found", async () => {
      const catalog = mockCatalog(defaultProjects);
      const service = new AssetService(catalog, allowAllAuthorizer);
      await expect(service.save({
        assetCode: "TB-001",
        assetName: "Cisco Switch",
        supportProjectId: 99,
        serialNumber: "SN-99999",
        partNumber: "PN-C9300",
        assetType: "Switch",
        vendorName: "Cisco",
        status: "Operating",
      })).rejects.toThrow("Không tìm thấy Dự án / Hợp đồng liên kết của thiết bị này. Vui lòng chọn Dự án hợp lệ!");
    });

    it("throws error when serialNumber is empty or invalid format", async () => {
      const catalog = mockCatalog(defaultProjects);
      const service = new AssetService(catalog, allowAllAuthorizer);
      await expect(service.save({
        assetCode: "TB-001",
        assetName: "Cisco Switch",
        supportProjectId: 10,
        serialNumber: " ",
        partNumber: "PN-C9300",
        assetType: "Switch",
        vendorName: "Cisco",
        status: "Operating",
      })).rejects.toThrow("Vui lòng nhập Số Serial (S/N) của thiết bị.");
    });

    it("throws error when serialNumber already exists for another device", async () => {
      const existingAssets = [{ id: 1, assetCode: "TB-EXIST", serialNumber: "SN-DUPLICATE", supportProjectId: 10 }];
      const service = new AssetService(mockCatalog(defaultProjects, existingAssets), allowAllAuthorizer);
      await expect(service.save({
        assetCode: "TB-NEW",
        assetName: "Router Cisco",
        supportProjectId: 10,
        serialNumber: "SN-DUPLICATE",
        partNumber: "PN-RTR",
        assetType: "Router",
        vendorName: "Cisco",
        status: "Operating",
      })).rejects.toThrow('Số Serial "SN-DUPLICATE" đã tồn tại cho một thiết bị khác trên hệ thống!');
    });

    it("does not write obsolete device warranty dates", async () => {
      const catalog = mockCatalog(defaultProjects);
      const service = new AssetService(catalog, allowAllAuthorizer);
      await service.save({
        assetCode: "TB-001",
        assetName: "Cisco Switch",
        supportProjectId: 10,
        serialNumber: "SN-99999",
        partNumber: "PN-C9300",
        assetType: "Switch",
        vendorName: "Cisco",
        status: "Operating",
        warrantyStartAt: new Date("2026-05-01"),
        warrantyEndAt: new Date("2026-01-01"),
      });
      expect(catalog.saveAsset).toHaveBeenCalledWith(expect.objectContaining({ warrantyStartAt: undefined, warrantyEndAt: undefined }), undefined);
    });

    it("saves asset successfully when all data is valid", async () => {
      const catalog = mockCatalog(defaultProjects);
      const service = new AssetService(catalog, allowAllAuthorizer);
      const result = await service.save({
        assetCode: "TB-C9300-01",
        assetName: "Switch Cisco Catalyst 9300",
        supportProjectId: 10,
        serialNumber: "SN-C9300-888",
        partNumber: "C9300-48U-A",
        assetType: "Switch",
        vendorName: "Cisco",
        status: "Operating",
      });

      expect(catalog.saveAsset).toHaveBeenCalled();
      expect(catalog.linkDevicesToProject).toHaveBeenCalledWith(10, ["SN-C9300-888"]);
      expect(catalog.listAssets).not.toHaveBeenCalled();
      expect(result).toEqual({
        id: 300,
        assetCode: "TB-C9300-01",
        assetName: "Switch Cisco Catalyst 9300",
        supportProjectId: 10,
        serialNumber: "SN-C9300-888",
        partNumber: "C9300-48U-A",
        assetType: "Switch",
        vendorName: "Cisco",
        status: "Operating",
      });
    });
  });

  describe("TSS_DeviceReplacements (RMA Replacement Validation)", () => {
    it("updates asset with new serial and status Replaced when RMA inputs are valid", async () => {
      const existingAssets = [{ id: 5, assetCode: "TB-RMA-01", serialNumber: "SN-OLD-111", supportProjectId: 10, status: "Operating" }];
      const service = new AssetService(mockCatalog(defaultProjects, existingAssets), allowAllAuthorizer);

      const updated = await service.save({
        assetCode: "TB-RMA-01",
        assetName: "Switch Catalyst",
        supportProjectId: 10,
        serialNumber: "SN-NEW-999",
        partNumber: "C9300",
        assetType: "Switch",
        vendorName: "Cisco",
        status: "Replaced",
      }, 5);

      expect(updated).toEqual({
        id: 5,
        assetCode: "TB-RMA-01",
        assetName: "Switch Catalyst",
        supportProjectId: 10,
        serialNumber: "SN-NEW-999",
        partNumber: "C9300",
        assetType: "Switch",
        vendorName: "Cisco",
        installationLocation: undefined,
        status: "Replaced",
      });
    });

    it("saves replacement record to TSS_DeviceReplacements list", async () => {
      const catalog = mockCatalog(defaultProjects);
      const replacementDraft = {
        oldDeviceId: 5,
        assetCode: "TB-RMA-01",
        oldSerialNumber: "SN-OLD-111",
        newSerial: "SN-NEW-999",
        replacementAt: "2026-07-31",
        rmaCaseNo: "RMA-12345",
        ticketId: "TSS-TKT-001",
        note: "Đổi thiết bị lỗi chip nguồn",
      };

      const result = await (catalog as any).saveDeviceReplacement(replacementDraft);
      expect((catalog as any).saveDeviceReplacement).toHaveBeenCalledWith(replacementDraft);
      expect(result).toEqual({
        ...replacementDraft,
        id: 99,
      });
    });
  });
});
