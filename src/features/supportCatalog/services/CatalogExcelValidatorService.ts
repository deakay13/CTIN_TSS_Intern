import * as ExcelJS from "exceljs";
import type { CatalogImportEntityType, ICatalogExcelColumn } from "./CatalogExcelTemplateService";
import CatalogExcelTemplateService from "./CatalogExcelTemplateService";

export interface ICatalogImportRowResult {
  rowNumber: number;
  data: Record<string, string>;
  isValid: boolean;
  errors: string[];
}

export interface ICatalogImportValidationSummary {
  entityType: CatalogImportEntityType;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  rows: ICatalogImportRowResult[];
}

export default class CatalogExcelValidatorService {
  public static async validateFile(
    entityType: CatalogImportEntityType,
    file: File,
    existingKeys: Set<string> = new Set(),
    referencedKeys: Set<string> = new Set(),
    customerKeys: Set<string> = new Set(),
    slaKeys: Set<string> = new Set(),
    teamKeys: Set<string> = new Set(),
    deviceKeys: Set<string> = new Set(),
    poKeys: Set<string> = new Set(),
    vendorKeys: Set<string> = new Set(),
    dynamicOptions?: Record<string, readonly string[]>
  ): Promise<ICatalogImportValidationSummary> {
    const template = CatalogExcelTemplateService.getTemplate(entityType);
    let headers: string[] = [];
    let rows: string[][] = [];

    try {
      const buffer = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer);

      const worksheet = workbook.worksheets[0];
      if (worksheet) {
        const rawRows: string[][] = [];
        worksheet.eachRow({ includeEmpty: false }, (row: ExcelJS.Row) => {
          const rowValues: string[] = [];
          row.eachCell({ includeEmpty: true }, (cell: ExcelJS.Cell, colNumber: number) => {
            let val = "";
            if (cell.value instanceof Date && !isNaN(cell.value.getTime())) {
              const y = cell.value.getFullYear();
              const m = String(cell.value.getMonth() + 1).padStart(2, "0");
              const d = String(cell.value.getDate()).padStart(2, "0");
              val = `${y}-${m}-${d}`;
            } else if (cell.value && typeof cell.value === "object" && "result" in cell.value && cell.value.result instanceof Date) {
              const dt = cell.value.result as Date;
              if (!isNaN(dt.getTime())) {
                const y = dt.getFullYear();
                const m = String(dt.getMonth() + 1).padStart(2, "0");
                const d = String(dt.getDate()).padStart(2, "0");
                val = `${y}-${m}-${d}`;
              }
            } else {
              if (cell.value && typeof cell.value === "object") {
                val = JSON.stringify(cell.value);
              } else {
                val = cell.text ? String(cell.text).trim() : (cell.value !== undefined && cell.value !== null ? String(cell.value).trim() : "");
              }
            }
            rowValues[colNumber - 1] = val;
          });
          for (let i = 0; i < rowValues.length; i++) {
            if (rowValues[i] === undefined) rowValues[i] = "";
          }
          rawRows.push(rowValues);
        });

        if (rawRows.length > 0) {
          headers = rawRows[0].map((h) => h.replace(/\s*\(\*\)$/, "").trim());
          rows = rawRows.slice(1);
        }
      }
    } catch (err) {
      throw new Error("Không thể đọc tập tin Excel. Vui lòng kiểm tra lại định dạng tập tin (.xlsx, .xls).");
    }

    // Map column header name to key with flexible alias matching
    const HEADER_ALIASES: Record<string, string[]> = {
      vendorName: ["hãng", "hãng sản xuất", "hãng sx", "nhà sản xuất", "vendor", "manufacturer"],
      assetCode: ["mã thiết bị", "mã tb", "device code", "asset code"],
      assetName: ["tên thiết bị", "tên tb", "device name", "asset name"],
      assetType: ["loại", "loại thiết bị", "device type", "asset type"],
      deviceName: ["tên thiết bị", "device name"],
      devicePartNumber: ["part number", "mã part", "pn", "part", "parnumber"],
      deviceSerialNumber: ["serial number", "số serial", "serial", "sn", "s/n"],
      serialNumber: ["serial number", "số serial", "serial", "sn"],
      partNumber: ["part number", "mã part", "pn", "part"],
      installationLocation: ["vị trí thiết bị", "vị trí lắp đặt", "vị trí", "location"],
      warrantyStartAt: ["thời hạn support bắt đầu", "ngày bắt đầu support", "hạn hỗ trợ bắt đầu", "warranty start"],
      warrantyEndAt: ["thời hạn support kết thúc", "ngày kết thúc support", "hạn hỗ trợ kết thúc", "warranty end"],
      status: ["trạng thái", "status"],
      poCode: ["po", "mã po", "đơn hàng"],
      vendorID: ["nhà cung cấp", "mã nhà cung cấp", "vendor", "hãng"],
      serviceStartDate: ["dịch vụ bắt đầu", "service start date", "bắt đầu service", "ngày bắt đầu dịch vụ", "thời hạn service bắt đầu", "bắt đầu dự án"],
      serviceEndDate: ["dịch vụ kết thúc", "service end date", "kết thúc service", "ngày kết thúc dịch vụ", "thời hạn service kết thúc", "kết thúc dự án"],
      vendorServiceStartAt: ["bảo hành bắt đầu", "vendor service start", "bắt đầu cung cấp", "ngày bắt đầu cung cấp", "vendor start"],
      vendorServiceEndAt: ["bảo hành kết thúc", "vendor service end", "kết thúc cung cấp", "ngày kết thúc cung cấp", "vendor end"],
    };

