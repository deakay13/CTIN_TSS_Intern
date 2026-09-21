import type {
  IProjectImportComparisonRow,
  IProjectImportFieldComparison,
  IProjectImportProject,
  ProjectImportComparisonStatus,
} from "../models/IProjectImportComparison";
import type { IProjectDeviceAuditSharePointItem } from "../repositories/ProjectDeviceAuditRepository";
import type { IParsedProjectRecord } from "./ProjectDataParser";
import { prepareProjectDeviceSource } from "./ProjectDeviceSourcePolicy";
import { isValidProjectUpdatedDate, normalizeProjectUpdatedDate } from "./ProjectUpdatedDate";
import { formatImportValue, formatSourceRows } from "./ProjectImportMessages";
import { PROJECT_IMPORT_UNKNOWN_VENDOR_CODE } from "../constants";

export type ProjectRecordField = keyof Omit<IParsedProjectRecord, "sourceRow">;

const FIELD_LABELS: Record<ProjectRecordField, string> = {
  projectCode: "Mã dự án", projectName: "Tên dự án", po: "PO", deviceName: "Tên thiết bị",
  partNumber: "Mã linh kiện", serialNumber: "Số serial", customer: "Khách hàng", startDate: "Ngày bắt đầu",
  endDate: "Ngày kết thúc", supplier: "Nhà cung cấp", startDateSup: "Ngày bắt đầu hỗ trợ", endDateSup: "Ngày kết thúc hỗ trợ",
  customerWarning: "Cảnh báo khách hàng", vendorWarning: "Cảnh báo nhà cung cấp", snWarranty: "Bảo hành theo số serial",
  updatedDate: "Ngày cập nhật",
};

const RECORD_FIELDS = Object.keys(FIELD_LABELS) as ProjectRecordField[];
const PROJECT_FIELDS: readonly ProjectRecordField[] = ["projectName", "customer", "startDate", "endDate", "customerWarning"];
const DEVICE_FIELDS: readonly ProjectRecordField[] = ["deviceName", "partNumber", "supplier", "startDateSup", "endDateSup"];

