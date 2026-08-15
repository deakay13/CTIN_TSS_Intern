import AssetService from "@features/supportCatalog/services/AssetService";
import SupportCategoryManagementService from "@features/supportCatalog/services/SupportCategoryManagementService";
import type { ISupportCatalogManagement } from "@features/supportCatalog/models/ISupportCatalogManagement";

const allowAllAuthorizer = { require: jest.fn() };

const catalog = (): jest.Mocked<ISupportCatalogManagement> => ({
  listProjects: jest.fn().mockResolvedValue([{ id: 10, code: "HTKT-N-01", customerName: "North", owningRegion: "North", customerServiceStartAt: new Date(), customerServiceEndAt: new Date("2027-01-01"), isActive: true }]),
  saveProject: jest.fn(),
  listAssets: jest.fn().mockResolvedValue([]),
  saveAsset: jest.fn().mockImplementation(async (draft) => ({ ...draft, id: 1 })),
  listCategories: jest.fn().mockResolvedValue([{ id: 1, code: "NETWORK", name: "Network", isActive: true }]),
  saveCategory: jest.fn().mockImplementation(async (draft) => ({ ...draft, id: 2 })),
});

describe("catalog management services", () => {
  it("does not allow an asset to reference an unknown support project", async () => {
    const service = new AssetService(catalog(), allowAllAuthorizer);

    await expect(service.save({
      assetCode: "asset-01",
      assetName: "Asset 01",
      assetType: "Switch",
      vendorName: "Cisco",
      partNumber: "PN-01",
      serialNumber: "SN-01",
      supportProjectId: 999,
      status: "Operating",
    })).rejects.toThrow("Không tìm thấy Dự án / Hợp đồng liên kết của thiết bị này.");
  });

  it("normalizes a category code and prevents duplicate codes", async () => {
    const repository = catalog();
    const service = new SupportCategoryManagementService(repository, allowAllAuthorizer);

    await expect(service.save({ code: " network ", name: "Network layer", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow('Mã Khách hàng "NETWORK" đã tồn tại trên hệ thống. Vui lòng nhập mã khác!');
  });
});
