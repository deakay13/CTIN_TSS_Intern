import type { IParsedProjectRecord } from "./ProjectDataParser";
import type { IProjectDeviceAuditSharePointItem } from "../repositories/ProjectDeviceAuditRepository";
import { PROJECT_IMPORT_UNKNOWN_VENDOR_CODE } from "../constants";
import { deviceConflictMessage, formatSourceRows, missingDeviceFieldMessage } from "./ProjectImportMessages";
import { normalizeSupportPeriodDate, projectDeviceSupportPeriodKey } from "./ProjectDeviceSupportPeriodPolicy";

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

export interface IPreparedProjectRecord extends IParsedProjectRecord {
  /** Internal import intent; revalidated against SharePoint before any writes. */
  preserveExistingSupplier?: boolean;
}

export interface IProjectDeviceSourcePreparation {
  records: IPreparedProjectRecord[];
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
  { recordField: "deviceName", field: "DeviceName", label: "Tên thiết bị", required: false },
  { recordField: "partNumber", field: "PartNumber", label: "Mã linh kiện", required: false },
  { recordField: "supplier", field: "VendorId", label: "Nhà cung cấp", required: false },
];

export function isBlockingProjectDeviceSourceIssueCode(code: string): code is ProjectDeviceSourceIssueCode {
  return code === "EXCEL_CONFLICT"
    || code === "EXCEL_MISSING_REQUIRED_VALUE";
}

/**
 * Descriptions such as "2 module" are not device serial numbers. They are
 * deliberately excluded from both reconciliation and import without a warning.
 */
export function shouldIgnoreProjectDeviceSerial(serialNumber: string): boolean {
  return /\s/.test(String(serialNumber || "").trim());
}

