import * as ExcelJS from "exceljs";
import CatalogExcelValidatorService from "@features/supportCatalog/services/CatalogExcelValidatorService";

const createMockExcelFile = async (fileName: string, headers: string[], rows: string[][]): Promise<File> => {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("ImportData");

  worksheet.addRow(headers);
  rows.forEach((row) => worksheet.addRow(row));

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    name: fileName,
    arrayBuffer: async () => buffer,
    text: async () => "",
  } as unknown as File;
};

describe("CatalogExcelValidatorService (Excel Import Validation)", () => {
  it("validates valid customer excel file successfully (100% valid)", async () => {
    const headers = ["Mã Khách hàng (*)", "Tên Khách hàng (*)", "Khu vực", "Nhóm dịch vụ", "Trạng thái"];
    const rows = [
      ["KH-VNPT", "Tập đoàn VNPT", "Toàn quốc", "Bảo hành", "Hoạt động"],
      ["KH-MOBIFONE", "Tổng công ty Mobifone", "Miền Nam", "Hỗ trợ", "Hoạt động"],
    ];

    const file = await createMockExcelFile("KhachHang.xlsx", headers, rows);
    const summary = await CatalogExcelValidatorService.validateFile("customers", file);

    expect(summary.totalRows).toBe(2);
    expect(summary.validRows).toBe(2);
    expect(summary.invalidRows).toBe(0);
    expect(summary.rows[0].isValid).toBe(true);
    expect(summary.rows[0].data.code).toBe("KH-VNPT");
  });

  it("detects error when required fields are missing", async () => {
    const headers = ["Mã Khách hàng (*)", "Tên Khách hàng (*)", "Khu vực"];
    const rows = [
      ["  ", "Tập đoàn VNPT", "Toàn quốc"],
      ["KH-MOBIFONE", "", "Miền Nam"],
    ];

    const file = await createMockExcelFile("KhachHang.xlsx", headers, rows);
    const summary = await CatalogExcelValidatorService.validateFile("customers", file);

    expect(summary.validRows).toBe(0);
    expect(summary.invalidRows).toBe(2);
    expect(summary.rows[0].errors).toContain("Trường 'Mã Khách hàng' không được để trống.");
    expect(summary.rows[1].errors).toContain("Trường 'Tên Khách hàng' không được để trống.");
  });

  it("detects error when date format is invalid (Data Type Validation)", async () => {
    const headers = [
      "Mã Dự án (*)",
      "Tên Dự án (*)",
      "Khách hàng (*)",
      "Khu vực (*)",
      "Thời hạn Service Bắt đầu (*)",
      "Thời hạn Service Kết thúc (*)",
      "SLA áp dụng (*)",
      "Trạng thái (*)",
    ];
    const rows = [
      ["DA-2026-001", "Dự án VNPT", "KH-VNPT", "Miền Bắc", "2026-13-45", "INVALID-DATE", "SLA-GOLD", "Đang áp dụng"],
    ];

    const file = await createMockExcelFile("DuAn.xlsx", headers, rows);
    const summary = await CatalogExcelValidatorService.validateFile("projects", file);

    expect(summary.invalidRows).toBe(1);
    expect(summary.rows[0].errors.some((e) => e.includes("không đúng định dạng Ngày"))).toBe(true);
  });

  it("detects error when referenced Lookup value does not exist on system", async () => {
    const headers = [
      "Mã Dự án (*)",
      "Tên Dự án (*)",
      "Khách hàng (*)",
      "Khu vực (*)",
      "Thời hạn Service Bắt đầu (*)",
      "Thời hạn Service Kết thúc (*)",
      "SLA áp dụng (*)",
      "Trạng thái (*)",
    ];
    const rows = [
      ["DA-2026-001", "Dự án VNPT", "KH-NONEXISTENT", "Miền Bắc", "2026-01-01", "2026-12-31", "SLA-GOLD", "Đang áp dụng"],
    ];

    const existingSystemCustomers = new Set(["kh-vnpt", "kh-mobifone"]);

    const file = await createMockExcelFile("DuAn.xlsx", headers, rows);
    const summary = await CatalogExcelValidatorService.validateFile("projects", file, new Set(), existingSystemCustomers);

    expect(summary.invalidRows).toBe(1);
    expect(summary.rows[0].errors.some((e) => e.includes("Khách hàng") && e.includes("KH-NONEXISTENT"))).toBe(true);
  });

  it("detects intra-file duplicate codes and existing system duplicates", async () => {
    const headers = [
      "Mã Khách hàng (*)",
      "Tên Khách hàng (*)",
      "Khu vực (*)",
      "Nhóm dịch vụ (*)",
      "Trạng thái (*)",
    ];
    const rows = [
      ["KH-EXISTING", "Khách hàng Đã Có Trúng Hệ Thống", "Toàn quốc", "Bảo hành", "Hoạt động"],
      ["KH-NEW", "Khách hàng Mới Dòng 1", "Miền Bắc", "Hỗ trợ", "Hoạt động"],
      ["KH-NEW", "Khách hàng Trùng Với Dòng Trên", "Miền Bắc", "Hỗ trợ", "Hoạt động"],
    ];

    const existingKeys = new Set(["kh-existing"]);

    const file = await createMockExcelFile("KhachHang.xlsx", headers, rows);
    const summary = await CatalogExcelValidatorService.validateFile("customers", file, existingKeys);

    expect(summary.invalidRows).toBe(2);
    expect(summary.rows[0].errors).toContain("Mã/S/N 'KH-EXISTING' đã tồn tại sẵn trong hệ thống.");
    expect(summary.rows[2].errors).toContain("Mã/S/N 'KH-NEW' bị trùng lặp trong chính file import này.");
  });

  it("validates the current asset template and rejects an existing serial number", async () => {
    const headers = [
      "Mã Thiết bị (*)",
      "Tên Thiết bị (*)",
      "Serial Number (*)",
      "Hãng (*)",
      "Part Number (*)",
      "Trạng thái (*)",
    ];
    const rows = [
      ["ASSET-001", "Switch Cisco 9300", "SN123456", "Cisco", "C9300-48U", "Operating"],
    ];

    const existingSerials = new Set(["sn123456"]);

    const file = await createMockExcelFile("ThietBi.xlsx", headers, rows);
    const summary = await CatalogExcelValidatorService.validateFile("assets", file, existingSerials);

    expect(summary.invalidRows).toBe(1);
    expect(summary.rows[0].errors).toContain("Mã/S/N 'SN123456' đã tồn tại sẵn trong hệ thống.");
  });
});
