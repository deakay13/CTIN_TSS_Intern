import * as ExcelJS from "exceljs";

export type CatalogImportEntityType = "customers" | "projects" | "assets";

export interface ICatalogExcelColumn {
  headerName: string;
  key: string;
  required: boolean;
  sampleValue: string;
  description?: string;
  options?: string[];
}

export interface ICatalogExcelTemplate {
  entityType: CatalogImportEntityType;
  title: string;
  fileName: string;
  columns: readonly ICatalogExcelColumn[];
}

export const CUSTOMER_TEMPLATE_COLUMNS: readonly ICatalogExcelColumn[] = [
  { headerName: "Mã Khách hàng", key: "code", required: true, sampleValue: "KH-VNPT", description: "Mã duy nhất của khách hàng" },
  { headerName: "Tên Khách hàng", key: "name", required: true, sampleValue: "Tập đoàn Viễn thông VNPT", description: "Tên đầy đủ khách hàng" },
  { headerName: "Số điện thoại", key: "phone", required: false, sampleValue: "0901234567", description: "Số điện thoại liên hệ" },
  { headerName: "Email", key: "email", required: false, sampleValue: "contact@vnpt.vn", description: "Email liên hệ" },
  { headerName: "Khu vực", key: "region", required: true, sampleValue: "Toàn quốc", description: "Toàn quốc, Miền Bắc, Miền Trung, Miền Nam", options: ["Toàn quốc", "Miền Bắc", "Miền Trung", "Miền Nam"] },
  { headerName: "Nhóm dịch vụ", key: "serviceGroup", required: true, sampleValue: "Warranty", description: "Tên nhóm kỹ thuật phụ trách", options: ["Warranty", "Post-project", "Support"] },
  { headerName: "Trạng thái", key: "status", required: true, sampleValue: "Hoạt động", description: "Hoạt động HOẶC Không hoạt động", options: ["Hoạt động", "Không hoạt động"] },
];

export const PROJECT_TEMPLATE_COLUMNS: readonly ICatalogExcelColumn[] = [
  { headerName: "Mã Dự án", key: "code", required: true, sampleValue: "DA-2026-001", description: "Mã duy nhất của dự án" },
  { headerName: "Tên Dự án", key: "name", required: true, sampleValue: "Nâng cấp Hạ tầng Core Network", description: "Tên chi tiết dự án" },
  { headerName: "Khách hàng", key: "customerCode", required: true, sampleValue: "KH-VNPT", description: "Mã khách hàng sở hữu dự án" },
  { headerName: "Khu vực", key: "owningRegion", required: true, sampleValue: "Toàn Quốc", description: "Toàn Quốc, Bắc, Trung, Nam", options: ["Toàn Quốc", "Bắc", "Trung", "Nam"] },
  { headerName: "Thời hạn Service Bắt đầu", key: "serviceStartDate", required: true, sampleValue: "2026-01-01", description: "Định dạng YYYY-MM-DD" },
  { headerName: "Thời hạn Service Kết thúc", key: "serviceEndDate", required: true, sampleValue: "2026-12-31", description: "Định dạng YYYY-MM-DD" },
  { headerName: "SLA áp dụng", key: "slaPolicy", required: true, sampleValue: "SLA-GOLD", description: "Mã hoặc tên gói SLA" },
  { headerName: "Nhóm hỗ trợ", key: "supportTeam", required: false, sampleValue: "TEAM-NET", description: "Nhóm kỹ thuật phụ trách dự án (Tùy chọn)" },
  { headerName: "Trạng thái", key: "status", required: true, sampleValue: "Đang áp dụng", description: "Chọn từ danh sách 4 trạng thái", options: ["Đang áp dụng", "Ngưng áp dụng", "Bản nháp", "Hết hạn"] },
];

