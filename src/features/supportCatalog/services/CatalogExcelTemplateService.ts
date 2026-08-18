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
  { headerName: "Mã Khách hàng", key: "code", required: true, sampleValue: "KH-EVN", description: "Mã duy nhất của khách hàng (VD: KH-EVN, EVN, VIETTEL)" },
  { headerName: "Tên Khách hàng", key: "name", required: true, sampleValue: "Tập đoàn Điện lực Việt Nam (EVN)", description: "Tên hiển thị đầy đủ của Khách hàng" },
  { headerName: "Số điện thoại", key: "phone", required: false, sampleValue: "0901234567", description: "Số điện thoại liên hệ dùng để tự động map Khách hàng, Dự án, Thiết bị" },
  { headerName: "Email", key: "email", required: false, sampleValue: "contact@evn.com.vn", description: "Email hoặc Domain (VD: evn.com.vn) dùng để tự động map Khách hàng, Dự án, Thiết bị" },
  { headerName: "Khu vực", key: "region", required: true, sampleValue: "Toàn quốc", description: "Toàn quốc, Miền Bắc, Miền Trung, Miền Nam", options: ["Toàn quốc", "Miền Bắc", "Miền Trung", "Miền Nam"] },
  { headerName: "Nhóm dịch vụ", key: "serviceGroup", required: true, sampleValue: "Bảo hành", description: "Bảo hành, Sau dự án, Hỗ trợ", options: ["Bảo hành", "Sau dự án", "Hỗ trợ"] },
  { headerName: "Trạng thái", key: "status", required: true, sampleValue: "Hoạt động", description: "Hoạt động HOẶC Không hoạt động", options: ["Hoạt động", "Không hoạt động"] },
];

export const PROJECT_TEMPLATE_COLUMNS: readonly ICatalogExcelColumn[] = [
  { headerName: "Mã Dự án", key: "code", required: true, sampleValue: "DA-2026-001", description: "Mã duy nhất của dự án" },
  { headerName: "Tên Dự án", key: "name", required: true, sampleValue: "Nâng cấp Hạ tầng Core Network", description: "Tên chi tiết dự án" },
  { headerName: "PO", key: "poCode", required: false, sampleValue: "PO-001", description: "Mã đơn hàng PO" },
  { headerName: "Tên thiết bị", key: "deviceName", required: false, sampleValue: "Switch Cisco", description: "Tên thiết bị" },
  { headerName: "Part Number", key: "devicePartNumber", required: false, sampleValue: "PN-12345", description: "Part Number của thiết bị" },
  { headerName: "S/N", key: "deviceSerialNumber", required: false, sampleValue: "SN-12345", description: "Serial Number của thiết bị" },
  { headerName: "Khách hàng", key: "customerCode", required: true, sampleValue: "KH-VNPT", description: "Mã khách hàng sở hữu dự án" },
  { headerName: "Ngày bắt đầu dịch vụ", key: "serviceStartDate", required: false, sampleValue: "2026-01-01", description: "Định dạng YYYY-MM-DD" },
  { headerName: "Ngày kết thúc dịch vụ", key: "serviceEndDate", required: false, sampleValue: "2026-12-31", description: "Định dạng YYYY-MM-DD" },
  { headerName: "Vendor", key: "vendorID", required: false, sampleValue: "VND-01", description: "Mã Vendor" },
  { headerName: "Ngày bắt đầu cung cấp", key: "vendorServiceStartAt", required: false, sampleValue: "2026-01-01", description: "Định dạng YYYY-MM-DD" },
  { headerName: "Ngày kết thúc cung cấp", key: "vendorServiceEndAt", required: false, sampleValue: "2026-12-31", description: "Định dạng YYYY-MM-DD" },
  { headerName: "Cảnh báo Khách hàng", key: "customerWarning", required: false, sampleValue: "Cần chú ý VIP", description: "Ghi chú cảnh báo đối với khách hàng" },
  { headerName: "Cảnh báo Vendor", key: "vendorWarning", required: false, sampleValue: "Cần chú ý SLA", description: "Ghi chú cảnh báo đối với vendor" },
];

export const ASSET_TEMPLATE_COLUMNS: readonly ICatalogExcelColumn[] = [
  { headerName: "Mã Thiết bị", key: "assetCode", required: true, sampleValue: "ASSET-2026-001", description: "Mã quản lý thiết bị" },
  { headerName: "Tên Thiết bị", key: "assetName", required: true, sampleValue: "Switch Cisco Catalyst 9300", description: "Tên thiết bị" },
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

    // Add Data Validations after populating the actual rows (hỗ trợ vừa chọn vừa nhập trong Excel)
    template.columns.forEach((col, index) => {
      const options = dynamicOptions?.[col.key] || col.options;
      if (options && options.length > 0) {
        for (let i = 2; i <= 1000; i++) {
          worksheet.getCell(i, index + 1).dataValidation = {
            type: 'list',
            allowBlank: true,
            formulae: [`"${options.join(',')}"`],
            showErrorMessage: false,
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
          item.serviceGroup || "Bảo hành",
          item.isActive ? "Hoạt động" : "Không hoạt động",
        ];
      } else if (entityType === "projects") {
        rowValues = [
          item.code || "",
          item.projectName || item.code || "",
          item.poCode || "",
          item.deviceName || "",
          item.devicePartNumber || "",
          item.deviceSerialNumber || "",
          item.customerCode || "",
          item.serviceStartDate ? item.serviceStartDate.toISOString().split("T")[0] : "",
          item.serviceEndDate ? item.serviceEndDate.toISOString().split("T")[0] : "",
          item.vendorID || "",
          item.vendorServiceStartAt ? item.vendorServiceStartAt.toISOString().split("T")[0] : "",
          item.vendorServiceEndAt ? item.vendorServiceEndAt.toISOString().split("T")[0] : "",
          item.customerWarning || "",
          item.vendorWarning || "",
        ];
      } else if (entityType === "assets") {
        rowValues = [
          item.assetCode || "",
          item.assetName || item.assetCode || "",
          item.assetType || "",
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
