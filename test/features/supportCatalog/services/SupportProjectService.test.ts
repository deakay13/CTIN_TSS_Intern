import SupportProjectService from "@features/supportCatalog/services/SupportProjectService";
import type { ISupportCatalogManagement } from "@features/supportCatalog/models/ISupportCatalogManagement";

const allowAllAuthorizer = { require: jest.fn() };

const mockCatalog = (existingProjects: any[] = []): jest.Mocked<ISupportCatalogManagement> => ({
  listProjects: jest.fn().mockResolvedValue(existingProjects),
  saveProject: jest.fn().mockImplementation(async (draft, id) => ({ ...draft, id: id ?? 200 })),
  listAssets: jest.fn().mockResolvedValue([]),
  saveAsset: jest.fn(),
  listCategories: jest.fn().mockResolvedValue([]),
  saveCategory: jest.fn(),
  hasOpenTickets: jest.fn().mockResolvedValue(false),
});

describe("SupportProjectService (TSS_Projects Validation)", () => {
  const validStart = new Date("2026-01-01");
  const validEnd = new Date("2026-12-31");

  it("delegates an additive Device update to the concurrency-safe catalog command", async () => {
    const catalog = mockCatalog();
    catalog.addDeviceIdsToProject = jest.fn().mockResolvedValue({ id: 10, deviceIds: [21, 22] });
    const service = new SupportProjectService(catalog, allowAllAuthorizer);

    await expect(service.addDeviceIdsToProject(10, [22])).resolves.toEqual(
      expect.objectContaining({ id: 10, deviceIds: [21, 22] }),
    );
    expect(catalog.addDeviceIdsToProject).toHaveBeenCalledWith(10, [22]);
  });

  it("blocks deactivation while the Project has an open Ticket", async () => {
    const existing = [{
      id: 10, code: "DA-VNPT-2026", projectName: "Dự án VNPT", customerName: "VNPT",
      customerServiceStartAt: validStart, customerServiceEndAt: validEnd,
      administrativeIsActive: true, isActive: true, etag: 'W/"2"',
    }];
    const catalog = mockCatalog(existing);
    catalog.hasOpenTickets = jest.fn().mockResolvedValue(true);
    const service = new SupportProjectService(catalog, allowAllAuthorizer);

    await expect(service.save({
      ...existing[0], administrativeIsActive: false,
    }, 10)).rejects.toThrow("Không thể ngừng áp dụng Dự án vì vẫn còn Ticket đang mở");
    expect(catalog.saveProject).not.toHaveBeenCalled();
  });

  it("blocks removing a Device used by an open Ticket for the same Project", async () => {
    const existing = [{
      id: 10, code: "DA-VNPT-2026", projectName: "Dự án VNPT", customerName: "VNPT",
      customerServiceStartAt: validStart, customerServiceEndAt: validEnd,
      deviceIds: [21, 22], administrativeIsActive: true, isActive: true, etag: 'W/"2"',
    }];
    const catalog = mockCatalog(existing);
    catalog.hasOpenTickets = jest.fn().mockImplementation(async (reference) => reference.deviceId === 22);
    const service = new SupportProjectService(catalog, allowAllAuthorizer);

    await expect(service.save({ ...existing[0], deviceIds: [21] }, 10))
      .rejects.toThrow("Không thể bỏ Thiết bị #22 khỏi Dự án");
    expect(catalog.hasOpenTickets).toHaveBeenCalledWith({ projectId: 10, deviceId: 22 });
    expect(catalog.saveProject).not.toHaveBeenCalled();
  });


  it("throws error when code is empty", async () => {
    const service = new SupportProjectService(mockCatalog(), allowAllAuthorizer);
    await expect(service.save({
      code: "  ",
      projectName: "Dự án VNPT",
      customerName: "Tập đoàn VNPT",
      owningRegion: "North",
      customerServiceStartAt: validStart,
      customerServiceEndAt: validEnd,
      isActive: true,
    })).rejects.toThrow("Vui lòng nhập Mã Dự án.");
  });

  it("throws error when code has invalid format or length < 3", async () => {
    const service = new SupportProjectService(mockCatalog(), allowAllAuthorizer);
    await expect(service.save({
      code: "DA",
      projectName: "Dự án VNPT",
      customerName: "Tập đoàn VNPT",
      owningRegion: "North",
      customerServiceStartAt: validStart,
      customerServiceEndAt: validEnd,
      isActive: true,
    })).rejects.toThrow("Mã Dự án chỉ được chứa chữ cái, chữ số, dấu gạch ngang (từ 3 đến 30 ký tự).");
  });

  it("throws error when customerName is empty", async () => {
    const service = new SupportProjectService(mockCatalog(), allowAllAuthorizer);
    await expect(service.save({
      code: "DA-VNPT-2026",
      projectName: "Dự án VNPT",
      customerName: "  ",
      owningRegion: "North",
      customerServiceStartAt: validStart,
      customerServiceEndAt: validEnd,
      isActive: true,
    })).rejects.toThrow("Vui lòng chọn Khách hàng sở hữu dự án.");
  });

  it("throws error when customerServiceEndAt is before customerServiceStartAt", async () => {
    const service = new SupportProjectService(mockCatalog(), allowAllAuthorizer);
    await expect(service.save({
      code: "DA-VNPT-2026",
      projectName: "Dự án VNPT",
      customerName: "Tập đoàn VNPT",
      owningRegion: "North",
      customerServiceStartAt: new Date("2026-12-31"),
      customerServiceEndAt: new Date("2026-01-01"),
      isActive: true,
    })).rejects.toThrow("Ngày kết thúc dịch vụ không thể trước ngày bắt đầu.");
  });

  it("saves a license or software project without a Device", async () => {
    const service = new SupportProjectService(mockCatalog(), allowAllAuthorizer);
    await expect(service.save({
      code: "DA-VNPT-2026",
      projectName: "Dự án VNPT",
      customerName: "Tập đoàn VNPT",
      owningRegion: "North",
      customerServiceStartAt: validStart,
      customerServiceEndAt: validEnd,
      isActive: true,
    })).resolves.toEqual(expect.objectContaining({ code: "DA-VNPT-2026" }));
  });

  it("throws error when code is duplicate (case-insensitive)", async () => {
    const existing = [{ id: 10, code: "DA-VNPT-2026", projectName: "Dự án VNPT", customerName: "VNPT", owningRegion: "North", customerServiceStartAt: validStart, customerServiceEndAt: validEnd, isActive: true }];
    const service = new SupportProjectService(mockCatalog(existing), allowAllAuthorizer);

    await expect(service.save({
      code: "da-vnpt-2026",
      projectName: "Dự án VNPT Mới",
      customerName: "Tập đoàn VNPT",
      owningRegion: "North",
      customerServiceStartAt: validStart,
      customerServiceEndAt: validEnd,
      deviceIds: [21],
      isActive: true,
    })).rejects.toThrow('Mã Dự án "DA-VNPT-2026" đã tồn tại trên hệ thống. Vui lòng nhập mã khác!');
  });

  it("throws error when activating project with an inactive customer (Rule 4)", async () => {
    const catalog = mockCatalog();
    catalog.listCategories.mockResolvedValue([
      { id: 1, code: "KH-VNPT", name: "VNPT Inactive", region: "North", serviceGroup: "Warranty", isActive: false },
    ]);
    const service = new SupportProjectService(catalog, allowAllAuthorizer);

    await expect(service.save({
      code: "DA-VNPT-2026",
      projectName: "Dự án VNPT",
      customerName: "1",
      owningRegion: "North",
      customerServiceStartAt: validStart,
      customerServiceEndAt: validEnd,
      deviceIds: [21],
      isActive: true,
    })).rejects.toThrow('Không thể kích hoạt Dự án vì Khách hàng "VNPT Inactive" đang ở trạng thái Ngưng áp dụng (Inactive). Vui lòng kích hoạt Khách hàng trước!');
  });

  it("saves project successfully when all fields are valid", async () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 7, 26));
    try {
      const service = new SupportProjectService(mockCatalog(), allowAllAuthorizer);
      const result = await service.save({
        code: " da-mobifone-2026 ",
        projectName: " Dự án Bảo trì Mobifone ",
        customerName: " Mobifone ",
        owningRegion: "North",
        customerServiceStartAt: validStart,
        customerServiceEndAt: validEnd,
        deviceIds: [21],
        isActive: true,
      });

      expect(result).toEqual({
        id: 200,
        administrativeIsActive: true,
        code: "DA-MOBIFONE-2026",
        projectName: "Dự án Bảo trì Mobifone",
        customerName: "Mobifone",
        owningRegion: "North",
        customerServiceStartAt: validStart,
        customerServiceEndAt: validEnd,
        customerWarning: "ACTIVE",
        deviceIds: [21],
        isActive: true,
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it("inherits the indexed project region from the selected customer", async () => {
    const catalog = mockCatalog();
    catalog.listCategories.mockResolvedValue([
      { id: 1, code: "KH-VNPT", name: "VNPT", region: "Miền Bắc", isActive: true },
    ]);
    const service = new SupportProjectService(catalog, allowAllAuthorizer);

    await service.save({
      code: "DA-VNPT-REGION",
      projectName: "Dự án theo khu vực Khách hàng",
      customerName: "1",
      customerServiceStartAt: validStart,
      customerServiceEndAt: validEnd,
      deviceIds: [21],
      isActive: true,
    });

    expect(catalog.saveProject).toHaveBeenCalledWith(
      expect.objectContaining({ owningRegion: "Miền Bắc" }),
      undefined,
    );
  });

  it("recalculates the customer warning before saving a project", async () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 7, 26));
    const catalog = mockCatalog();
    const service = new SupportProjectService(catalog, allowAllAuthorizer);

    try {
      await service.save({
        code: "DA-WARNING-2026",
        projectName: "Dự án cần cảnh báo",
        customerName: "Mobifone",
        customerServiceStartAt: new Date(2026, 0, 1),
        customerServiceEndAt: new Date(2026, 9, 10),
        customerWarning: "Giá trị nhập tay",
        deviceIds: [21],
      });

      expect(catalog.saveProject).toHaveBeenCalledWith(
        expect.objectContaining({ customerWarning: "WARNING" }),
        undefined,
      );
    } finally {
      jest.useRealTimers();
    }
  });
});
