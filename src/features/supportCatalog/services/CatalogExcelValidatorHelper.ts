import type { CatalogImportEntityType, ICatalogExcelColumn } from "./CatalogExcelTemplateService";
import type { ICatalogImportRowResult } from "./CatalogExcelValidatorService";

export class CatalogExcelValidatorHelper {
  public static validateRequiredFields(
    templateColumns: readonly ICatalogExcelColumn[],
    data: Record<string, string>,
    errors: string[]
  ): void {
    templateColumns.forEach((col) => {
      if (col.required && !data[col.key]) {
        errors.push(`Trường '${col.headerName}' không được để trống.`);
      }
    });
  }

  public static validateOptions(
    templateColumns: readonly ICatalogExcelColumn[],
    data: Record<string, string>,
    errors: string[]
  ): void {
    templateColumns.forEach((col) => {
      const options = col.options;
      if (options && options.length > 0 && data[col.key]) {
        const val = data[col.key].trim().toLowerCase();
        const isValidOption = options.some((opt) => opt.trim().toLowerCase() === val);
        if (!isValidOption) {
          errors.push(
            `Cột '${col.headerName}': Giá trị "${data[col.key]}" không hợp lệ. Vui lòng chọn một trong các giá trị sau: ${options.join(", ")}`
          );
        }
      }
    });
  }

  public static validateDates(
    templateColumns: readonly ICatalogExcelColumn[],
    data: Record<string, string>,
    dateKeys: string[],
    errors: string[]
  ): void {
    templateColumns.forEach((col) => {
      if (dateKeys.includes(col.key) && data[col.key]) {
        const str = data[col.key].trim();
        const stdDate = new Date(str);
        const isDmY = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/.test(str);
        const isYmd = /^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/.test(str);
        if (isNaN(stdDate.getTime()) && !isDmY && !isYmd) {
          errors.push(
            `Trường '${col.headerName}' có giá trị "${data[col.key]}" không đúng định dạng Ngày (VD: YYYY-MM-DD hoặc DD/MM/YYYY).`
          );
        }
      }
    });
  }

  public static validateEntitySpecific(
    entityType: CatalogImportEntityType,
    data: Record<string, string>,
    errors: string[],
    referencedKeys: Set<string>,
    deviceKeys: Set<string>,
    poKeys: Set<string>,
    vendorKeys: Set<string>
  ): void {
    if (entityType === "customers") {
      if (data.code && !/^[A-Z0-9_-]{3,30}$/i.test(data.code.trim())) {
        errors.push(
          `Cột 'Mã Khách hàng': Mã "${data.code}" không hợp lệ (chỉ được chứa chữ cái, chữ số, dấu gạch ngang từ 3 đến 30 ký tự).`
        );
      }
      if (data.name && (data.name.trim().length < 2 || data.name.trim().length > 250)) {
        errors.push(`Cột 'Tên Khách hàng': Tên "${data.name}" phải từ 2 đến 250 ký tự.`);
      }
    } else if (entityType === "projects") {
      this.validateProjectForeignKeys(data, errors, referencedKeys, deviceKeys, poKeys, vendorKeys);
    } else if (entityType === "assets") {
      if (data.serialNumber && !/^[A-Z0-9_\-\/\.\:\#\s]{2,100}$/i.test(data.serialNumber.trim())) {
        errors.push(
          `Cột 'Serial Number': Số Serial "${data.serialNumber}" không hợp lệ (chỉ được chứa từ 2 đến 100 ký tự).`
        );
      }
    }
  }

  private static validateProjectForeignKeys(
    data: Record<string, string>,
    errors: string[],
    referencedKeys: Set<string>,
    deviceKeys: Set<string>,
    poKeys: Set<string>,
    vendorKeys: Set<string>
  ): void {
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
        errors.push(
          `Cột 'Khách hàng': Khách hàng "${data.customerCode}" không tồn tại trên hệ thống hoặc đang ở trạng thái Ngưng áp dụng (IsActive=false).`
        );
      }
    }

    if (data.deviceSerialNumber && deviceKeys.size > 0) {
      const target = data.deviceSerialNumber.trim().toLowerCase();
      if (!deviceKeys.has(target)) {
        errors.push(
          `Cột 'Serial Number': Thiết bị có S/N "${data.deviceSerialNumber}" không tồn tại trong hệ thống. Vui lòng nhập thông tin thiết bị này bên trang Quản lý Thiết bị trước.`
        );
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
  }

  public static validateUniqueness(
    entityType: CatalogImportEntityType,
    data: Record<string, string>,
    errors: string[],
    fileSeenKeys: Set<string>,
    existingKeys: Set<string>
  ): void {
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
  }
}