export function buildProjectImportPreview(
  records: readonly IParsedProjectRecord[],
  devices: readonly IProjectDeviceAuditSharePointItem[],
  projects: readonly IProjectImportProject[],
): IProjectImportComparisonRow[] {
  const sourcePreparation = prepareProjectDeviceSource(records, devices);
  const preparedRecords = sourcePreparation.records;
  const sourceMessages = sourceIssueMessagesByRow(sourcePreparation.issues);
  const devicesBySerial = groupBy(devices, device => repositoryKey(device.serialNumber));
  const projectsByCode = groupBy(projects, project => repositoryKey(project.projectCode));
  const sourceByKey = groupBy(preparedRecords, liveRecordKey);
  const duplicateMessages = new Map<string, string>();
  sourceByKey.forEach((group, key) => {
    if (group.length > 1) duplicateMessages.set(key,
      `Dự án ${group[0].projectCode || "Trống"}, serial ${group[0].serialNumber || "Trống"} bị trùng trong Excel tại ${formatSourceRows(group.map(row => row.sourceRow || 0))}. Hãy kiểm tra và chỉ giữ một dòng cho mỗi cặp mã dự án và số serial.`);
  });
  const projectConflicts = findProjectGroupConflicts(preparedRecords);

  return preparedRecords.map((record, index) => {
    const messages: string[] = [...(sourceMessages.get(record.sourceRow || 0) || [])];
    const key = liveRecordKey(record);
    const matchingDevices = devicesBySerial.get(repositoryKey(record.serialNumber)) || [];
    const matchingProjects = projectsByCode.get(repositoryKey(record.projectCode)) || [];
    const device = matchingDevices[0];
    const project = matchingProjects[0];

    const location = `Excel, ${formatSourceRows([record.sourceRow || 0])}, dự án ${record.projectCode || "Trống"}`;
    if (!record.projectName.trim()) messages.push(`${location}: Tên dự án đang trống. Vui lòng bổ sung tên dự án.`);
    if (!isValidProjectUpdatedDate(record.updatedDate)) messages.push(`${location}: Ngày cập nhật “${formatImportValue(record.updatedDate, "date")}” không hợp lệ. Nhập ngày có thực theo định dạng dd/MM/yyyy hoặc để trống nếu chưa có thông tin.`);
    const duplicateMessage = duplicateMessages.get(key);
    if (duplicateMessage) messages.push(duplicateMessage);
    if (matchingDevices.length > 1) messages.push(`Serial ${record.serialNumber} khớp ${matchingDevices.length} thiết bị trên SharePoint (ID: ${matchingDevices.slice(0, 5).map(item => item.id).join(", ")}${matchingDevices.length > 5 ? ", …" : ""}). Hãy kiểm tra các bản ghi trùng trên SharePoint trước khi nhập.`);
    if (matchingProjects.length > 1) messages.push(`Mã dự án ${record.projectCode} khớp ${matchingProjects.length} dự án trên SharePoint. Hãy kiểm tra các bản ghi cùng mã trên SharePoint trước khi nhập.`);
    messages.push(...(projectConflicts.get(repositoryKey(record.projectCode)) || []));

    const currentValues = liveCurrentValues(device, project);
    const details = RECORD_FIELDS.map(field => field === "supplier" && record.preserveExistingSupplier
      ? { field, label: FIELD_LABELS[field], previous: currentValues[field], incoming: record[field], changed: false,
        resultLabel: "Excel có nhiều nhà cung cấp — giữ nhà cung cấp hiện có trên SharePoint" }
      : liveFieldComparison(field, record[field], currentValues[field]));
    const hasConflict = [...PROJECT_FIELDS, ...DEVICE_FIELDS].some(field => {
      if (field === "deviceName" || field === "partNumber" || field === "startDateSup" || field === "endDateSup") return false;
      if (field === "supplier" && record.preserveExistingSupplier) return false;
      const previous = currentValues[field];
      const incoming = clean(record[field]);
      return Boolean(previous && incoming && !sameLiveValue(field, previous, incoming)
        && !isVendorPlaceholderTransition(field, previous, incoming));
    });
    const hasFill = [...PROJECT_FIELDS, ...DEVICE_FIELDS].some(field => {
      if (field === "supplier" && record.preserveExistingSupplier) return false;
      const previous = clean(currentValues[field]);
      const incoming = clean(record[field]);
      return Boolean(!previous && incoming)
        || (field === "supplier" && Boolean(device) && (!previous || (isUnknownVendor(previous) && incoming && !isUnknownVendor(incoming))));
    });
    const hasProjectLink = Boolean(device && project && project.deviceIds.indexOf(device.id) >= 0);

    let status: ProjectImportComparisonStatus;
    if (messages.length > 0) status = "invalid";
    else if (hasConflict) status = "conflict";
    else if (!device) status = "new";
    else if (!hasProjectLink) status = "link";
    else if (hasFill) status = "fill";
    else status = "unchanged";

    return comparisonRow(record, index, status, details, messages);
  });
}

function liveCurrentValues(
  device?: IProjectDeviceAuditSharePointItem,
  project?: IProjectImportProject,
): Partial<Record<ProjectRecordField, string>> {
  return {
    ...(project ? {
      projectCode: project.projectCode, projectName: project.projectName, customer: project.customer,
      po: project.po, startDate: project.startDate, endDate: project.endDate,
      customerWarning: project.customerWarning,
    } : {}),
    ...(device ? {
      serialNumber: device.serialNumber, deviceName: device.deviceName, partNumber: device.partNumber,
      supplier: device.vendorCode, startDateSup: device.supportStartAt, endDateSup: device.supportEndAt,
    } : {}),
  };
}

