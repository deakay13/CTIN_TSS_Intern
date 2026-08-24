import CatalogExcelTemplateService from "@features/supportCatalog/services/CatalogExcelTemplateService";

describe("CatalogExcelTemplateService (Excel Template Generation)", () => {
  it("returns correct template schema for Customers", () => {
    const template = CatalogExcelTemplateService.getTemplate("customers");
    expect(template.entityType).toBe("customers");
    expect(template.title).toBe("Danh mục Khách hàng");
    expect(template.fileName).toBe("Mau_Import_KhachHang.xlsx");
    expect(template.columns).toHaveLength(7);
    expect(template.columns[0].key).toBe("code");
    expect(template.columns[0].required).toBe(true);
  });

  it("returns correct template schema for Projects", () => {
    const template = CatalogExcelTemplateService.getTemplate("projects");
    expect(template.entityType).toBe("projects");
    expect(template.title).toBe("Danh mục Dự án");
    expect(template.fileName).toBe("Mau_Import_DuAn.xlsx");
    expect(template.columns).toHaveLength(10);
    expect(template.columns[0].key).toBe("code");
    expect(template.columns[6].key).toBe("customerCode");
    expect(template.columns.map((column) => column.key)).not.toEqual(expect.arrayContaining([
      "vendorID",
      "vendorServiceStartAt",
      "vendorServiceEndAt",
      "vendorWarning",
    ]));
  });

  it("returns correct template schema for Assets", () => {
    const template = CatalogExcelTemplateService.getTemplate("assets");
    expect(template.entityType).toBe("assets");
    expect(template.title).toBe("Danh mục Thiết bị");
    expect(template.fileName).toBe("Mau_Import_ThietBi.xlsx");
    expect(template.columns).toHaveLength(8);
    expect(template.columns[0].key).toBe("assetCode");
    expect(template.columns[1].key).toBe("assetName");
  });

  it("executes downloadTemplate without throws using mocked global objects", async () => {
    const originalURL = global.URL;
    const originalBlob = global.Blob;

    global.URL.createObjectURL = jest.fn().mockReturnValue("blob:http://localhost/mock-url");
    global.URL.revokeObjectURL = jest.fn();

    const linkClickMock = jest.fn();
    const originalDocument = global.document;

    const mockAnchor = { href: "", download: "", click: linkClickMock, setAttribute: jest.fn() };
    const originalCreateElement = global.document.createElement;
    global.document.createElement = jest.fn().mockReturnValue(mockAnchor) as any;

    await expect(CatalogExcelTemplateService.downloadTemplate("customers")).resolves.not.toThrow();
    expect(linkClickMock).toHaveBeenCalled();

    global.URL = originalURL;
    global.Blob = originalBlob;
    (global as any).document = originalDocument;
  });
});
