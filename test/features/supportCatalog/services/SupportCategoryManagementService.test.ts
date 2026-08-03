import SupportCategoryManagementService from "@features/supportCatalog/services/SupportCategoryManagementService";
import type { ISupportCatalogManagement } from "@features/supportCatalog/models/ISupportCatalogManagement";

const mockCatalog = (existingCategories: any[] = []): jest.Mocked<ISupportCatalogManagement> => ({
  listProjects: jest.fn().mockResolvedValue([]),
  saveProject: jest.fn(),
  listAssets: jest.fn().mockResolvedValue([]),
  saveAsset: jest.fn(),
  listCategories: jest.fn().mockResolvedValue(existingCategories),
  saveCategory: jest.fn().mockImplementation(async (draft, id) => ({ ...draft, id: id ?? 100 })),
});

describe("SupportCategoryManagementService (TSS_Customers Validation)", () => {
  it("throws error when code is empty", async () => {
    const service = new SupportCategoryManagementService(mockCatalog());
    await expect(service.save({ code: "  ", name: "VNPT", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow("Vui lòng nhập Mã Khách hàng.");
  });

  it("throws error when code has invalid format or length < 3", async () => {
    const service = new SupportCategoryManagementService(mockCatalog());
    await expect(service.save({ code: "KH", name: "VNPT", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow("Mã Khách hàng chỉ được chứa chữ cái, chữ số, dấu gạch ngang (từ 3 đến 20 ký tự).");

    await expect(service.save({ code: "KH@VNPT#", name: "VNPT", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow("Mã Khách hàng chỉ được chứa chữ cái, chữ số, dấu gạch ngang (từ 3 đến 20 ký tự).");
  });

  it("throws error when name is empty or length < 2", async () => {
    const service = new SupportCategoryManagementService(mockCatalog());
    await expect(service.save({ code: "KH-VNPT", name: " ", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow("Vui lòng nhập Tên Khách hàng.");

    await expect(service.save({ code: "KH-VNPT", name: "V", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow("Tên Khách hàng phải từ 2 đến 200 ký tự.");
  });

  it("throws error when region is empty", async () => {
    const service = new SupportCategoryManagementService(mockCatalog());
    await expect(service.save({ code: "KH-VNPT", name: "VNPT", region: "  ", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow("Vui lòng chọn Khu vực hợp lệ.");
  });

  it("throws error when serviceGroup is empty", async () => {
    const service = new SupportCategoryManagementService(mockCatalog());
    await expect(service.save({ code: "KH-VNPT", name: "VNPT", region: "Toàn quốc", serviceGroup: " ", isActive: true }))
      .rejects.toThrow("Vui lòng chọn Nhóm dịch vụ hợp lệ.");
  });

  it("throws error when code is duplicate (case-insensitive)", async () => {
    const existing = [{ id: 1, code: "KH-VNPT", name: "Tập đoàn VNPT", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }];
    const service = new SupportCategoryManagementService(mockCatalog(existing));

    await expect(service.save({ code: "kh-vnpt", name: "VNPT Telecom", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow('Mã Khách hàng "KH-VNPT" đã tồn tại trên hệ thống. Vui lòng nhập mã khác!');
  });

  it("saves successfully when all data fields are valid", async () => {
    const service = new SupportCategoryManagementService(mockCatalog());
    const result = await service.save({
      code: " kh-mobifone ",
      name: " Tổng Công ty Mobifone ",
      region: " Toàn quốc ",
      serviceGroup: " Warranty ",
      isActive: true,
    });

    expect(result).toEqual({
      id: 100,
      code: "KH-MOBIFONE",
      name: "Tổng Công ty Mobifone",
      region: "Toàn quốc",
      serviceGroup: "Warranty",
      isActive: true,
    });
  });
});