export const ASSET_TEMPLATE_COLUMNS: readonly ICatalogExcelColumn[] = [
  { headerName: "Mã Thiết bị", key: "assetCode", required: true, sampleValue: "ASSET-2026-001", description: "Mã quản lý thiết bị" },
  { headerName: "Dự án / Hợp đồng", key: "projectCode", required: true, sampleValue: "DA-2026-001", description: "Mã dự án quản lý thiết bị" },
  { headerName: "Tên Thiết bị", key: "assetName", required: true, sampleValue: "Switch Cisco Catalyst 9300", description: "Tên thiết bị" },
  { headerName: "Loại", key: "assetType", required: true, sampleValue: "Switch", description: "Loại thiết bị" },
  { headerName: "Nhóm công nghệ", key: "techGroup", required: false, sampleValue: "Mạng & Viễn thông", description: "Nhóm công nghệ (Tùy chọn)" },
  { headerName: "Serial Number", key: "serialNumber", required: true, sampleValue: "FOC2438L0AA", description: "Serial number chuẩn hóa duy nhất" },
  { headerName: "Hãng", key: "vendorName", required: true, sampleValue: "Cisco", description: "Hãng sản xuất" },
  { headerName: "Part Number", key: "partNumber", required: true, sampleValue: "C9300-48U-A", description: "Part number" },
  { headerName: "Vị trí thiết bị", key: "installationLocation", required: false, sampleValue: "Đột đài Hà Nội - RACK 02", description: "Vị trí lắp đặt (Tùy chọn)" },
  { headerName: "Thời hạn Support Bắt đầu", key: "warrantyStartAt", required: false, sampleValue: "2026-01-01", description: "Định dạng YYYY-MM-DD" },
  { headerName: "Thời hạn Support Kết thúc", key: "warrantyEndAt", required: false, sampleValue: "2026-12-31", description: "Định dạng YYYY-MM-DD" },
  { headerName: "Trạng thái", key: "status", required: true, sampleValue: "Operating", description: "Operating, Replaced, Returned, Retired", options: ["Operating", "Replaced", "Returned", "Retired"] },
];

export default class CatalogExcelTemplateService {
  public static getTemplate(entityType: CatalogImportEntityType): ICatalogExcelTemplate {
    switch (entityType) {
      case "customers":
        return {
          entityType: "customers",
          title: "Danh mục Khách hàng",
          fileName: "Mau_Import_KhachHang.xlsx",
          columns: CUSTOMER_TEMPLATE_COLUMNS,
        };
      case "projects":
        return {
          entityType: "projects",
          title: "Danh mục Dự án",
          fileName: "Mau_Import_DuAn.xlsx",
          columns: PROJECT_TEMPLATE_COLUMNS,
        };
      case "assets":
        return {
          entityType: "assets",
          title: "Danh mục Thiết bị",
          fileName: "Mau_Import_ThietBi.xlsx",
          columns: ASSET_TEMPLATE_COLUMNS,
        };
    }
  }

