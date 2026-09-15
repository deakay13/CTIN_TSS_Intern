import SupportCategoryManagementService from "@features/supportCatalog/services/SupportCategoryManagementService";
import type { ISupportCatalogManagement } from "@features/supportCatalog/models/ISupportCatalogManagement";

const allowAllAuthorizer = { require: jest.fn() };

const mockCatalog = (existingCategories: any[] = []): jest.Mocked<ISupportCatalogManagement> => ({
  listProjects: jest.fn().mockResolvedValue([]),
  saveProject: jest.fn(),
  listAssets: jest.fn().mockResolvedValue([]),
  saveAsset: jest.fn(),
  listCategories: jest.fn().mockResolvedValue(existingCategories),
  saveCategory: jest.fn().mockImplementation(async (draft, id) => ({ ...draft, id: id ?? 100 })),
  hasActiveProjectsForCustomer: jest.fn().mockResolvedValue(false),
  hasOpenTickets: jest.fn().mockResolvedValue(false),
});

describe("SupportCategoryManagementService (TSS_Customers Validation)", () => {
  it("blocks deactivation while the Customer still has an active Project", async () => {
    const catalog = mockCatalog([
      { id: 1, code: "KH-A", name: "Khách hàng A", region: "Toàn quốc", serviceGroup: "Hỗ trợ", isActive: true },
    ]);
    catalog.hasActiveProjectsForCustomer = jest.fn().mockResolvedValue(true);
    catalog.hasOpenTickets = jest.fn().mockResolvedValue(false);
    const service = new SupportCategoryManagementService(catalog, allowAllAuthorizer);

    await expect(service.save({
      code: "KH-A", name: "Khách hàng A", region: "Toàn quốc", serviceGroup: "Hỗ trợ", isActive: false,
    }, 1)).rejects.toThrow("vẫn còn Dự án đang hoặc sắp có hiệu lực");
    expect(catalog.saveCategory).not.toHaveBeenCalled();
  });

  it("blocks deactivation while the Customer still has an open Ticket", async () => {
    const catalog = mockCatalog([
      { id: 1, code: "KH-A", name: "Khách hàng A", region: "Toàn quốc", serviceGroup: "Hỗ trợ", isActive: true },
    ]);
    catalog.hasActiveProjectsForCustomer = jest.fn().mockResolvedValue(false);
    catalog.hasOpenTickets = jest.fn().mockResolvedValue(true);
    const service = new SupportCategoryManagementService(catalog, allowAllAuthorizer);

    await expect(service.save({
      code: "KH-A", name: "Khách hàng A", region: "Toàn quốc", serviceGroup: "Hỗ trợ", isActive: false,
    }, 1)).rejects.toThrow("vẫn còn Ticket đang mở");
    expect(catalog.saveCategory).not.toHaveBeenCalled();
  });

  it("throws error when code is empty", async () => {
    const service = new SupportCategoryManagementService(mockCatalog(), allowAllAuthorizer);
    await expect(service.save({ code: "  ", name: "VNPT", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow("Vui lòng nhập Mã Khách hàng.");
  });

  it("throws error when code has invalid format or length < 3", async () => {
    const service = new SupportCategoryManagementService(mockCatalog(), allowAllAuthorizer);
    await expect(service.save({ code: "KH", name: "VNPT", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow("Mã Khách hàng chỉ được chứa chữ cái, chữ số, dấu gạch ngang (từ 3 đến 20 ký tự).");

    await expect(service.save({ code: "KH@VNPT#", name: "VNPT", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow("Mã Khách hàng chỉ được chứa chữ cái, chữ số, dấu gạch ngang (từ 3 đến 20 ký tự).");
  });

  it("throws error when name is empty or length < 2", async () => {
    const service = new SupportCategoryManagementService(mockCatalog(), allowAllAuthorizer);
    await expect(service.save({ code: "KH-VNPT", name: " ", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow("Vui lòng nhập Tên Khách hàng.");

    await expect(service.save({ code: "KH-VNPT", name: "V", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow("Tên Khách hàng phải từ 2 đến 200 ký tự.");
  });

  it("throws error when region is empty", async () => {
    const service = new SupportCategoryManagementService(mockCatalog(), allowAllAuthorizer);
    await expect(service.save({ code: "KH-VNPT", name: "VNPT", region: "  ", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow("Vui lòng chọn Khu vực hợp lệ.");
  });

  it("throws error when serviceGroup is empty", async () => {
    const service = new SupportCategoryManagementService(mockCatalog(), allowAllAuthorizer);
    await expect(service.save({ code: "KH-VNPT", name: "VNPT", region: "Toàn quốc", serviceGroup: " ", isActive: true }))
      .rejects.toThrow("Vui lòng chọn Nhóm dịch vụ hợp lệ.");
  });

  it("throws error when code is duplicate (case-insensitive)", async () => {
    const existing = [{ id: 1, code: "KH-VNPT", name: "Tập đoàn VNPT", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }];
    const service = new SupportCategoryManagementService(mockCatalog(existing), allowAllAuthorizer);

    await expect(service.save({ code: "kh-vnpt", name: "VNPT Telecom", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true }))
      .rejects.toThrow('Mã Khách hàng "KH-VNPT" đã tồn tại trên hệ thống. Vui lòng nhập mã khác!');
  });

  it("rejects a duplicate email without saving", async () => {
    const catalog = mockCatalog([
      { id: 1, code: "KH-A", name: "Khách hàng A", email: "minhnv@ctin.vn", region: "Toàn quốc", serviceGroup: "Hỗ trợ", isActive: true },
    ]);
    const service = new SupportCategoryManagementService(catalog, allowAllAuthorizer);

    await expect(service.save({
      code: "KH-B",
      name: "Khách hàng B",
      email: " MINHNV@CTIN.VN ",
      region: "Toàn quốc",
      serviceGroup: "Hỗ trợ",
      isActive: true,
    })).rejects.toThrow('Email "MINHNV@CTIN.VN" đã được sử dụng cho một khách hàng khác. Vui lòng nhập email khác.');

    expect(catalog.saveCategory).not.toHaveBeenCalled();
  });

  it("allows a customer to retain its own email when editing", async () => {
    const catalog = mockCatalog([
      { id: 1, code: "KH-A", name: "Khách hàng A", email: "minhnv@ctin.vn", region: "Toàn quốc", serviceGroup: "Hỗ trợ", isActive: true },
    ]);
    const service = new SupportCategoryManagementService(catalog, allowAllAuthorizer);

    await expect(service.save({
      code: "KH-A",
      name: "Khách hàng A",
      email: " MINHNV@CTIN.VN ",
      region: "Toàn quốc",
      serviceGroup: "Hỗ trợ",
      isActive: true,
    }, 1)).resolves.toMatchObject({ email: "MINHNV@CTIN.VN" });
  });

  it("saves successfully when all data fields are valid", async () => {
    const service = new SupportCategoryManagementService(mockCatalog(), allowAllAuthorizer);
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
