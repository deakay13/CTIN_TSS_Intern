import AssetService from "@features/supportCatalog/services/AssetService";
import { MdmAuthorizationError } from "@features/supportCatalog/services/MdmAccessService";
import SupportCategoryManagementService from "@features/supportCatalog/services/SupportCategoryManagementService";
import SupportProjectService from "@features/supportCatalog/services/SupportProjectService";
import { MDM_PERMISSION_ACTION_CODES } from "@features/supportCatalog/constants";
import type { ISupportCatalogManagement } from "@features/supportCatalog/models/ISupportCatalogManagement";

const catalog = (): jest.Mocked<ISupportCatalogManagement> => ({
  listProjects: jest.fn().mockResolvedValue([{ id: 10, code: "DA-01" }]),
  saveProject: jest.fn().mockImplementation(async (draft, id) => ({ ...draft, id: id || 1 })),
  listAssets: jest.fn().mockResolvedValue([]),
  saveAsset: jest.fn().mockImplementation(async (draft, id) => ({ ...draft, id: id || 1 })),
  listCategories: jest.fn().mockResolvedValue([]),
  saveCategory: jest.fn().mockImplementation(async (draft, id) => ({ ...draft, id: id || 1 })),
});

const deniedAuthorizer = {
  require: jest.fn((actionCode) => {
    throw new MdmAuthorizationError(actionCode);
  }),
};

describe("MDM catalog authorization", () => {
  beforeEach(() => deniedAuthorizer.require.mockClear());

  it("requires the customer manage action before saving a customer", async () => {
    const repository = catalog();
    const service = new SupportCategoryManagementService(repository, deniedAuthorizer);

    await expect(service.save({
      code: "KH-01", name: "Khách hàng 01", region: "Toàn quốc", serviceGroup: "Hỗ trợ", isActive: true,
    })).rejects.toThrow(MdmAuthorizationError);

    expect(deniedAuthorizer.require).toHaveBeenCalledWith(MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_MANAGE);
    expect(repository.saveCategory).not.toHaveBeenCalled();
  });

  it("requires the import action instead of a manage action for customer and project imports", async () => {
    const customerService = new SupportCategoryManagementService(catalog(), deniedAuthorizer);
    const projectService = new SupportProjectService(catalog(), deniedAuthorizer);

    await expect(customerService.import({
      code: "KH-01", name: "Khách hàng 01", region: "Toàn quốc", serviceGroup: "Hỗ trợ", isActive: true,
    })).rejects.toThrow(MdmAuthorizationError);
    await expect(projectService.import({
      code: "DA-01", projectName: "Dự án 01", customerName: "KH-01", owningRegion: "North",
      customerServiceStartAt: new Date("2026-01-01"), customerServiceEndAt: new Date("2027-01-01"), isActive: true,
    })).rejects.toThrow(MdmAuthorizationError);

    expect(deniedAuthorizer.require).toHaveBeenNthCalledWith(1, MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE);
    expect(deniedAuthorizer.require).toHaveBeenNthCalledWith(2, MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE);
  });

  it("requires the import action for device import and serial replace for RMA", async () => {
    const service = new AssetService(catalog(), deniedAuthorizer);
    const draft = {
      assetCode: "TB-01", assetName: "Thiết bị 01", supportProjectId: 10, serialNumber: "SN-NEW-01",
      partNumber: "PN-01", assetType: "Switch", vendorName: "Cisco", status: "Replaced" as const,
    };

    await expect(service.import({ ...draft, status: "Operating" })).rejects.toThrow(MdmAuthorizationError);
    await expect(service.replaceSerial(draft, 1)).rejects.toThrow(MdmAuthorizationError);

    expect(deniedAuthorizer.require).toHaveBeenNthCalledWith(1, MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE);
    expect(deniedAuthorizer.require).toHaveBeenNthCalledWith(2, MDM_PERMISSION_ACTION_CODES.MDM_SERIAL_REPLACE);
  });
});
