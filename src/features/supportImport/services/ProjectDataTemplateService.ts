import * as ExcelJS from "exceljs";

// Header text is normalized (lowercased, non-alphanumeric stripped) by ProjectDataParser
// when matching columns, so these labels must reduce to the same alias keys it expects
// (e.g. "Project Code" -> "projectcode").
// Customer/Vendor Warning are status flags from the legacy pipeline (ACTIVE / EXPIRED /
// WARNING / SERVICE NOT PURCHASED) — kept as free text here since the importer does not
// validate or compute them.
const TEMPLATE_COLUMNS: readonly { header: string; example: string }[] = [
  { header: "Project Code", example: "DA-2026-001" },
  { header: "Project Name", example: "Dự án nâng cấp hệ thống ABC" },
  { header: "PO", example: "PO-2026-0456" },
  { header: "Device Name", example: "Switch Cisco Catalyst 9300" },
  { header: "Part Number", example: "C9300-24T-A" },
  { header: "Serial Number", example: "FCW1234A0BC" },
  { header: "Customer", example: "Công ty TNHH ABC" },
  { header: "Start Date", example: "2026-01-15" },
  { header: "End Date", example: "2027-01-14" },
  { header: "Supplier", example: "Công ty CP Vendor XYZ" },
  { header: "Start Date Sup", example: "2026-01-10" },
  { header: "End Date Sup", example: "2027-01-09" },
  { header: "Customer Warning", example: "ACTIVE" },
  { header: "Vendor Warning", example: "ACTIVE" },
  { header: "SN Warranty", example: "Còn bảo hành" },
  // Filled in by the customer: the date this row was last changed in their own source system.
  // Lets a later upload be compared against what was imported before.
  { header: "Updated Date", example: "2026-09-04" },
];

export interface IProjectDataTemplateArtifact {
  fileName: string;
  mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  blob: Blob;
}

export class ProjectDataTemplateService {
  public static async create(): Promise<IProjectDataTemplateArtifact> {
    const workbook = new ExcelJS.Workbook();
    // Must be named "Tổng hợp" — ProjectDataParser.parse() looks up this worksheet by name.
    const worksheet = workbook.addWorksheet("Tổng hợp");

    worksheet.columns = TEMPLATE_COLUMNS.map(({ header }) => ({ header, width: Math.max(header.length + 6, 16) }));
    worksheet.addRow(TEMPLATE_COLUMNS.map(({ example }) => example));

    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0078D4" } };
    headerRow.alignment = { vertical: "middle", horizontal: "center" };
    worksheet.views = [{ state: "frozen", ySplit: 1 }];

    const buffer = await workbook.xlsx.writeBuffer();
    return {
      fileName: "mau-nhap-du-lieu-du-an.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      blob: new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    };
  }
}
