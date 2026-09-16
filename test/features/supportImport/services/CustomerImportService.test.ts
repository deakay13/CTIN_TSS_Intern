import type {
  ICustomerImportExisting,
  ICustomerImportRepository,
} from "@features/supportImport/models/ICustomerImport";
import CustomerImportService from "@features/supportImport/services/CustomerImportService";

const existing: ICustomerImportExisting = {
  id: 10,
  code: "KH001",
  name: "Công ty cũ",
  phone: "0901000000",
  email: "old@example.com",
  region: "Miền Bắc",
  serviceGroup: "Bảo hành",
  isActive: false,
};

const createRepository = (): jest.Mocked<ICustomerImportRepository> => ({
  listCustomers: jest.fn().mockResolvedValue([existing]),
  getRegionChoices: jest.fn().mockResolvedValue(["Miền Bắc", "Miền Trung", "Miền Nam", "Toàn quốc"]),
  getServiceGroupChoices: jest.fn().mockResolvedValue(["Bảo hành", "Sau dự án", "Hỗ trợ"]),
  createCustomer: jest.fn().mockResolvedValue(undefined),
  updateCustomer: jest.fn().mockResolvedValue(undefined),
});

describe("CustomerImportService", () => {
  it("preserves blank cells and previews only fields that actually change", () => {
    const service = new CustomerImportService(createRepository());
    const preview = service.buildPreview([
      {
        sourceRow: 2,
        code: "kh001",
        name: "Công ty mới",
        phone: "",
        email: "",
        region: "",
        serviceGroup: "",
      },
    ], [existing], ["Miền Bắc", "Miền Nam"], ["Bảo hành", "Hỗ trợ"]);

    expect(preview.rows[0]).toMatchObject({
      status: "update",
      existingId: 10,
      values: {
        code: "KH001",
        name: "Công ty mới",
        phone: "0901000000",
        email: "old@example.com",
        region: "Miền Bắc",
        serviceGroup: "Bảo hành",
      },
    });
    expect(preview.rows[0].changes).toEqual([
      { field: "name", label: "Tên khách hàng", oldValue: "Công ty cũ", newValue: "Công ty mới" },
    ]);
  });

  it("validates duplicates and SharePoint choices before execution", () => {
    const service = new CustomerImportService(createRepository());
    const preview = service.buildPreview([
      { sourceRow: 2, code: "KH002", name: "Công ty Hai", phone: "", email: "new@example.com", region: "Miền Tây", serviceGroup: "Bảo hành" },
      { sourceRow: 3, code: "KH002", name: "Công ty Hai lặp", phone: "", email: "new@example.com", region: "Miền Bắc", serviceGroup: "Hỗ trợ" },
    ], [existing], ["Miền Bắc", "Miền Nam"], ["Bảo hành", "Hỗ trợ"]);

    expect(preview.errorCount).toBe(2);
    expect(preview.rows[0].errors.join(" ")).toContain("Mã khách hàng bị lặp");
    expect(preview.rows[0].errors.join(" ")).toContain("Khu vực");
    expect(preview.rows[1].errors.join(" ")).toContain("Email bị lặp");
  });

  it("processes valid rows independently, skips invalid rows and never updates status", async () => {
    const repository = createRepository();
    const service = new CustomerImportService(repository);
    const preview = service.buildPreview([
      { sourceRow: 2, code: "KH001", name: "Công ty mới", phone: "", email: "", region: "", serviceGroup: "" },
      { sourceRow: 3, code: "KH002", name: "Công ty Hai", phone: "0902", email: "two@example.com", region: "Miền Nam", serviceGroup: "Hỗ trợ" },
      { sourceRow: 4, code: "KH003", name: "", phone: "", email: "bad", region: "", serviceGroup: "" },
    ], [existing], ["Miền Bắc", "Miền Nam"], ["Bảo hành", "Hỗ trợ"]);

    const result = await service.execute(preview);

    expect(repository.updateCustomer).toHaveBeenCalledWith(10, [
      { field: "name", label: "Tên khách hàng", oldValue: "Công ty cũ", newValue: "Công ty mới" },
    ]);
    expect(repository.createCustomer).toHaveBeenCalledWith(expect.objectContaining({ code: "KH002" }));
    expect(result).toMatchObject({ successCount: 2, failedCount: 0, skippedCount: 1 });
  });

  it("escapes spreadsheet formulas in the result CSV", () => {
    const service = new CustomerImportService(createRepository());
    const csv = service.buildResultCsv({
      rows: [{ sourceRow: 2, code: "=CMD", status: "failed", message: "+danger" }],
      successCount: 0,
      failedCount: 1,
      skippedCount: 0,
    });

    expect(csv).toContain("'=CMD");
    expect(csv).toContain("'+danger");
  });

  it("builds template CSV and XLSX with expected headers", async () => {
    const service = new CustomerImportService(createRepository());
    const csv = service.buildTemplateCsv();
    expect(csv).toContain("CustomerCode,CustomerName,CustomerPhone,CustomerEmail,Region,ServiceGroup");

    const xlsxBuffer = await service.buildTemplateXlsx();
    expect(xlsxBuffer).toBeDefined();
    expect(xlsxBuffer.byteLength).toBeGreaterThan(0);
  });
});
