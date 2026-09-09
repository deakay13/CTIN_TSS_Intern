import * as ExcelJS from "exceljs";
import { ProjectDataParser } from "@features/supportImport/services/ProjectDataParser";

const headers = [
  "ID", "ProjectCode", "ProjectName", "PO", "DeviceName", "PartNumbet", "SerialNumber", "Customer",
  "StartDate", "EndDate", "Supplier", "StartDateSup", "EndDateSup", "CustomerWarning", "VendorWarning", "S/N warranty",
];

async function createWorkbookFile(sheetName = "Tổng hợp"): Promise<File> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.addRow(headers);
  sheet.addRow(["1", "PRJ-01", "Dự án 1", "PO-01", "Router", "PN-01", "SN-01", "KH-01", new Date(2021, 4, 15), new Date(2023, 5, 15), "Cisco", "", "", "Cảnh báo KH", "Cảnh báo Vendor", "Có"]);
  const buffer = await workbook.xlsx.writeBuffer();
  return { name: "Project-Database.xlsx", arrayBuffer: async () => buffer } as unknown as File;
}

describe("ProjectDataParser", () => {
  it("preserves numeric identifiers and cached numeric serials while converting only date columns", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Tổng hợp");
    sheet.addRow(["ProjectCode", "ProjectName", "Part Number", "Serial Number", "StartDate", "EndDate", "StartDateSup", "EndDateSup", "Updated Date"]);
    const serials = [705122320400024, 1772011, 1768489, "001772011", { formula: "1772011", result: 1772011 }];
    serials.forEach(serial => sheet.addRow([
      123456, "Dự án", 987654, serial, 46023, 46024,
      { formula: "46023", result: 46023 }, 46024, 46023,
    ]));
    const buffer = await workbook.xlsx.writeBuffer();
    const records = await ProjectDataParser.parse({ name: "numeric-serials.xlsx", arrayBuffer: async () => buffer } as File);

    expect(records.map(record => record.serialNumber)).toEqual([
      "705122320400024", "1772011", "1768489", "001772011", "1772011",
    ]);
    records.forEach(record => expect(record).toEqual(expect.objectContaining({
      projectCode: "123456", partNumber: "987654",
      startDate: "2026-01-01", endDate: "2026-01-02",
      startDateSup: "2026-01-01", endDateSup: "2026-01-02", updatedDate: "2026-01-01",
    })));
  });

  it("preserves physical XLSX row numbers after empty rows", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Tổng hợp");
    sheet.addRow(["ProjectCode", "ProjectName"]);
    sheet.getRow(7).values = ["PRJ-07", ""];
    const buffer = await workbook.xlsx.writeBuffer();
    const rows = await ProjectDataParser.parse({ name: "gaps.xlsx", arrayBuffer: async () => buffer } as File);
    expect(rows.map(row => row.sourceRow)).toEqual([7]);
    expect(ProjectDataParser.getValidationErrors(rows[0])[0]).toContain("dòng 7, dự án PRJ-07");
  });

  it("preserves physical CSV line numbers after empty lines", async () => {
    const rows = await ProjectDataParser.parse({ name: "gaps.csv", text: async () => "ProjectCode,ProjectName\n\nPRJ-03,\n\nPRJ-05," } as File);
    expect(rows.map(row => row.sourceRow)).toEqual([3, 5]);
  });

  it("maps the Tổng hợp XLSX worksheet by header and normalizes dates", async () => {
    const records = await ProjectDataParser.parse(await createWorkbookFile());

    expect(records).toEqual([expect.objectContaining({
      sourceRow: 2,
      projectCode: "PRJ-01",
      partNumber: "PN-01",
      supplier: "Cisco",
      startDate: "2021-05-15",
      endDate: "2023-06-15",
    })]);
  });

  it("rejects XLSX files without the Tổng hợp worksheet", async () => {
    await expect(ProjectDataParser.parse(await createWorkbookFile("Data"))).rejects.toThrow("Tổng hợp");
  });

  it("maps CSV columns by their header rather than their position", async () => {
    const csv = [
      ["Supplier", "ProjectName", "ProjectCode", "PO", "DeviceName", "PartNumbet", "SerialNumber", "Customer", "StartDate", "EndDate", "CustomerWarning", "VendorWarning"].join(","),
      ["Cisco", "Dự án 1", "PRJ-01", "PO-01", "Router", "PN-01", "SN-01", "KH-01", "2021-05-15", "2023-06-15", "Cảnh báo KH", "Cảnh báo Vendor"].join(","),
    ].join("\n");
    const file = { name: "projects.csv", text: async () => csv } as unknown as File;

    const records = await ProjectDataParser.parse(file);

    expect(records[0]).toEqual(expect.objectContaining({ projectCode: "PRJ-01", supplier: "Cisco", partNumber: "PN-01" }));
  });

  it("normalizes a Vietnamese-style dd/mm/yyyy text date to ISO so SharePoint's Edm.DateTimeOffset accepts it", async () => {
    const csv = [
      ["ProjectName", "StartDate", "EndDate", "StartDateSup", "EndDateSup"].join(","),
      ["Dự án 1", "31/10/2025", "30/10/2027", "5/1/2026", "2027-12-20"].join(","),
    ].join("\n");
    const file = { name: "projects.csv", text: async () => csv } as unknown as File;

    const [record] = await ProjectDataParser.parse(file);

    expect(record.startDate).toBe("2025-10-31");
    expect(record.endDate).toBe("2027-10-30");
    expect(record.startDateSup).toBe("2026-01-05");
    expect(record.endDateSup).toBe("2027-12-20"); // already ISO — left untouched
  });

  it("leaves a date field blank or unrecognized text unchanged instead of guessing", async () => {
    const csv = [
      ["ProjectName", "StartDate", "EndDate"].join(","),
      ["Dự án 1", "", "not-a-date"].join(","),
    ].join("\n");
    const file = { name: "projects.csv", text: async () => csv } as unknown as File;

    const [record] = await ProjectDataParser.parse(file);

    expect(record.startDate).toBe("");
    expect(record.endDate).toBe("not-a-date");
  });

  it("reports a missing project name without discarding the source row", async () => {
    const [record] = await ProjectDataParser.parse(await createWorkbookFile());

    expect(ProjectDataParser.getValidationErrors({ ...record, projectName: "" })).toEqual([expect.stringContaining("Tên dự án đang trống. Vui lòng bổ sung tên dự án.")]);
  });

  it("allows records without a PO", async () => {
    const [record] = await ProjectDataParser.parse(await createWorkbookFile());

    expect(ProjectDataParser.getValidationErrors({ ...record, po: "" })).not.toContain("Thiếu PO.");
  });

  it("allows records missing device name, part number, serial number, customer, supplier, dates, or warning fields (no longer required on SharePoint)", async () => {
    const [record] = await ProjectDataParser.parse(await createWorkbookFile());

    const errors = ProjectDataParser.getValidationErrors({
      ...record,
      projectCode: "", deviceName: "", partNumber: "", serialNumber: "", customer: "", supplier: "",
      startDate: "", endDate: "", customerWarning: "", vendorWarning: "",
    });

    expect(errors).toEqual([]);
  });

  it("reads the cached result of formula cells for CustomerWarning and VendorWarning", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Tổng hợp");
    sheet.addRow(headers);
    sheet.addRow(["1", "PRJ-01", "Dự án 1", "PO-01", "Router", "PN-01", "SN-01", "KH-01", new Date(2021, 4, 15), new Date(2023, 5, 15), "Cisco", "", "", "", "", "Có"]);
    sheet.getCell("N2").value = { formula: 'IFS(J2="","SERVICE NOT PURCHASED",TRUE,"EXPIRED")', result: "EXPIRED" } as unknown as ExcelJS.CellValue;
    sheet.getCell("O2").value = { formula: 'IFS(M2="","SERVICE NOT PURCHASED",TRUE,"ACTIVE")', result: "ACTIVE" } as unknown as ExcelJS.CellValue;
    const buffer = await workbook.xlsx.writeBuffer();
    const file = { name: "Project-Database.xlsx", arrayBuffer: async () => buffer } as unknown as File;

    const [record] = await ProjectDataParser.parse(file);

    expect(record.customerWarning).toBe("EXPIRED");
    expect(record.vendorWarning).toBe("ACTIVE");
  });

  it("treats a cached Excel formula error (e.g. #VALUE!) as blank instead of [object Object]", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Tổng hợp");
    sheet.addRow(headers);
    sheet.addRow(["1", "PRJ-01", "Dự án 1", "PO-01", "Router", "PN-01", "SN-01", "KH-01", new Date(2021, 4, 15), new Date(2023, 5, 15), "Cisco", "", "", "", "", "Có"]);
    sheet.getCell("N2").value = { formula: 'IFS(J2="","SERVICE NOT PURCHASED",J2-TODAY()<=0,"EXPIRED")', result: { error: "#VALUE!" } } as unknown as ExcelJS.CellValue;
    const buffer = await workbook.xlsx.writeBuffer();
    const file = { name: "Project-Database.xlsx", arrayBuffer: async () => buffer } as unknown as File;

    const [record] = await ProjectDataParser.parse(file);

    expect(record.customerWarning).toBe("");
  });

  it("treats a formula cell with no cached result at all as blank instead of [object Object]", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Tổng hợp");
    sheet.addRow(headers);
    sheet.addRow(["1", "PRJ-01", "Dự án 1", "PO-01", "Router", "PN-01", "SN-01", "KH-01", new Date(2021, 4, 15), new Date(2023, 5, 15), "Cisco", "", "", "", "", "Có"]);
    // No `result` key at all — the formula (depends on an external workbook) was never recalculated before saving.
    sheet.getCell("P2").value = { formula: "IFERROR(VLOOKUP(G2,'[1]Bảo hành thay thế'!E:F,2,0),\"\")" } as unknown as ExcelJS.CellValue;
    const buffer = await workbook.xlsx.writeBuffer();
    const file = { name: "Project-Database.xlsx", arrayBuffer: async () => buffer } as unknown as File;

    const [record] = await ProjectDataParser.parse(file);

    expect(record.snWarranty).toBe("");
  });

  it("treats an invalid cached date result as blank instead of NaN-NaN-NaN", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Tổng hợp");
    sheet.addRow(headers);
    sheet.addRow(["1", "PRJ-01", "Dự án 1", "PO-01", "Router", "PN-01", "SN-01", "KH-01", "", "", "Cisco", "", "", "", "", "Có"]);
    sheet.getCell("I2").value = { formula: "J2", result: new Date(NaN) } as unknown as ExcelJS.CellValue;
    const buffer = await workbook.xlsx.writeBuffer();
    const file = { name: "Project-Database.xlsx", arrayBuffer: async () => buffer } as unknown as File;

    const [record] = await ProjectDataParser.parse(file);

    expect(record.startDate).toBe("");
  });

  it("reports the matched header for every known field in an XLSX file", async () => {
    const mapping = await ProjectDataParser.detectColumnMapping(await createWorkbookFile());

    expect(mapping).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: "projectCode", label: "Mã dự án", matchedHeader: "ProjectCode" }),
      expect.objectContaining({ field: "partNumber", label: "Mã linh kiện", matchedHeader: "PartNumbet" }),
      expect.objectContaining({ field: "supplier", label: "Nhà cung cấp", matchedHeader: "Supplier" }),
    ]));
  });

  it("flags fields whose column is missing from the file", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Tổng hợp");
    sheet.addRow(["ProjectCode", "ProjectName", "SerialNumber", "Customer", "StartDate", "EndDate"]);
    const buffer = await workbook.xlsx.writeBuffer();
    const file = { name: "Project-Database.xlsx", arrayBuffer: async () => buffer } as unknown as File;

    const mapping = await ProjectDataParser.detectColumnMapping(file);

    expect(mapping).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: "projectCode", matchedHeader: "ProjectCode" }),
      expect.objectContaining({ field: "supplier", matchedHeader: undefined }),
      expect.objectContaining({ field: "partNumber", matchedHeader: undefined }),
    ]));
  });

  it("detects column mapping for CSV files", async () => {
    const csv = ["Supplier,ProjectCode", "Cisco,PRJ-01"].join("\n");
    const file = { name: "projects.csv", text: async () => csv } as unknown as File;

    const mapping = await ProjectDataParser.detectColumnMapping(file);

    expect(mapping).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: "supplier", matchedHeader: "Supplier" }),
      expect.objectContaining({ field: "projectCode", matchedHeader: "ProjectCode" }),
      expect.objectContaining({ field: "customer", matchedHeader: undefined }),
    ]));
  });

  it("normalizes the Updated Date column to an ISO date", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Tổng hợp");
    sheet.addRow(["ProjectName", "Updated Date"]);
    sheet.addRow(["Dự án 1", new Date(2026, 8, 4)]);
    const buffer = await workbook.xlsx.writeBuffer();
    const file = { name: "Project-Database.xlsx", arrayBuffer: async () => buffer } as unknown as File;

    const [record] = await ProjectDataParser.parse(file);

    expect(record.updatedDate).toBe("2026-09-04");
  });

  it.each([["Updated Date"], ["UpdatedDate"], ["Ngày cập nhật"], ["Ngay cap nhat"], ["Last Updated"]])(
    "matches the update date column headed %s",
    async (header: string) => {
      const csv = [`ProjectName,${header}`, "Dự án 1,2026-09-04"].join("\n");
      const file = { name: "projects.csv", text: async () => csv } as unknown as File;

      const mapping = await ProjectDataParser.detectColumnMapping(file);

      expect(mapping).toEqual(expect.arrayContaining([
        expect.objectContaining({ field: "updatedDate", label: "Ngày cập nhật", matchedHeader: header }),
      ]));
    },
  );

  it("leaves the update date blank for files exported before the column existed", async () => {
    const [record] = await ProjectDataParser.parse(await createWorkbookFile());

    expect(record.updatedDate).toBe("");
    expect(ProjectDataParser.getValidationErrors(record)).toEqual([]);
  });

  it("normalizes a Vietnamese text update date and rejects an impossible provided date", async () => {
    const csv = ["ProjectName,Updated Date", "Dự án 1,5/9/2026", "Dự án 2,31/2/2026"].join("\n");
    const file = { name: "projects.csv", text: async () => csv } as unknown as File;

    const [validRecord, invalidRecord] = await ProjectDataParser.parse(file);

    expect(validRecord.updatedDate).toBe("2026-09-05");
    expect(ProjectDataParser.getValidationErrors(validRecord)).toEqual([]);
    expect(invalidRecord.updatedDate).toBe("2026-02-31");
    expect(ProjectDataParser.getValidationErrors(invalidRecord)).toEqual(expect.arrayContaining([expect.stringContaining("không hợp lệ. Nhập ngày có thực theo định dạng dd/MM/yyyy")]));
  });
});