function liveFieldComparison(field: ProjectRecordField, incomingValue: string, previousValue?: string): IProjectImportFieldComparison {
  const incoming = field === "updatedDate" ? normalizeProjectUpdatedDate(incomingValue) : clean(incomingValue);
  const previous = clean(previousValue);
  const hasPrevious = previousValue !== undefined;
  const replacesUnknownVendor = field === "supplier" && isUnknownVendor(previous) && Boolean(incoming) && !isUnknownVendor(incoming);
  const assignsUnknownVendor = field === "supplier" && hasPrevious && !previous && (!incoming || isUnknownVendor(incoming));
  const preservesNamedVendor = field === "supplier" && Boolean(previous) && !isUnknownVendor(previous) && isUnknownVendor(incoming);
  const changed = replacesUnknownVendor || assignsUnknownVendor
    || (!preservesNamedVendor && (Boolean(previous && incoming && !sameLiveValue(field, previous, incoming))
      || Boolean(hasPrevious && !previous && incoming && isPersistedField(field))));
  let resultLabel: string;
  if (["updatedDate", "vendorWarning", "snWarranty"].indexOf(field) >= 0) resultLabel = "Chỉ có dữ liệu Excel để tham khảo";
  else if (field === "supplier" && !hasPrevious && !incoming) resultLabel = "Khi nhập sẽ dùng UNKNOWN";
  else if (assignsUnknownVendor) resultLabel = "Bổ sung UNKNOWN trên SharePoint";
  else if (replacesUnknownVendor) resultLabel = "Thay UNKNOWN bằng nhà cung cấp Excel";
  else if (preservesNamedVendor) resultLabel = "Giữ nhà cung cấp hiện có trên SharePoint";
  else if (field === "po" && previous && incoming && !sameLiveValue(field, previous, incoming)) resultLabel = "Sẽ gộp PO vào Dự án";
  else if (!hasPrevious) resultLabel = PROJECT_FIELDS.indexOf(field) >= 0 || field === "po" || field === "projectCode"
    ? "Chưa tìm thấy dự án trên SharePoint" : "Chưa tìm thấy thiết bị trên SharePoint";
  else if (!previous && !incoming) resultLabel = "Cả hai đều trống";
  else if (previous && !incoming) resultLabel = "Excel trống — giữ dữ liệu SharePoint";
  else if (!changed) resultLabel = "Khớp dữ liệu";
  else if (!previous) resultLabel = "Bổ sung ô trống";
  else resultLabel = "Khác dữ liệu — giữ giá trị SharePoint";
  return {
    field,
    label: FIELD_LABELS[field],
    ...(hasPrevious ? { previous } : {}),
    incoming,
    changed,
    resultLabel,
  };
}

function comparisonRow(
  record: IParsedProjectRecord,
  index: number,
  status: ProjectImportComparisonStatus,
  details: readonly IProjectImportFieldComparison[],
  messages: readonly string[],
): IProjectImportComparisonRow {
  return {
    id: `${recordKey(record) || "row"}:${record.sourceRow || index + 1}:${index}`,
    sourceRow: record.sourceRow || 0,
    projectCode: clean(record.projectCode),
    serialNumber: clean(record.serialNumber),
    deviceName: clean(record.deviceName),
    updatedDate: normalizeProjectUpdatedDate(record.updatedDate),
    status,
    details,
    messages,
  };
}

export interface IProjectFieldConflict {
  field: ProjectRecordField;
  fieldLabel: string;
  projectCode: string;
  /** Distinct display values, capped at MAX_PROJECT_CONFLICT_VALUES — see totalValueCount for the true count. */
  values: string[];
  totalValueCount: number;
  sourceRows: number[];
}

const MAX_PROJECT_CONFLICT_VALUES = 8;

/** Finds, per project code, which project-level fields disagree across the project's Excel rows. */
export function findProjectFieldConflicts(records: readonly IParsedProjectRecord[]): Map<string, IProjectFieldConflict[]> {
  const conflicts = new Map<string, IProjectFieldConflict[]>();
  groupBy(records, record => repositoryKey(record.projectCode)).forEach((group, key) => {
    if (!key) return;
    PROJECT_FIELDS.forEach(field => {
      const byValue = new Map<string, { original: string; sourceRows: number[] }>();
      group.forEach(record => {
        const comparable = liveComparableValue(field, record[field]);
        const entry = byValue.get(comparable) || { original: clean(record[field]), sourceRows: [] };
        if (record.sourceRow) entry.sourceRows.push(record.sourceRow);
        byValue.set(comparable, entry);
      });
      if (byValue.size > 1) {
        const displayValues = Array.from(byValue, ([comparable, entry]) => {
          const date = (field === "startDate" || field === "endDate")
            ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(comparable) : null;
          return date ? `${date[3]}/${date[2]}/${date[1]}` : entry.original || "Trống";
        });
        const sourceRows = Array.from(byValue.values()).flatMap(entry => entry.sourceRows).sort((a, b) => a - b);
        const fieldConflicts = conflicts.get(key) || [];
        fieldConflicts.push({
          field, fieldLabel: FIELD_LABELS[field], projectCode: clean(group[0].projectCode),
          values: displayValues.slice(0, MAX_PROJECT_CONFLICT_VALUES), totalValueCount: displayValues.length,
          sourceRows,
        });
        conflicts.set(key, fieldConflicts);
      }
    });
  });
  return conflicts;
}

