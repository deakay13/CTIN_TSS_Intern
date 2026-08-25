import type { IParsedProjectRecord } from "./ProjectDataParser";
import type {
  IProjectDeviceAuditRepository,
  IProjectDeviceAuditSharePointItem,
} from "../repositories/ProjectDeviceAuditRepository";

export type ProjectDeviceAuditIssueCode =
  | "EXCEL_MISSING_SERIAL"
  | "EXCEL_CONFLICT"
  | "EXCEL_MISSING_REQUIRED_VALUE"
  | "SHAREPOINT_DEVICE_MISSING"
  | "SHAREPOINT_ONLY"
  | "SHAREPOINT_MISSING_SERIAL"
  | "SHAREPOINT_MISSING_VALUE"
  | "VALUE_MISMATCH";

export interface IProjectDeviceAuditIssue {
  code: ProjectDeviceAuditIssueCode;
  serialNumber: string;
  sharePointId?: number;
  sourceRows: number[];
  field: string;
  fieldLabel: string;
  excelValue: string;
  sharePointValue: string;
  suggestedValue: string;
  message: string;
}

export interface IProjectDeviceAuditResult {
  excelRowCount: number;
  excelSerialCount: number;
  sharePointDeviceCount: number;
  existingSourceRowCount: number;
  matchedDeviceCount: number;
  affectedDeviceCount: number;
  issues: IProjectDeviceAuditIssue[];
}

export interface IProjectDeviceAuditCsvArtifact {
  fileName: string;
  mimeType: "text/csv;charset=utf-8";
  content: string;
}

interface IExcelDeviceGroup {
  serialKey: string;
  serialNumber: string;
  records: IParsedProjectRecord[];
  sourceRows: number[];
}

interface IAuditField {
  key: string;
  label: string;
  required: boolean;
  kind?: "date";
  excelValues: (group: IExcelDeviceGroup) => string[];
  sharePointValue: (item: IProjectDeviceAuditSharePointItem) => string;
}

const AUDIT_FIELDS: readonly IAuditField[] = [
  { key: "DeviceCode", label: "Mã thiết bị", required: true, excelValues: group => [group.serialNumber], sharePointValue: item => item.deviceCode },
  { key: "DeviceName", label: "Tên thiết bị", required: true, excelValues: group => group.records.map(record => record.deviceName), sharePointValue: item => item.deviceName },
  { key: "PartNumber", label: "Mã linh kiện", required: true, excelValues: group => group.records.map(record => record.partNumber), sharePointValue: item => item.partNumber },
  { key: "VendorId", label: "Vendor", required: true, excelValues: group => group.records.map(record => record.supplier), sharePointValue: item => item.vendorCode },
  { key: "SupportStartAt", label: "Ngày bắt đầu hỗ trợ", required: false, kind: "date", excelValues: group => group.records.map(record => record.startDateSup), sharePointValue: item => item.supportStartAt },
  { key: "SupportEndAt", label: "Ngày kết thúc hỗ trợ", required: false, kind: "date", excelValues: group => group.records.map(record => record.endDateSup), sharePointValue: item => item.supportEndAt },
];

