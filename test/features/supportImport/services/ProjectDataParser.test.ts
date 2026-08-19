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

  it("reports required device fields without discarding the source row", async () => {
    const [record] = await ProjectDataParser.parse(await createWorkbookFile());

    expect(ProjectDataParser.getValidationErrors({ ...record, deviceName: "", partNumber: "", supplier: "" })).toEqual(expect.arrayContaining([
      "Thiếu Tên thiết bị.",
      "Thiếu Mã linh kiện.",
      "Thiếu Vendor.",
    ]));
  });
});