export function formatProjectFieldConflictMessage(conflict: IProjectFieldConflict): string {
  const differingValues = conflict.values.join(conflict.totalValueCount === 2 ? " và " : "; ");
  const remainder = conflict.totalValueCount > conflict.values.length
    ? `; và ${conflict.totalValueCount - conflict.values.length} giá trị khác` : "";
  return `${conflict.fieldLabel} của dự án ${conflict.projectCode} không thống nhất trong Excel: ${differingValues}${remainder}.`;
}

export function findProjectGroupConflicts(records: readonly IParsedProjectRecord[]): Map<string, string[]> {
  const conflicts = new Map<string, string[]>();
  findProjectFieldConflicts(records).forEach((fieldConflicts, key) => {
    conflicts.set(key, fieldConflicts.map(formatProjectFieldConflictMessage));
  });
  return conflicts;
}

function groupBy<T>(items: readonly T[], keySelector: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  items.forEach(item => {
    const key = keySelector(item);
    const group = groups.get(key) || [];
    group.push(item);
    groups.set(key, group);
  });
  return groups;
}

function recordKey(record: IParsedProjectRecord): string {
  return `${normalizeKey(record.projectCode)}\u0000${normalizeKey(record.serialNumber)}`;
}

function liveRecordKey(record: IParsedProjectRecord): string {
  return `${repositoryKey(record.projectCode)}\u0000${repositoryKey(record.serialNumber)}`;
}

function sameLiveValue(field: ProjectRecordField, left: string, right: string): boolean {
  return liveComparableValue(field, left) === liveComparableValue(field, right);
}

function liveComparableValue(field: ProjectRecordField, value: string): string {
  const text = clean(value);
  if (["startDate", "endDate", "startDateSup", "endDateSup"].indexOf(field) >= 0) return datePart(text);
  if (["customer", "po", "supplier"].indexOf(field) >= 0) return repositoryKey(text);
  return text;
}

function datePart(value: string): string {
  return /^(\d{4}-\d{2}-\d{2})/.exec(value)?.[1] || value;
}

function isPersistedField(field: ProjectRecordField): boolean {
  return PROJECT_FIELDS.indexOf(field) >= 0 || field === "po" || DEVICE_FIELDS.indexOf(field) >= 0;
}

function isVendorPlaceholderTransition(field: ProjectRecordField, previous: string, incoming: string): boolean {
  return field === "supplier" && (isUnknownVendor(previous) || isUnknownVendor(incoming));
}

function isUnknownVendor(value: string): boolean {
  return repositoryKey(value) === repositoryKey(PROJECT_IMPORT_UNKNOWN_VENDOR_CODE);
}

function normalizeKey(value: string): string {
  return clean(value).replace(/\s+/g, " ").toLocaleLowerCase("vi-VN");
}

function repositoryKey(value: string): string {
  return clean(value).toLocaleLowerCase();
}

function sourceIssueMessagesByRow(issues: ReturnType<typeof prepareProjectDeviceSource>["issues"]): Map<number, string[]> {
  const messages = new Map<number, string[]>();
  issues.forEach(issue => issue.sourceRows.forEach(sourceRow => {
    const rowMessages = messages.get(sourceRow) || [];
    if (rowMessages.indexOf(issue.message) < 0) rowMessages.push(issue.message);
    messages.set(sourceRow, rowMessages);
  }));
  return messages;
}

function clean(value: unknown): string {
  return value === undefined || value === null ? "" : String(value).trim();
}