    const columnMap: Record<number, ICatalogExcelColumn> = {};
    headers.forEach((header, index) => {
      const cleanHeader = header.toLowerCase().replace(/[\(\*\)\:]/g, "").trim();
      let col = template.columns.find((c) => c.headerName.toLowerCase() === cleanHeader);
      if (!col) {
        const matchedKey = Object.keys(HEADER_ALIASES).find((key) =>
          HEADER_ALIASES[key].some((alias) => cleanHeader === alias || cleanHeader.includes(alias) || alias.includes(cleanHeader))
        );
        if (matchedKey) {
          col = template.columns.find((c) => c.key === matchedKey);
        }
      }
      if (col) {
        columnMap[index] = col;
      }
    });

    const results: ICatalogImportRowResult[] = [];
    const fileSeenKeys = new Set<string>();

    rows.forEach((row, rowIndex) => {
      const rowNumber = rowIndex + 2; // Row 1 is header
      const data: Record<string, string> = {};
      const errors: string[] = [];

      template.columns.forEach((col) => {
        data[col.key] = "";
      });

      Object.entries(columnMap).forEach(([idxStr, col]) => {
        const idx = Number(idxStr);
        if (row[idx] !== undefined) {
          data[col.key] = row[idx].trim();
        }
      });

      // Standardize Date keys to YYYY-MM-DD for clean preview & import
      const dateKeys = ["serviceStartDate", "serviceEndDate", "warrantyStartAt", "warrantyEndAt", "vendorServiceStartAt", "vendorServiceEndAt"];
      template.columns.forEach((col) => {
        if (dateKeys.includes(col.key) && data[col.key]) {
          const str = data[col.key].trim();
          const parsedDate = new Date(str);
          if (!isNaN(parsedDate.getTime())) {
            const y = parsedDate.getFullYear();
            const m = String(parsedDate.getMonth() + 1).padStart(2, "0");
            const d = String(parsedDate.getDate()).padStart(2, "0");
            data[col.key] = `${y}-${m}-${d}`;
          } else {
            const dmYMatch = str.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
            if (dmYMatch) {
              const day = String(dmYMatch[1]).padStart(2, "0");
              const month = String(dmYMatch[2]).padStart(2, "0");
              const year = dmYMatch[3];
              data[col.key] = `${year}-${month}-${day}`;
            }
          }
        }
      });

      // 1. Kiểm tra trường bắt buộc không được rỗng
      template.columns.forEach((col) => {
        if (col.required && !data[col.key]) {
          errors.push(`Trường '${col.headerName}' không được để trống.`);
        }
      });

      // 1.5. Kiểm tra Data Type / Options (Chỉ validate options tĩnh bắt buộc, bỏ qua dynamic options để cho phép nhập tay)
      template.columns.forEach((col) => {
        const options = col.options;
        if (options && options.length > 0 && data[col.key]) {
          const val = data[col.key].trim().toLowerCase();
          const isValidOption = options.some(opt => opt.trim().toLowerCase() === val);
          if (!isValidOption) {
            errors.push(`Cột '${col.headerName}': Giá trị "${data[col.key]}" không hợp lệ. Vui lòng chọn một trong các giá trị sau: ${options.join(", ")}`);
          }
        }
      });

      // 2. Kiểm tra định dạng ngày (Data Type Validation for Dates)
      template.columns.forEach((col) => {
        if (dateKeys.includes(col.key) && data[col.key]) {
          const str = data[col.key].trim();
          const stdDate = new Date(str);
          const isDmY = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/.test(str);
          const isYmd = /^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/.test(str);
          if (isNaN(stdDate.getTime()) && !isDmY && !isYmd) {
            errors.push(`Trường '${col.headerName}' có giá trị "${data[col.key]}" không đúng định dạng Ngày (VD: YYYY-MM-DD hoặc DD/MM/YYYY).`);
          }
        }
      });

      if (entityType === "customers") {
        if (data.code && !/^[A-Z0-9_-]{3,30}$/i.test(data.code.trim())) {
          errors.push(`Cột 'Mã Khách hàng': Mã "${data.code}" không hợp lệ (chỉ được chứa chữ cái, chữ số, dấu gạch ngang từ 3 đến 30 ký tự).`);
        }
        if (data.name && (data.name.trim().length < 2 || data.name.trim().length > 250)) {
          errors.push(`Cột 'Tên Khách hàng': Tên "${data.name}" phải từ 2 đến 250 ký tự.`);
        }
      } else if (entityType === "projects") {
        if (data.customerCode && referencedKeys && referencedKeys.size > 0) {
          const target = data.customerCode.trim().toLowerCase();
          let found = referencedKeys.has(target);
          if (!found) {
            for (const k of Array.from(referencedKeys)) {
              if (k.length > 1 && (k.includes(target) || target.includes(k))) {
                found = true;
                break;
              }
            }
          }
          if (!found) {
            errors.push(`Cột 'Khách hàng': Khách hàng "${data.customerCode}" không tồn tại trên hệ thống hoặc đang ở trạng thái Ngưng áp dụng (IsActive=false).`);
          }
        }
        
        if (data.deviceSerialNumber && deviceKeys) {
          const target = data.deviceSerialNumber.trim().toLowerCase();
          if (!deviceKeys.has(target)) {
             errors.push(`Cột 'Serial Number': Thiết bị có S/N "${data.deviceSerialNumber}" không tồn tại trong hệ thống. Vui lòng nhập thông tin thiết bị này bên trang Quản lý Thiết bị trước.`);
          }
        }
        
        if (data.poCode && poKeys) {
          const target = data.poCode.trim().toLowerCase();
          if (!poKeys.has(target)) {
            let found = false;
            for (const k of Array.from(poKeys)) {
              if (k.length > 1 && (k.includes(target) || target.includes(k))) {
                found = true;
                break;
              }
            }
            if (!found) {
              errors.push(`Cột 'PO': Đơn hàng PO "${data.poCode}" không tồn tại trên hệ thống.`);
            }
          }
        }

        if (data.vendorID && vendorKeys) {
          const target = data.vendorID.trim().toLowerCase();
          if (!vendorKeys.has(target)) {
            let found = false;
            for (const k of Array.from(vendorKeys)) {
              if (k.length > 1 && (k.includes(target) || target.includes(k))) {
                found = true;
                break;
              }
            }
            if (!found) {
              errors.push(`Cột 'Nhà cung cấp': Nhà cung cấp "${data.vendorID}" không tồn tại trên hệ thống.`);
            }
          }
        }
      } else if (entityType === "assets") {
        if (data.serialNumber && !/^[A-Z0-9_\-\/\.\:\#\s]{2,100}$/i.test(data.serialNumber.trim())) {
          errors.push(`Cột 'Serial Number': Số Serial "${data.serialNumber}" không hợp lệ (chỉ được chứa từ 2 đến 100 ký tự).`);
        }
      }

      // 4. Kiểm tra tính duy nhất của Mã/Serial (Key Uniqueness)
      let mainKey = "";
      if (entityType === "customers") mainKey = data.code;
      else if (entityType === "projects") mainKey = data.code;
      else if (entityType === "assets") mainKey = data.serialNumber || data.assetCode;

      if (mainKey) {
        const lowerKey = mainKey.toLowerCase();
        if (fileSeenKeys.has(lowerKey)) {
          if (entityType !== "projects") {
            errors.push(`Mã/S/N '${mainKey}' bị trùng lặp trong chính file import này.`);
          }
        } else {
          fileSeenKeys.add(lowerKey);
        }

        if (existingKeys.has(lowerKey)) {
          errors.push(`Mã/S/N '${mainKey}' đã tồn tại sẵn trong hệ thống.`);
        }
      }

      results.push({
        rowNumber,
        data,
        isValid: errors.length === 0,
        errors,
      });
    });

    const validRows = results.filter((r) => r.isValid).length;
    const invalidRows = results.length - validRows;

    return {
      entityType,
      totalRows: results.length,
      validRows,
      invalidRows,
      rows: results,
    };
  }
}
