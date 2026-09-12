import type * as ExcelJSModule from "exceljs";

import type { IEmployeeCapabilitySnapshot } from "@features/supportOrganization/domain/models/EmployeeCapability";
import { EmployeeCapabilityExcelService } from "@features/supportOrganization/services/EmployeeCapabilityExcelService";

const ExcelJS = require("exceljs/dist/exceljs.min.js") as typeof ExcelJSModule;

const snapshot: IEmployeeCapabilitySnapshot = {
  capabilities: [],
  employees: [
    { id: 13, employeeCode: "NV002", title: "Trần Thị Bình", isActive: true },
    { id: 12, employeeCode: "NV001", title: "Nguyễn Văn An", isActive: true },
  ],
  domains: [{ id: 3, title: "Hạ tầng", isActive: true }],
  specializations: [{ id: 22, code: "NETWORK", title: "Mạng", domainId: 3, isActive: true }],
  technologies: [{ id: 32, code: "CISCO", title: "Cisco", specializationId: 22, isActive: true }],
  projects: [],
};

const fileOf = (name: string, bytes: Uint8Array): File => ({
  name,
  size: bytes.byteLength,
  arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
} as File);

describe("EmployeeCapabilityExcelService", () => {
  test("builds the Vietnamese template with input and catalog sheets", async () => {
    const artifact = await EmployeeCapabilityExcelService.buildTemplate(snapshot);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(artifact.bytes);

    expect(artifact.fileName).toMatch(/^mau-ma-tran-nang-luc-\d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(workbook.getWorksheet("Nhập năng lực")?.getCell("A1").value).toContain("HƯỚNG DẪN NHẬP DỮ LIỆU");
    expect(workbook.getWorksheet("Nhập năng lực")?.getRow(2).values).toEqual([
      undefined, "Nhân viên (Họ tên — Mã NV)", "Lĩnh vực", "Mã chuyên môn", "Mã công nghệ", "Mức hỗ trợ",
      "Khu vực", "Ngày bắt đầu", "Ngày kết thúc", "Trạng thái",
    ]);
    expect(workbook.getWorksheet("Danh mục")?.getCell("A2").value).toBe("Nguyễn Văn An — NV001");
    expect(workbook.getWorksheet("Danh mục")?.getCell("B2").value).toBe("NV001");
    expect(workbook.getWorksheet("Danh mục")?.getCell("C2").value).toBe("Nguyễn Văn An");
    expect(workbook.getWorksheet("Danh mục")?.getCell("A3").value).toBe("Trần Thị Bình — NV002");
    expect(workbook.definedNames.getRanges("DanhSachNhanVien").ranges).toEqual(["'Danh mục'!$A$2:$A$3"]);
    expect(workbook.definedNames.getRanges("DanhSachMaNhanVien").ranges).toEqual(["'Danh mục'!$B$2:$B$3"]);
    expect(workbook.definedNames.getRanges("DanhSachLinhVuc").ranges).toEqual(["'Danh mục'!$D$2"]);
    expect(workbook.getWorksheet("Nhập năng lực")?.getCell("A3").dataValidation.formulae).toEqual(["DanhSachNhanVien"]);
    expect(workbook.getWorksheet("Nhập năng lực")?.getCell("B3").dataValidation.formulae).toEqual(["DanhSachLinhVuc"]);
    expect(workbook.getWorksheet("Nhập năng lực")?.getCell("C3").dataValidation.formulae).toEqual(["DanhSachMaChuyenMon"]);
    expect(workbook.getWorksheet("Nhập năng lực")?.getCell("D3").dataValidation.formulae).toEqual(["DanhSachMaCongNghe"]);
    expect(workbook.getWorksheet("Nhập năng lực")?.getCell("E3").dataValidation.formulae).toEqual(["DanhSachMucHoTro"]);
    expect(workbook.getWorksheet("Nhập năng lực")?.getCell("F3").dataValidation.formulae).toEqual(["DanhSachKhuVuc"]);
    expect(workbook.getWorksheet("Nhập năng lực")?.getCell("I3").dataValidation.formulae).toEqual(["DanhSachTrangThai"]);
  });

  test("previews valid rows and resolves codes to reference ids", async () => {
    const artifact = await EmployeeCapabilityExcelService.buildTemplate(snapshot);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(artifact.bytes);
    workbook.getWorksheet("Nhập năng lực")!.addRow([
      "Nguyễn Văn An — NV001", "Hạ tầng", "NETWORK", "CISCO", "L2", "Miền Bắc", "09/09/2026", "", "Hoạt động",
    ]);
    const bytes = new Uint8Array(await workbook.xlsx.writeBuffer() as ArrayBuffer);

    const preview = await EmployeeCapabilityExcelService.preview(fileOf("nang-luc.xlsx", bytes), snapshot);

    expect(preview).toMatchObject({ totalRows: 1, newRows: 1, duplicateRows: 0, errorRows: 0 });
    expect(preview.rows[0].employeeCode).toBe("NV001");
    expect(preview.rows[0].employeeTitle).toBe("Nguyễn Văn An");
    expect(preview.rows[0].draft).toMatchObject({
      employeeId: 12,
      domainId: 3,
      specializationId: 22,
      technologyId: 32,
      maxSupportLevel: "L2",
      region: "Miền Bắc",
      effectiveFrom: "2026-09-09T00:00:00.000Z",
      isActive: true,
    });
  });

  test("reports invalid references and existing duplicates before import", async () => {
    const duplicateSnapshot: IEmployeeCapabilitySnapshot = {
      ...snapshot,
      capabilities: [{
        id: 1,
        capabilityKey: "existing",
        employeeId: 12,
        employeeTitle: "Nguyễn Văn An",
        domainId: 3,
        domainTitle: "Hạ tầng",
        specializationId: 22,
        specializationCode: "NETWORK",
        specializationTitle: "Mạng",
        technologyId: 32,
        technologyCode: "CISCO",
        technologyTitle: "Cisco",
        maxSupportLevel: "L2",
        region: "Miền Bắc",
        effectiveFrom: "2026-09-09T00:00:00.000Z",
        isActive: true,
      }],
    };
    const artifact = await EmployeeCapabilityExcelService.buildTemplate(duplicateSnapshot);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(artifact.bytes);
    const sheet = workbook.getWorksheet("Nhập năng lực")!;
    sheet.addRow(["Nguyễn Văn An — NV001", "Hạ tầng", "NETWORK", "CISCO", "L2", "Miền Bắc", "09/09/2026", "", "Hoạt động"]);
    sheet.addRow(["SAI", "Không tồn tại", "", "", "L9", "Sai vùng", "31/02/2026", "", "Hoạt động"]);
    const bytes = new Uint8Array(await workbook.xlsx.writeBuffer() as ArrayBuffer);

    const preview = await EmployeeCapabilityExcelService.preview(fileOf("nang-luc.xlsx", bytes), duplicateSnapshot);

    expect(preview).toMatchObject({ totalRows: 2, newRows: 0, duplicateRows: 1, errorRows: 1 });
    expect(preview.rows[0].issues[0].message).toContain("đã tồn tại");
    expect(preview.rows[1].issues.map((item) => item.message).join(" ")).toContain("Không tìm thấy nhân viên");
  });

  test("keeps accepting legacy templates with an instruction row below the header", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Nhập năng lực");
    sheet.addRow([
      "Mã nhân viên", "Lĩnh vực", "Mã chuyên môn", "Mã công nghệ", "Mức hỗ trợ",
      "Khu vực", "Ngày bắt đầu", "Ngày kết thúc", "Trạng thái",
    ]);
    sheet.addRow(["[HƯỚNG DẪN] Xóa dòng này rồi nhập dữ liệu từ dòng 3."]);
    sheet.addRow(["NV001", "Hạ tầng", "NETWORK", "CISCO", "L2", "Miền Bắc", "09/09/2026", "", "Hoạt động"]);
    const bytes = new Uint8Array(await workbook.xlsx.writeBuffer() as ArrayBuffer);

    const preview = await EmployeeCapabilityExcelService.preview(fileOf("nang-luc-cu.xlsx", bytes), snapshot);

    expect(preview).toMatchObject({ totalRows: 1, newRows: 1, duplicateRows: 0, errorRows: 0 });
  });

  test("keeps employee codes with hyphens intact in the display selection", async () => {
    const employeeSnapshot: IEmployeeCapabilitySnapshot = {
      ...snapshot,
      employees: [{ id: 12, employeeCode: "NV-001", title: "Nguyễn Văn An", isActive: true }],
    };
    const artifact = await EmployeeCapabilityExcelService.buildTemplate(employeeSnapshot);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(artifact.bytes);
    workbook.getWorksheet("Nhập năng lực")!.addRow([
      "Nguyễn Văn An — NV-001", "Hạ tầng", "NETWORK", "CISCO", "L2", "Miền Bắc", "09/09/2026", "", "Hoạt động",
    ]);
    const bytes = new Uint8Array(await workbook.xlsx.writeBuffer() as ArrayBuffer);

    const preview = await EmployeeCapabilityExcelService.preview(fileOf("nang-luc.xlsx", bytes), employeeSnapshot);

    expect(preview.rows[0].employeeCode).toBe("NV-001");
    expect(preview.rows[0].draft?.employeeId).toBe(12);
  });
});
