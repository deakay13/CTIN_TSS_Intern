import * as ExcelJS from "exceljs";
import { ProjectDeviceAuditWorkbook } from "@features/supportImport/services/ProjectDeviceAuditWorkbook";
import type { IParsedProjectRecord } from "@features/supportImport/services/ProjectDataParser";
import type { IProjectDeviceAuditIssue, IProjectDeviceAuditResult } from "@features/supportImport/services/ProjectDeviceAuditService";

const record = (sourceRow: number, projectCode: string, deviceName: string): IParsedProjectRecord => ({
  sourceRow, projectCode, deviceName, serialNumber: "001234567890123456", projectName: "", po: "", customer: "",
  partNumber: "", supplier: "", startDate: "", endDate: "", startDateSup: "", endDateSup: "",
  customerWarning: "", vendorWarning: "", snWarranty: "", updatedDate: "",
});
const issue = (overrides: Partial<IProjectDeviceAuditIssue>): IProjectDeviceAuditIssue => ({
  code: "EXCEL_CONFLICT", serialNumber: "001234567890123456", sourceRows: [20, 3], field: "DeviceName",
  fieldLabel: "Tên thiết bị", excelValue: "Tên A | Tên B", sharePointValue: "", suggestedValue: "",
  message: "Hai dòng có tên khác nhau.", ...overrides,
});
const audit = (issues: IProjectDeviceAuditIssue[]): IProjectDeviceAuditResult => ({
  devices: [], excelRowCount: 2, excelSerialCount: 1, sharePointDeviceCount: 0, existingSourceRowCount: 0,
  matchedDeviceCount: 0, affectedDeviceCount: 1, newDeviceCount: 1, sharePointOnlyDeviceCount: 0,
  attentionDeviceCount: 1, attentionIssueCount: 1, issues,
});
async function readReport(records: IParsedProjectRecord[], issues: IProjectDeviceAuditIssue[]): Promise<ExcelJS.Workbook> {
  const artifact = await ProjectDeviceAuditWorkbook.create("nguon.xlsx", records, audit(issues));
  expect(artifact.fileName).toMatch(/^doi-soat-thiet-bi-.*\.xlsx$/);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await artifact.blob.arrayBuffer());
  return workbook;
}