export class ProjectDeviceAuditService {
  public constructor(
    private readonly repository: IProjectDeviceAuditRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  public async audit(records: readonly IParsedProjectRecord[]): Promise<IProjectDeviceAuditResult> {
    const devices = await this.repository.getAllDevices();
    const issues: IProjectDeviceAuditIssue[] = [];
    const groups = this.groupRecords(records, issues);
    const sharePointBySerial = new Map<string, IProjectDeviceAuditSharePointItem>();

    devices.forEach(item => {
      const serialKey = this.normalizeText(item.serialNumber);
      if (!serialKey) {
        issues.push(this.issue({
          code: "SHAREPOINT_MISSING_SERIAL",
          serialNumber: "",
          sharePointId: item.id,
          field: "SerialNumberNormalized",
          fieldLabel: "Số serial",
          sharePointValue: item.serialNumber,
          message: `Thiết bị SharePoint ID ${item.id} chưa có số serial.`,
        }));
        return;
      }
      sharePointBySerial.set(serialKey, item);
    });

    let matchedDeviceCount = 0;
    groups.forEach(group => {
      const issueCountBefore = issues.length;
      const sharePointItem = sharePointBySerial.get(group.serialKey);
      const expectedByField = new Map<string, string>();
      const conflictedFields = new Set<string>();

      AUDIT_FIELDS.forEach(field => {
        const values = this.distinct(field.excelValues(group), field.kind);
        if (values.length > 1) {
          conflictedFields.add(field.key);
          issues.push(this.issue({
            code: "EXCEL_CONFLICT",
            serialNumber: group.serialNumber,
            sharePointId: sharePointItem?.id,
            sourceRows: group.sourceRows,
            field: field.key,
            fieldLabel: field.label,
            excelValue: values.join(" | "),
            sharePointValue: sharePointItem ? field.sharePointValue(sharePointItem) : "",
            message: `${field.label} có nhiều giá trị khác nhau trong Excel.`,
          }));
          return;
        }
        const expected = values[0] || "";
        expectedByField.set(field.key, expected);
        if (!expected && field.required) {
          issues.push(this.issue({
            code: "EXCEL_MISSING_REQUIRED_VALUE",
            serialNumber: group.serialNumber,
            sharePointId: sharePointItem?.id,
            sourceRows: group.sourceRows,
            field: field.key,
            fieldLabel: field.label,
            sharePointValue: sharePointItem ? field.sharePointValue(sharePointItem) : "",
            message: `${field.label} chưa có giá trị chuẩn trong Excel.`,
          }));
        }
      });

      if (!sharePointItem) {
        issues.push(this.issue({
          code: "SHAREPOINT_DEVICE_MISSING",
          serialNumber: group.serialNumber,
          sourceRows: group.sourceRows,
          field: "SerialNumberNormalized",
          fieldLabel: "Số serial",
          excelValue: group.serialNumber,
          suggestedValue: group.serialNumber,
          message: "Không tìm thấy thiết bị tương ứng trên SharePoint.",
        }));
        return;
      }

      AUDIT_FIELDS.forEach(field => {
        if (conflictedFields.has(field.key)) return;
        const expected = expectedByField.get(field.key) || "";
        if (!expected) return;
        const actual = field.sharePointValue(sharePointItem);
        if (!actual) {
          issues.push(this.issue({
            code: "SHAREPOINT_MISSING_VALUE",
            serialNumber: group.serialNumber,
            sharePointId: sharePointItem.id,
            sourceRows: group.sourceRows,
            field: field.key,
            fieldLabel: field.label,
            excelValue: expected,
            suggestedValue: expected,
            message: `${field.label} đang trống trên SharePoint.`,
          }));
        } else if (this.normalize(actual, field.kind) !== this.normalize(expected, field.kind)) {
          issues.push(this.issue({
            code: "VALUE_MISMATCH",
            serialNumber: group.serialNumber,
            sharePointId: sharePointItem.id,
            sourceRows: group.sourceRows,
            field: field.key,
            fieldLabel: field.label,
            excelValue: expected,
            sharePointValue: actual,
            suggestedValue: expected,
            message: `${field.label} trên SharePoint khác dữ liệu Excel.`,
          }));
        }
      });

      if (issues.length === issueCountBefore) matchedDeviceCount++;
    });

    devices.forEach(item => {
      const serialKey = this.normalizeText(item.serialNumber);
      if (!serialKey || groups.has(serialKey)) return;
      issues.push(this.issue({
        code: "SHAREPOINT_ONLY",
        serialNumber: item.serialNumber,
        sharePointId: item.id,
        field: "SerialNumberNormalized",
        fieldLabel: "Số serial",
        sharePointValue: item.serialNumber,
        message: "Thiết bị có trên SharePoint nhưng không xuất hiện trong file Excel.",
      }));
    });

    const affectedKeys = new Set(issues.map(issue =>
      this.normalizeText(issue.serialNumber) || (issue.sharePointId ? `sp:${issue.sharePointId}` : `row:${issue.sourceRows.join("-")}`)
    ));
    const sharePointSerials = new Set(devices.map(item => this.normalizeText(item.serialNumber)).filter(Boolean));
    const existingSourceRowCount = records.filter(record => sharePointSerials.has(this.normalizeText(record.serialNumber))).length;

    return {
      excelRowCount: records.length,
      excelSerialCount: groups.size,
      sharePointDeviceCount: devices.length,
      existingSourceRowCount,
      matchedDeviceCount,
      affectedDeviceCount: affectedKeys.size,
      issues: issues.sort((left, right) =>
        left.serialNumber.localeCompare(right.serialNumber) || left.field.localeCompare(right.field) || left.code.localeCompare(right.code)
      ),
    };
  }

  public createCsv(result: IProjectDeviceAuditResult): IProjectDeviceAuditCsvArtifact {
    const headers = ["Mã lỗi", "Serial", "ID SharePoint", "Dòng Excel", "Trường dữ liệu", "Giá trị Excel", "Giá trị SharePoint", "Giá trị đề xuất", "Chi tiết"];
    const rows = result.issues.map(issue => [
      issue.code,
      issue.serialNumber,
      issue.sharePointId ?? "",
      issue.sourceRows.join("; "),
      issue.fieldLabel,
      issue.excelValue,
      issue.sharePointValue,
      issue.suggestedValue,
      issue.message,
    ]);
    const content = [headers, ...rows].map(row => row.map(value => this.csvCell(value)).join(",")).join("\r\n");
    const stamp = this.now().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
    return {
      fileName: `doi-soat-thiet-bi-${stamp}.csv`,
      mimeType: "text/csv;charset=utf-8",
      content: `\uFEFF${content}`,
    };
  }

  private groupRecords(records: readonly IParsedProjectRecord[], issues: IProjectDeviceAuditIssue[]): Map<string, IExcelDeviceGroup> {
    const groups = new Map<string, IExcelDeviceGroup>();
    records.forEach(record => {
      const serialNumber = record.serialNumber.trim();
      const serialKey = this.normalizeText(serialNumber);
      const sourceRow = record.sourceRow || 0;
      if (!serialKey) {
        issues.push(this.issue({
          code: "EXCEL_MISSING_SERIAL",
          sourceRows: [sourceRow],
          field: "SerialNumber",
          fieldLabel: "Số serial",
          message: "Dòng Excel chưa có số serial nên không thể đối soát thiết bị.",
        }));
        return;
      }
      const current = groups.get(serialKey) || { serialKey, serialNumber, records: [], sourceRows: [] };
      current.records.push(record);
      current.sourceRows.push(sourceRow);
      groups.set(serialKey, current);
    });
    return groups;
  }

  private distinct(values: readonly string[], kind?: "date"): string[] {
    const unique = new Map<string, string>();
    values.forEach(value => {
      const raw = String(value || "").trim();
      const normalized = this.normalize(raw, kind);
      if (normalized && !unique.has(normalized)) unique.set(normalized, raw);
    });
    return Array.from(unique.values());
  }

  private normalize(value: string, kind?: "date"): string {
    const trimmed = String(value || "").trim();
    if (kind === "date") {
      const date = trimmed.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
      if (date) return date;
    }
    return this.normalizeText(trimmed);
  }

  private normalizeText(value: string): string {
    return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  }

  private issue(input: Partial<IProjectDeviceAuditIssue> & Pick<IProjectDeviceAuditIssue, "code" | "field" | "fieldLabel" | "message">): IProjectDeviceAuditIssue {
    return {
      code: input.code,
      serialNumber: input.serialNumber || "",
      sharePointId: input.sharePointId,
      sourceRows: input.sourceRows || [],
      field: input.field,
      fieldLabel: input.fieldLabel,
      excelValue: input.excelValue || "",
      sharePointValue: input.sharePointValue || "",
      suggestedValue: input.suggestedValue || "",
      message: input.message,
    };
  }

  private csvCell(value: unknown): string {
    let text = value === undefined || value === null ? "" : String(value);
    if (/^[\t\r\n \f\v]*[=+\-@]/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }
}