export function prepareProjectDeviceSource(
  records: readonly IPreparedProjectRecord[],
  devices: readonly IProjectDeviceAuditSharePointItem[] = [],
): IProjectDeviceSourcePreparation {
  const issues: IProjectDeviceSourceIssue[] = [];
  const preparedRecords = records
    .filter(record => !shouldIgnoreProjectDeviceSerial(record.serialNumber))
    .map(record => ({ ...record }));
  const groups = new Map<string, IPreparedProjectRecord[]>();
  const supplierGroups = new Map<string, IPreparedProjectRecord[]>();
  const devicesBySerial = new Map<string, IProjectDeviceAuditSharePointItem[]>();
  devices.forEach(device => {
    const key = device.serialNumber.trim().toLocaleLowerCase();
    devicesBySerial.set(key, [...(devicesBySerial.get(key) || []), device]);
  });

  preparedRecords.forEach(record => {
    const serialKey = normalizeText(record.serialNumber);
    if (!serialKey) return;

    const groupKey = projectSerialKey(record.projectCode, serialKey);
    const group = groups.get(groupKey) || [];
    group.push(record);
    groups.set(groupKey, group);
    const supplierGroup = supplierGroups.get(serialKey) || [];
    supplierGroup.push(record);
    supplierGroups.set(serialKey, supplierGroup);
  });

  supplierGroups.forEach(group => {
    const serialNumber = group[0].serialNumber.trim();
    const sourceRows = group.map(record => record.sourceRow || 0);
    const distinctValues = getDistinctValues(group.map(record => record.supplier));
    const preserveSupplier = group.some(record => record.preserveExistingSupplier);
    if (distinctValues.length <= 1 && !preserveSupplier) {
      const canonicalValue = distinctValues[0] || "";
      if (canonicalValue) group.forEach(record => { record.supplier = canonicalValue; });
      return;
    }

    const matches = devicesBySerial.get(serialNumber.toLocaleLowerCase()) || [];
    const supplier = matches.length === 1 ? matches[0].vendorCode.trim() : "";
    if (supplier && normalizeText(supplier) !== normalizeText(PROJECT_IMPORT_UNKNOWN_VENDOR_CODE)) {
      group.forEach(record => { record.preserveExistingSupplier = true; });
      return;
    }
    group.forEach(record => { delete record.preserveExistingSupplier; });
    issues.push({
      code: "EXCEL_CONFLICT",
      serialNumber,
      sourceRows,
      field: "VendorId",
      fieldLabel: "Nhà cung cấp",
      values: distinctValues,
      message: preserveSupplier
        ? `Serial ${serialNumber}: không còn xác định được duy nhất một thiết bị có nhà cung cấp cụ thể trên SharePoint. Vui lòng đối soát lại nhà cung cấp trước khi nhập.`
        : deviceConflictMessage("Nhà cung cấp", serialNumber, distinctValues,
          group.map(record => ({ sourceRow: record.sourceRow, value: record.supplier }))),
    });
  });

  const periodGroups = new Map<string, IPreparedProjectRecord[]>();
  preparedRecords.forEach(record => {
    try {
      projectDeviceSupportPeriodKey({ projectId: 1, deviceId: 1, supportStartAt: record.startDateSup, supportEndAt: record.endDateSup });
      record.startDateSup = normalizeSupportPeriodDate(record.startDateSup);
      record.endDateSup = normalizeSupportPeriodDate(record.endDateSup);
    } catch (error) {
      issues.push({ code: "EXCEL_CONFLICT", serialNumber: record.serialNumber, sourceRows: [record.sourceRow || 0], field: "SupportStartAt", fieldLabel: "Khoảng hỗ trợ", values: [record.startDateSup, record.endDateSup], message: error instanceof Error ? error.message : String(error) });
    }
    if (!record.po.trim()) return;
    const key = `${projectSerialKey(record.projectCode, normalizeText(record.serialNumber))}\u0000${normalizeText(record.po)}`;
    periodGroups.set(key, [...(periodGroups.get(key) || []), record]);
  });
  periodGroups.forEach(group => {
    const serialNumber = group[0].serialNumber.trim();
    const sourceRows = group.map(record => record.sourceRow || 0);
    ([
      { recordField: "startDateSup", field: "SupportStartAt", label: "Ngày bắt đầu hỗ trợ" },
      { recordField: "endDateSup", field: "SupportEndAt", label: "Ngày kết thúc hỗ trợ" },
    ] as const).forEach(field => {
      const values = getDistinctValues(group.map(record => record[field.recordField]), "date");
      if (values.length <= 1) {
        if (values.length) group.forEach(record => { record[field.recordField] = values[0]; });
        return;
      }
      issues.push({
        code: "EXCEL_CONFLICT",
        serialNumber,
        sourceRows,
        field: field.field,
        fieldLabel: field.label,
        values,
        message: deviceConflictMessage(field.label, serialNumber, values,
          group.map(record => ({ sourceRow: record.sourceRow, value: record[field.recordField] })), "date"),
      });
    });
    const start = group[0].startDateSup;
    const end = group[0].endDateSup;
    if (start && end && start > end && !issues.some(issue => issue.serialNumber === serialNumber && issue.sourceRows.some(row => sourceRows.indexOf(row) >= 0))) {
      issues.push({ code: "EXCEL_CONFLICT", serialNumber, sourceRows, field: "SupportStartAt", fieldLabel: "Khoảng hỗ trợ", values: [start, end], message: `PO ${group[0].po}, serial ${serialNumber}: ngày bắt đầu hỗ trợ sau ngày kết thúc sau khi bổ sung ngày trong cùng PO.` });
    }
  });

  groups.forEach(group => {
    const serialNumber = group[0].serialNumber.trim();
    const sourceRows = group.map(record => record.sourceRow || 0);

    DEVICE_FIELDS.forEach(fieldPolicy => {
      if (fieldPolicy.recordField === "supplier") return;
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
          message: deviceConflictMessage(fieldPolicy.label, serialNumber, distinctValues,
            group.map(record => ({ sourceRow: record.sourceRow, value: record[fieldPolicy.recordField] })), fieldPolicy.kind),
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
            message: missingDeviceFieldMessage(fieldPolicy.label, serialNumber, sourceRows),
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

function projectSerialKey(projectCode: string, serialKey: string): string {
  return `${normalizeText(projectCode)}\u0000${serialKey}`;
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
