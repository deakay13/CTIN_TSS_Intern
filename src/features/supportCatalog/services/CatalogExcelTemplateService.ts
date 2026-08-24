import * as ExcelJS from "exceljs";
import { CUSTOMER_TEMPLATE_COLUMNS, PROJECT_TEMPLATE_COLUMNS, ASSET_TEMPLATE_COLUMNS } from "./CatalogExcelTemplates";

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
          item.serialNumber || "",
          item.vendorName || "",
          item.partNumber || "",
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