describe("ProjectDeviceAuditWorkbook", () => {
  it("groups all issues and preserves every source value including groups larger than five rows", async () => {
    const records = Array.from({ length: 8 }, (_, i) => ({ ...record(10 + i, "DA-A", `Tên ${i}`), partNumber: `PN-${i}` }));
    const sourceRows = records.map(item => item.sourceRow!);
    const workbook = await readReport(records, [
      issue({ sourceRows, field: "ProjectSerial" }),
      issue({ sourceRows, message: "Only five values in audit message" }),
      issue({ sourceRows, field: "PartNumber", fieldLabel: "Mã linh kiện" }),
    ]);
    const sheet = workbook.getWorksheet("Cần xử lý")!;
    expect(sheet.rowCount).toBe(6);
    expect(sheet.getCell("C6").text).toBe(sourceRows.join(", "));
    records.forEach((item, i) => {
      expect(sheet.getCell("E6").text).toContain(`Dòng ${item.sourceRow}: Tên ${i}`);
      expect(sheet.getCell("E6").text).toContain(`Dòng ${item.sourceRow}: PN-${i}`);
    });
    expect(sheet.getCell("D6").text).toContain("Trùng SN trong cùng dự án");
    expect(sheet.getCell("D6").text).toContain("Tên thiết bị");
    expect(sheet.getCell("D6").text).toContain("Mã linh kiện");
    expect(sheet.getRow(6).height).toBeGreaterThanOrEqual(312);
    expect(workbook.getWorksheet("Tổng quan")!.getCell("B6").value).toBe(8);
    expect(workbook.getWorksheet("Tổng quan")!.getCell("C6").value).toBe(1);
  });

  it("counts unique source rows per project, sorts by workload and links to the correct detail row", async () => {
    const workbook = await readReport([record(3, "DA-A", "A"), record(20, "DA-B", "B"), record(21, "DA-B", "C")], [
      issue({ sourceRows: [3, 20, 21] }), issue({ sourceRows: [20], code: "EXCEL_MISSING_REQUIRED_VALUE", field: "VendorId" }),
      issue({ sourceRows: [], code: "SHAREPOINT_MISSING_SERIAL" }),
    ]);
    const summary = workbook.getWorksheet("Tổng quan")!;
    expect(workbook.worksheets[0]).toBe(summary);
    expect(summary.getCell("A3").text).toContain("3 dòng file gốc");
    expect(summary.getCell("A3").text).toContain("1 nhóm chưa rõ dòng gốc");
    expect(summary.getRow(6).values).toEqual([undefined, "DA-B", 2, 1, 0, expect.objectContaining({ hyperlink: "#'Cần xử lý'!A7" })]);
    expect(summary.getCell("B7").value).toBe(1);
    expect(summary.getCell("D8").value).toBe(1);
    expect(summary.autoFilter).toBeTruthy();
  });

  it("keeps only actionable rows in the workbook and summarizes automatic work in the overview", async () => {
    const workbook = await readReport([record(20, "DA-B", "Tên B"), record(3, "DA-A", "Tên A")], [
      issue({}), issue({ code: "SHAREPOINT_DEVICE_MISSING" }),
      issue({ code: "SHAREPOINT_MISSING_VALUE", field: "SupportEndAt", fieldLabel: "Ngày kết thúc hỗ trợ", excelValue: "2023-01-08" }),
      issue({ code: "SHAREPOINT_MISSING_VALUE", field: "VendorId", fieldLabel: "Nhà cung cấp", excelValue: "LG" }),
    ]);
    expect(workbook.worksheets.map(sheet => sheet.name)).toEqual(["Tổng quan", "Cần xử lý"]);
    const sheet = workbook.getWorksheet("Cần xử lý")!;
    expect(sheet.getCell("A1").text).toContain("nguon.xlsx");
    expect(sheet.getCell("A2").text).toContain("Không nhập lại báo cáo này");
    expect(sheet.rowCount).toBe(7);
    expect(sheet.getRow(6).values).toEqual(expect.arrayContaining(["3", "DA-A", "001234567890123456"]));
    expect(sheet.getRow(7).values).toEqual(expect.arrayContaining(["20", "DA-B"]));
    expect(sheet.getCell("E6").text).toContain("Dòng 3: Tên A");
    expect(sheet.getCell("E6").text).not.toContain("Tên B");
    expect(sheet.getCell("E7").text).toContain("Dòng 20: Tên B");
    expect(sheet.getCell("B6").type).toBe(ExcelJS.ValueType.String);
    expect(sheet.views[0]).toMatchObject({ state: "frozen", xSplit: 3, ySplit: 5 });
    expect(sheet.autoFilter).toBeTruthy();
    expect(sheet.getCell("G6").alignment.wrapText).toBe(true);
    const overview = workbook.getWorksheet("Tổng quan")!;
    expect(overview.getCell("A9").text).toBe("Kết quả tự xử lý khi nhập");
    expect(overview.getCell("A11").text).toBe("Thiết bị mới");
    expect(overview.getCell("B11").value).toBe(1);
    expect(overview.getCell("A12").text).toBe("Bổ sung ô trống hệ thống — Ngày kết thúc hỗ trợ");
    expect(overview.getCell("B12").value).toBe(1);
    expect(overview.getCell("A13").text).toBe("Bổ sung ô trống hệ thống — Nhà cung cấp");
    expect(overview.getCell("B13").value).toBe(1);
    expect(overview.getRow(11).height).toBeGreaterThanOrEqual(64);
    expect(overview.getCell("C11").alignment.vertical).toBe("top");
  });

  it("summarizes missing serials as skipped rows and keeps system problems visible, without formulas", async () => {
    const workbook = await readReport([record(8, "=1+1", "@danger")], [
      issue({ code: "EXCEL_MISSING_SERIAL", sourceRows: [8], serialNumber: "", field: "SerialNumber" }),
      issue({ code: "EXCEL_MISSING_REQUIRED_VALUE", sourceRows: [8], field: "VendorId" }),
      issue({ code: "VALUE_MISMATCH", sourceRows: [8], excelValue: "@danger", sharePointValue: "=2+2" }),
      issue({ code: "SHAREPOINT_MISSING_SERIAL", sourceRows: [], sharePointId: 123 }),
    ]);
    const sheet = workbook.getWorksheet("Cần xử lý")!;
    expect(sheet.rowCount).toBe(7);
    expect(sheet.getCell("A6").value).toBe("=1+1");
    expect(sheet.getCell("C7").value).toBe("Không có");
    expect(sheet.getCell("G7").value).toBe("123");
    const overview = workbook.getWorksheet("Tổng quan")!;
    expect(overview.getCell("A11").text).toBe("Dòng thiếu số serial");
    expect(overview.getCell("B11").value).toBe(1);
    sheet.eachRow(row => row.eachCell(cell => expect(cell.type).not.toBe(ExcelJS.ValueType.Formula)));
  });

  it("normalizes group keys, formats dates and keeps unidentified system records separate", async () => {
    const workbook = await readReport([
      { ...record(3, "DA-A", "A"), serialNumber: "sn-1", startDateSup: "2023-01-08" },
      { ...record(20, " da-a ", "A"), serialNumber: " SN-1 ", startDateSup: "2023-02-08" },
    ], [
      issue({ field: "SupportStartAt", fieldLabel: "Ngày bắt đầu hỗ trợ" }),
      issue({ sourceRows: [], serialNumber: "", code: "SHAREPOINT_MISSING_SERIAL", sharePointId: 100 }),
      issue({ sourceRows: [], serialNumber: "", code: "SHAREPOINT_MISSING_SERIAL", sharePointId: 101 }),
    ]);
    const sheet = workbook.getWorksheet("Cần xử lý")!;
    expect(sheet.rowCount).toBe(9);
    const firstPeriodRow = [6, 7].find(row => sheet.getCell(`C${row}`).text === "3")!;
    const secondPeriodRow = [6, 7].find(row => sheet.getCell(`C${row}`).text === "20")!;
    expect(firstPeriodRow).toBeDefined();
    expect(secondPeriodRow).toBeDefined();
    expect(sheet.getCell(`E${firstPeriodRow}`).text).toContain("Dòng 3: 08/01/2023");
    expect(sheet.getCell(`E${secondPeriodRow}`).text).toContain("Dòng 20: 08/02/2023");
    expect(sheet.getCell(`E${firstPeriodRow}`).text).not.toContain("Dòng 20:");
    expect(sheet.getCell("G8").text).toBe("100");
    expect(sheet.getCell("G9").text).toBe("101");
  });

  it("shows an explicit empty state and summarizes automatic updates without changing the supplied audit", async () => {
    const sourceIssue = issue({ code: "SHAREPOINT_MISSING_VALUE", sourceRows: [40], field: "SupportEndAt", fieldLabel: "Ngày kết thúc hỗ trợ", excelValue: "2023-01-08" });
    const before = JSON.stringify(sourceIssue);
    const workbook = await readReport([], [sourceIssue]);
    expect(workbook.getWorksheet("Cần xử lý")!.getCell("A6").text).toContain("Không có mục cần xử lý");
    const overview = workbook.getWorksheet("Tổng quan")!;
    expect(overview.getCell("A8").text).toBe("Kết quả tự xử lý khi nhập");
    expect(overview.getCell("A10").text).toBe("Bổ sung ô trống hệ thống — Ngày kết thúc hỗ trợ");
    expect(overview.getCell("B10").value).toBe(1);
    expect(JSON.stringify(sourceIssue)).toBe(before);
  });
});