  public static async downloadTemplate(entityType: CatalogImportEntityType, dynamicOptions?: Record<string, readonly string[]>): Promise<void> {
    const template = this.getTemplate(entityType);
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(template.title);

    // Calculate dynamic column widths
    template.columns.forEach((col, index) => {
      const headerText = col.required ? `${col.headerName} (*)` : col.headerName;
      const maxLength = Math.max(headerText.length, col.sampleValue.length);
      const colWidth = Math.max(maxLength + 6, 16);

      const worksheetColumn = worksheet.getColumn(index + 1);
      worksheetColumn.width = colWidth;
    });

    // Add Header Row
    const headers = template.columns.map((c) => (c.required ? `${c.headerName} (*)` : c.headerName));
    const headerRow = worksheet.addRow(headers);
    headerRow.height = 26;

    // Style Header Cells ONLY (Cell by cell to avoid infinite row fill)
    headerRow.eachCell((cell) => {
      cell.font = { name: "Segoe UI", size: 11, bold: true, color: { argb: "FFFFFF" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "0078D4" },
      };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = {
        top: { style: "thin", color: { argb: "005A9E" } },
        left: { style: "thin", color: { argb: "005A9E" } },
        bottom: { style: "thin", color: { argb: "005A9E" } },
        right: { style: "thin", color: { argb: "005A9E" } },
      };
    });

    // Add Sample Row
    const sampleRowValues = template.columns.map((c) => c.sampleValue);
    const sampleRow = worksheet.addRow(sampleRowValues);
    sampleRow.height = 22;

    sampleRow.eachCell((cell) => {
      cell.font = { name: "Segoe UI", size: 10, color: { argb: "323130" } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = {
        top: { style: "thin", color: { argb: "E1DFDD" } },
        left: { style: "thin", color: { argb: "E1DFDD" } },
        bottom: { style: "thin", color: { argb: "E1DFDD" } },
        right: { style: "thin", color: { argb: "E1DFDD" } },
      };
    });

    // Add Data Validations after populating the actual rows
    template.columns.forEach((col, index) => {
      const options = dynamicOptions?.[col.key] || col.options;
      const isStrict = !!col.options; // Nếu có options tĩnh thì là bắt buộc
      if (options && options.length > 0) {
        for (let i = 2; i <= 1000; i++) {
          worksheet.getCell(i, index + 1).dataValidation = {
            type: 'list',
            allowBlank: !col.required,
            formulae: [`"${options.join(',')}"`],
            showErrorMessage: isStrict,
            errorStyle: isStrict ? 'stop' : undefined,
            errorTitle: isStrict ? 'Lỗi dữ liệu' : undefined,
            error: isStrict ? 'Vui lòng chọn một giá trị trong danh sách.' : undefined,
          };
        }
      }
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", template.fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  public static async exportData(
    entityType: CatalogImportEntityType,
    dataRows: readonly any[],
    projectMap?: Map<number, string>
  ): Promise<void> {
    const template = this.getTemplate(entityType);
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(template.title);

    const headers = template.columns.map((c) => c.headerName);
    const headerRow = worksheet.addRow(headers);
    headerRow.height = 26;

    headerRow.eachCell((cell) => {
      cell.font = { name: "Segoe UI", size: 11, bold: true, color: { argb: "FFFFFF" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "0078D4" },
      };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = {
        top: { style: "thin", color: { argb: "005A9E" } },
        left: { style: "thin", color: { argb: "005A9E" } },
        bottom: { style: "thin", color: { argb: "005A9E" } },
        right: { style: "thin", color: { argb: "005A9E" } },
      };
    });

    dataRows.forEach((item) => {
      let rowValues: string[] = [];
      if (entityType === "customers") {
        rowValues = [
          item.code || "",
          item.name || "",
          item.phone || "",
          item.email || "",
          item.region || "Toàn quốc",
          item.serviceGroup || "Warranty",
          item.isActive ? "Hoạt động" : "Không hoạt động",
        ];
      } else if (entityType === "projects") {
        rowValues = [
          item.code || "",
          item.projectName || item.code || "",
          item.customerName || "",
          item.owningRegion || "North",
          item.customerServiceStartAt ? item.customerServiceStartAt.toISOString().split("T")[0] : "",
          item.customerServiceEndAt ? item.customerServiceEndAt.toISOString().split("T")[0] : "",
          item.slaPolicy || "",
          item.supportTeam || "",
          item.isActive ? "Đang áp dụng" : "Ngưng áp dụng",
        ];
      } else if (entityType === "assets") {
        const prjCode = projectMap ? (projectMap.get(item.supportProjectId) || String(item.supportProjectId || "")) : String(item.supportProjectId || "");
        rowValues = [
          item.assetCode || "",
          prjCode,
          item.assetName || item.assetCode || "",
          item.assetType || "",
          item.techGroup || "",
          item.serialNumber || "",
          item.vendorName || "",
          item.partNumber || "",
          item.installationLocation || "",
          item.warrantyStartAt ? item.warrantyStartAt.toISOString().split("T")[0] : "",
          item.warrantyEndAt ? item.warrantyEndAt.toISOString().split("T")[0] : "",
          item.status || "Operating",
        ];
      }

      const row = worksheet.addRow(rowValues);
      row.height = 22;
      row.eachCell((cell) => {
        cell.font = { name: "Segoe UI", size: 10, color: { argb: "323130" } };
        cell.alignment = { vertical: "middle", horizontal: "left" };
        cell.border = {
          top: { style: "thin", color: { argb: "E1DFDD" } },
          left: { style: "thin", color: { argb: "E1DFDD" } },
          bottom: { style: "thin", color: { argb: "E1DFDD" } },
          right: { style: "thin", color: { argb: "E1DFDD" } },
        };
      });
    });

    template.columns.forEach((col, index) => {
      let maxLen = col.headerName.length;
      worksheet.getColumn(index + 1).eachCell({ includeEmpty: true }, (cell) => {
        if (cell.value) {
          maxLen = Math.max(maxLen, String(cell.value).length);
        }
      });
      worksheet.getColumn(index + 1).width = Math.max(maxLen + 4, 15);
    });

    const exportFileName = `Export_${template.title}_${new Date().toISOString().split("T")[0]}.xlsx`;

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", exportFileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}
