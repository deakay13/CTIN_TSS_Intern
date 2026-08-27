import type { IParsedProjectRecord } from "./ProjectDataParser";

export type ProjectDeviceSourceIssueCode =
  | "EXCEL_MISSING_SERIAL"
  | "EXCEL_CONFLICT"
  | "EXCEL_MISSING_REQUIRED_VALUE";

export interface IProjectDeviceSourceIssue {
  code: ProjectDeviceSourceIssueCode;
  serialNumber: string;
  sourceRows: number[];
  field: string;
  fieldLabel: string;
  values: string[];
  message: string;
}

export interface IProjectDeviceSourcePreparation {
  records: IParsedProjectRecord[];
  issues: IProjectDeviceSourceIssue[];
}

type DeviceRecordField = "deviceName" | "partNumber" | "supplier" | "startDateSup" | "endDateSup";

interface IDeviceFieldPolicy {
  recordField: DeviceRecordField;
  field: string;
  label: string;
  required: boolean;
  kind?: "date";
}

const DEVICE_FIELDS: readonly IDeviceFieldPolicy[] = [
  { recordField: "deviceName", field: "DeviceName", label: "Tên thiết bị", required: true },
  { recordField: "partNumber", field: "PartNumber", label: "Mã linh kiện", required: true },
  { recordField: "supplier", field: "VendorId", label: "Vendor", required: true },
  { recordField: "startDateSup", field: "SupportStartAt", label: "Ngày bắt đầu hỗ trợ", required: false, kind: "date" },
  { recordField: "endDateSup", field: "SupportEndAt", label: "Ngày kết thúc hỗ trợ", required: false, kind: "date" },
];

export function isBlockingProjectDeviceSourceIssueCode(code: string): code is ProjectDeviceSourceIssueCode {
  return code === "EXCEL_MISSING_SERIAL"
    || code === "EXCEL_CONFLICT"
    || code === "EXCEL_MISSING_REQUIRED_VALUE";
}

export function prepareProjectDeviceSource(
  records: readonly IParsedProjectRecord[],
): IProjectDeviceSourcePreparation {
  const issues: IProjectDeviceSourceIssue[] = [];
  const preparedRecords = records.map(record => ({ ...record }));
  const groups = new Map<string, IParsedProjectRecord[]>();

  preparedRecords.forEach(record => {
    const serialKey = normalizeText(record.serialNumber);
    if (!serialKey) {
      issues.push({
        code: "EXCEL_MISSING_SERIAL",
        serialNumber: "",
        sourceRows: [record.sourceRow || 0],
        field: "SerialNumberNormalized",
        fieldLabel: "Số serial",
        values: [],
        message: "Dòng dữ liệu chưa có số serial thiết bị.",
      });
      return;
    }

    const group = groups.get(serialKey) || [];
    group.push(record);
    groups.set(serialKey, group);
  });

  groups.forEach(group => {
    const serialNumber = group[0].serialNumber.trim();
    const sourceRows = group.map(record => record.sourceRow || 0);

    DEVICE_FIELDS.forEach(fieldPolicy => {
      const distinctValues = getDistinctValues(
        group.map(record => record[fieldPolicy.recordField]),
        fieldPolicy.kind,
      );

      if (distinctValues.length > 1) {
        issues.push({
          code: "EXCEL_CONFLICT",
          serialNumber,
          sourceRows,
          field: fieldPolicy.field,
          fieldLabel: fieldPolicy.label,
          values: distinctValues,
          message: `${fieldPolicy.label} có nhiều giá trị khác nhau cho cùng một số serial.`,
        });
        return;
      }

      const canonicalValue = distinctValues[0] || "";
      if (!canonicalValue) {
        if (fieldPolicy.required) {
          issues.push({
            code: "EXCEL_MISSING_REQUIRED_VALUE",
            serialNumber,
            sourceRows,
            field: fieldPolicy.field,
            fieldLabel: fieldPolicy.label,
            values: [],
            message: `${fieldPolicy.label} chưa có giá trị chuẩn cho thiết bị.`,
          });
        }
        return;
      }

      group.forEach(record => {
        record[fieldPolicy.recordField] = canonicalValue;
      });
    });
  });

  return { records: preparedRecords, issues };
}

function getDistinctValues(values: readonly string[], kind?: "date"): string[] {
  const byNormalizedValue = new Map<string, string>();
  values.forEach(value => {
    const trimmedValue = String(value || "").trim();
    const normalizedValue = kind === "date" ? normalizeDate(trimmedValue) : normalizeText(trimmedValue);
    if (normalizedValue && !byNormalizedValue.has(normalizedValue)) {
      byNormalizedValue.set(normalizedValue, trimmedValue);
    }
  });
  return Array.from(byNormalizedValue.values());
}

function normalizeText(value: string): string {
  return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("vi-VN");
}

function normalizeDate(value: string): string {
  const trimmedValue = String(value || "").trim();
  const isoDate = /^(\d{4}-\d{2}-\d{2})/.exec(trimmedValue);
  return isoDate ? isoDate[1] : normalizeText(trimmedValue);
}
