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
});
