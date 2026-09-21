import { ProjectDataParser, type IParsedProjectRecord } from "./ProjectDataParser";
import { deviceConflictMessage, formatImportValue, formatSourceRows, missingDeviceFieldMessage } from "./ProjectImportMessages";
import { normalizeProjectSharePointDate } from "./ProjectSharePointDate";
import { PROJECT_IMPORT_UNKNOWN_VENDOR_CODE } from "../constants";
import { prepareProjectDeviceSource, shouldIgnoreProjectDeviceSerial } from "./ProjectDeviceSourcePolicy";
import { findProjectFieldConflicts, formatProjectFieldConflictMessage, type ProjectRecordField } from "./ProjectImportComparison";
import type { IProjectImportProject } from "../models/IProjectImportComparison";
import type { IProjectPoDeviceAssignment } from "../models/IProjectPoImport";
import type { IProjectImportProjectPo } from "../models/IProjectImportComparison";
import type {
  IProjectDeviceAuditRepository,
  IProjectDeviceAuditSharePointItem,
} from "../repositories/ProjectDeviceAuditRepository";

export interface IProjectAuditProjectRepository {
  getProjects(): Promise<IProjectImportProject[]>;
  getProjectPoAssignments?(): Promise<IProjectPoDeviceAssignment[]>;
  getProjectPos?(): Promise<IProjectImportProjectPo[]>;
}

export type ProjectDeviceAuditIssueCode =
  | "EXCEL_MISSING_SERIAL"
  | "EXCEL_CONFLICT"
  | "EXCEL_MISSING_REQUIRED_VALUE"
  | "EXCEL_ROW_INVALID"
  | "PROJECT_FIELD_CONFLICT"
  | "SHAREPOINT_DEVICE_MISSING"
  | "SHAREPOINT_ONLY"
  | "SHAREPOINT_MISSING_SERIAL"
  | "SHAREPOINT_MISSING_VALUE"
  | "SHAREPOINT_VALUE_OVERWRITE"
  | "SHAREPOINT_DUPLICATE_SERIAL"
  | "SHAREPOINT_DUPLICATE_PROJECT"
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
  /** Reuse the same read for the row preview; do not scan devices twice. */
  devices: readonly IProjectDeviceAuditSharePointItem[];
  excelRowCount: number;
  excelSerialCount: number;
  sharePointDeviceCount: number;
  existingSourceRowCount: number;
  matchedDeviceCount: number;
  affectedDeviceCount: number;
  /** Devices in the Excel file with no SharePoint counterpart yet — expected for a first-time import, not a data problem. */
  newDeviceCount: number;
  /** Devices already on SharePoint that this Excel file doesn't mention — expected for a partial file, not a data problem. */
  sharePointOnlyDeviceCount: number;
  /** Distinct devices with an issue that actually needs review (excludes the two informational-only codes above). */
  attentionDeviceCount: number;
  /** Issue rows that actually need review (excludes the two informational-only codes above). */
  attentionIssueCount: number;
  issues: IProjectDeviceAuditIssue[];
}

export interface IProjectDeviceAuditCsvArtifact {
  fileName: string;
  mimeType: "text/csv;charset=utf-8";
  content: string;
}

interface IExcelDeviceGroup {
  sourceKey: string;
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

/** Field codes for project-level (not per-device) conflicts — e.g. Start/End Date disagreeing across a project's device rows. */
const PROJECT_CONFLICT_FIELD_CODES: Partial<Record<ProjectRecordField, string>> = {
  projectName: "ProjectName", customer: "ProjectCustomer", po: "ProjectPO",
  startDate: "ProjectStartDate", endDate: "ProjectEndDate", customerWarning: "ProjectCustomerWarning",
};

const AUDIT_FIELDS: readonly IAuditField[] = [
  { key: "DeviceCode", label: "Mã thiết bị", required: true, excelValues: group => [group.serialNumber], sharePointValue: item => item.deviceCode },
  { key: "DeviceName", label: "Tên thiết bị", required: false, excelValues: group => group.records.map(record => record.deviceName), sharePointValue: item => item.deviceName },
  { key: "PartNumber", label: "Mã linh kiện", required: false, excelValues: group => group.records.map(record => record.partNumber), sharePointValue: item => item.partNumber },
  { key: "VendorId", label: "Nhà cung cấp", required: false, excelValues: group => group.records.map(record => record.supplier), sharePointValue: item => item.vendorCode },
];

export class ProjectDeviceAuditService {
  public constructor(
    private readonly repository: IProjectDeviceAuditRepository,
    private readonly now: () => Date = () => new Date(),
    /** Optional: without it, a Project Code matching several SharePoint Project records goes undetected. */
    private readonly projectRepository?: IProjectAuditProjectRepository,
  ) {}

  public async audit(records: readonly IParsedProjectRecord[]): Promise<IProjectDeviceAuditResult> {
    const [allDevices, projects, assignments, pos] = await Promise.all([
      this.repository.getAllDevices(),
      this.projectRepository ? this.projectRepository.getProjects() : Promise.resolve<IProjectImportProject[]>([]),
      this.projectRepository?.getProjectPoAssignments?.() || Promise.resolve<IProjectPoDeviceAssignment[]>([]),
      this.projectRepository?.getProjectPos?.() || Promise.resolve<IProjectImportProjectPo[]>([]),
    ]);
    const devices = allDevices.filter(device => !shouldIgnoreProjectDeviceSerial(device.serialNumber));
    const sourcePreparation = prepareProjectDeviceSource(records, devices);
    const preservedSupplierSerials = new Set(sourcePreparation.records
      .filter(record => record.preserveExistingSupplier).map(record => this.normalizeText(record.serialNumber)));
    const issues: IProjectDeviceAuditIssue[] = [];
    sourcePreparation.issues.filter(issue => issue.field === "VendorId"
      || issue.field === "SupportStartAt" || issue.field === "SupportEndAt").forEach(issue => {
      issues.push(this.issue({
        code: issue.code,
        serialNumber: issue.serialNumber,
        sourceRows: issue.sourceRows,
        field: issue.field,
        fieldLabel: issue.fieldLabel,
        excelValue: issue.values.join(" | "),
        message: issue.message,
      }));
    });
    // Same-project rows can share no device yet disagree on project-level fields (e.g. two different
    // End Dates for the same Project Code). This is invisible to the per-serial checks below, which only
    // compare rows that already share a serial number, so it needs its own pass.
    findProjectFieldConflicts(sourcePreparation.records).forEach(fieldConflicts => {
      fieldConflicts.forEach(conflict => {
        issues.push(this.issue({
          code: "PROJECT_FIELD_CONFLICT",
          sourceRows: conflict.sourceRows,
          field: PROJECT_CONFLICT_FIELD_CODES[conflict.field] || conflict.field,
          fieldLabel: conflict.fieldLabel,
          excelValue: conflict.values.join(" | "),
          message: formatProjectFieldConflictMessage(conflict),
        }));
      });
    });

    // Required-field and shape checks (blank Project Name, invalid Ngày cập nhật) already block the
    // import via ProjectDataParser.getValidationErrors, called separately in ProjectImportPlan — but
    // that path never touches this report, so the same finding is repeated here purely for visibility.
    sourcePreparation.records.forEach(record => {
      const rowErrors = ProjectDataParser.getValidationErrors(record);
      if (!rowErrors.length) return;
      issues.push(this.issue({
        code: "EXCEL_ROW_INVALID",
        serialNumber: record.serialNumber,
        sourceRows: [record.sourceRow || 0],
        field: "RowValidation",
        fieldLabel: "Dữ liệu dòng",
        excelValue: [record.projectName, record.updatedDate].filter(Boolean).join(" | "),
        message: rowErrors.join(" "),
      }));
    });

    const groups = this.groupRecords(sourcePreparation.records, issues);
    const sharePointBySerial = new Map<string, IProjectDeviceAuditSharePointItem>();
    const sharePointItemsBySerial = new Map<string, IProjectDeviceAuditSharePointItem[]>();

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
      sharePointItemsBySerial.set(serialKey, [...(sharePointItemsBySerial.get(serialKey) || []), item]);
    });

    // A serial shared by two SharePoint device records is ambiguous — whichever one this reconciliation
    // matched against could be the wrong one, silently. Surface it instead of just picking the last one.
    sharePointItemsBySerial.forEach(matches => {
      if (matches.length <= 1) return;
      issues.push(this.issue({
        code: "SHAREPOINT_DUPLICATE_SERIAL",
        serialNumber: matches[0].serialNumber,
        field: "SerialNumberNormalized",
        fieldLabel: "Số serial",
        sharePointValue: matches.map(match => match.id).join(", "),
        message: `Serial ${matches[0].serialNumber} khớp ${matches.length} thiết bị trên SharePoint (ID: ${matches.map(match => match.id).join(", ")}). Đối soát chỉ dùng một trong số đó — hãy kiểm tra và gộp/xoá bản ghi trùng trên SharePoint.`,
      }));
    });

    // Same idea at the project level: a Project Code shared by two SharePoint Project records is
    // ambiguous, but this check needs the Project list — skipped entirely when it wasn't supplied.
    if (projects.length) {
      const excelProjectCodes = new Set(sourcePreparation.records.map(record => this.normalizeText(record.projectCode)).filter(Boolean));
      const projectsByCode = new Map<string, IProjectImportProject[]>();
      projects.forEach(project => {
        const key = this.normalizeText(project.projectCode);
        if (!key || !excelProjectCodes.has(key)) return;
        projectsByCode.set(key, [...(projectsByCode.get(key) || []), project]);
      });
      projectsByCode.forEach(matches => {
        if (matches.length <= 1) return;
        issues.push(this.issue({
          code: "SHAREPOINT_DUPLICATE_PROJECT",
          field: "ProjectCodeNormalized",
          fieldLabel: "Mã dự án",
          excelValue: matches[0].projectCode,
          message: `Mã dự án ${matches[0].projectCode} khớp ${matches.length} dự án trên SharePoint. Đối soát chỉ dùng một trong số đó — hãy kiểm tra và gộp/xoá bản ghi trùng trên SharePoint trước khi nhập.`,
        }));
      });
    }

    const matchedSerials = new Set<string>();
    const sourceSerials = new Set(Array.from(groups.values()).map(group => group.serialKey));
    const projectCountBySerial = new Map<string, number>();
    groups.forEach(group => projectCountBySerial.set(group.serialKey, (projectCountBySerial.get(group.serialKey) || 0) + 1));

    groups.forEach(group => {
      const issueCountBefore = issues.length;
      const sharePointItem = sharePointBySerial.get(group.serialKey);
      const expectedByField = new Map<string, string>();
      const conflictedFields = new Set<string>();
      const isSharedAcrossProjects = (projectCountBySerial.get(group.serialKey) || 0) > 1;

      AUDIT_FIELDS.forEach(field => {
        if (field.key === "VendorId" && preservedSupplierSerials.has(group.serialKey)) {
          conflictedFields.add(field.key);
          return;
        }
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
            message: deviceConflictMessage(field.label, group.serialNumber, values,
              field.excelValues(group).map((value, index) => ({ value, sourceRow: group.sourceRows[index] })), field.kind),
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
            message: missingDeviceFieldMessage(field.label, group.serialNumber, group.sourceRows),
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
        const expectedIsUnknownVendor = field.key === "VendorId" && this.isUnknownVendor(expected);
        const actualIsUnknownVendor = field.key === "VendorId" && this.isUnknownVendor(actual);
        if (expectedIsUnknownVendor && actual && !actualIsUnknownVendor) return;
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
            message: `Serial ${group.serialNumber}, SharePoint ID ${sharePointItem.id}: ${field.label} đang trống. Giá trị trong Excel: “${formatImportValue(expected, field.kind)}”. Ô trống sẽ được bổ sung khi nhập thành công.`,
          }));
        } else if (actualIsUnknownVendor && !expectedIsUnknownVendor) {
          issues.push(this.issue({
            code: "SHAREPOINT_MISSING_VALUE",
            serialNumber: group.serialNumber,
            sharePointId: sharePointItem.id,
            sourceRows: group.sourceRows,
            field: field.key,
            fieldLabel: field.label,
            excelValue: expected,
            sharePointValue: actual,
            suggestedValue: expected,
            message: `Serial ${group.serialNumber}, SharePoint ID ${sharePointItem.id}: Nhà cung cấp đang là UNKNOWN. Khi nhập thành công, hệ thống sẽ thay bằng “${formatImportValue(expected)}” từ Excel.`,
          }));
        } else if (this.shouldReportValueMismatch(field.key, isSharedAcrossProjects)
          && this.normalize(actual, field.kind) !== this.normalize(expected, field.kind)) {
          const overwritesFromExcel = field.key === "SupportStartAt" || field.key === "SupportEndAt";
          issues.push(this.issue({
            code: overwritesFromExcel ? "SHAREPOINT_VALUE_OVERWRITE" : "VALUE_MISMATCH",
            serialNumber: group.serialNumber,
            sharePointId: sharePointItem.id,
            sourceRows: group.sourceRows,
            field: field.key,
            fieldLabel: field.label,
            excelValue: expected,
            sharePointValue: actual,
            suggestedValue: expected,
            message: `Serial ${group.serialNumber}, SharePoint ID ${sharePointItem.id}: ${field.label} khác dữ liệu. SharePoint: “${formatImportValue(actual, field.kind)}”; Excel: “${formatImportValue(expected, field.kind)}” (${formatSourceRows(group.sourceRows)}). Khi nhập, ${overwritesFromExcel ? "cập nhật SharePoint theo Excel" : "giữ giá trị SharePoint"}.`,
          }));
        }
      });

      if (issues.length === issueCountBefore) matchedSerials.add(group.serialKey);
    });

    const auditProjectsByCode = new Map(projects.map(project => [this.normalizeText(project.projectCode), project]));
    const auditPosByCode = new Map(pos.map(po => [`${po.projectId}|${this.normalizeText(po.poCode)}`, po]));
    const periodIdentity = (projectId: number | undefined, deviceId: number | undefined, poId: number | undefined, start: string, end: string): string =>
      poId ? `${projectId}|${deviceId}|po:${poId}` : `${projectId}|${deviceId}|legacy:${this.normalize(start, "date")}|${this.normalize(end, "date")}`;
    const auditPeriodsByKey = new Map(assignments.filter(a => a.isActive).map(a =>
      [periodIdentity(a.projectId, a.deviceId, a.projectPoId, a.supportStartAt || "", a.supportEndAt || ""), a]));
    sourcePreparation.records.forEach(record => {
      if (!record.serialNumber.trim()) return;
      const device = sharePointBySerial.get(this.normalizeText(record.serialNumber));
      const project = auditProjectsByCode.get(this.normalizeText(record.projectCode));
      const po = auditPosByCode.get(`${project?.id}|${this.normalizeText(record.po)}`);
      const period = record.po.trim() && !po ? undefined
        : auditPeriodsByKey.get(periodIdentity(project?.id, device?.id, po?.id, record.startDateSup, record.endDateSup));
      const dateFields = [
        { key: "SupportStartAt", label: "Ngày bắt đầu hỗ trợ", value: record.startDateSup, previous: period?.supportStartAt },
        { key: "SupportEndAt", label: "Ngày kết thúc hỗ trợ", value: record.endDateSup, previous: period?.supportEndAt },
      ];
      dateFields.forEach(field => {
        if (!field.value || this.normalize(field.value, "date") === this.normalize(field.previous || "", "date")) return;
        issues.push(this.issue({ code: "SHAREPOINT_VALUE_OVERWRITE", serialNumber: record.serialNumber,
          sharePointId: period?.id, sourceRows: [record.sourceRow || 0], field: field.key, fieldLabel: field.label,
          excelValue: field.value, sharePointValue: field.previous || "", suggestedValue: field.value,
          message: record.po.trim() ? `PO ${record.po}: lưu ngày hỗ trợ trên liên kết PO–thiết bị theo Excel.` : "Thêm khoảng hỗ trợ lịch sử không có PO; giữ nguyên các khoảng đã có." }));
      });
    });

    devices.forEach(item => {
      const serialKey = this.normalizeText(item.serialNumber);
      if (!serialKey || sourceSerials.has(serialKey)) return;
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

    const issueKey = (issue: IProjectDeviceAuditIssue): string =>
      this.normalizeText(issue.serialNumber) || (issue.sharePointId ? `sp:${issue.sharePointId}` : `row:${issue.sourceRows.join("-")}`);
    const affectedKeys = new Set(issues.map(issueKey));

    // SHAREPOINT_DEVICE_MISSING and SHAREPOINT_ONLY aren't data problems — they're expected on every
    // first-time import (new devices) and every partial file (devices this run doesn't mention).
    // Counting them as "sai lệch" alongside real conflicts trains users to ignore the warning banner.
    const attentionIssues = issues.filter(issue => issue.code !== "SHAREPOINT_DEVICE_MISSING"
      && issue.code !== "SHAREPOINT_ONLY" && issue.code !== "EXCEL_MISSING_SERIAL"
      && issue.code !== "SHAREPOINT_VALUE_OVERWRITE");
    const attentionKeys = new Set(attentionIssues.map(issueKey));
    const newDeviceCount = new Set(issues.filter(issue => issue.code === "SHAREPOINT_DEVICE_MISSING").map(issueKey)).size;
    const sharePointOnlyDeviceCount = issues.filter(issue => issue.code === "SHAREPOINT_ONLY").length;

    const sharePointSerials = new Set(devices.map(item => this.normalizeText(item.serialNumber)).filter(Boolean));
    const existingSourceRowCount = sourcePreparation.records
      .filter(record => sharePointSerials.has(this.normalizeText(record.serialNumber))).length;

    return {
      devices,
      excelRowCount: sourcePreparation.records.length,
      excelSerialCount: sourceSerials.size,
      sharePointDeviceCount: devices.length,
      existingSourceRowCount,
      matchedDeviceCount: matchedSerials.size,
      affectedDeviceCount: affectedKeys.size,
      newDeviceCount,
      sharePointOnlyDeviceCount,
      attentionDeviceCount: attentionKeys.size,
      attentionIssueCount: attentionIssues.length,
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
      // A project-wide conflict can span thousands of rows; a raw join risks exceeding Excel's per-cell character limit.
      issue.code === "PROJECT_FIELD_CONFLICT" ? formatSourceRows(issue.sourceRows) : issue.sourceRows.join("; "),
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
          message: `Excel, ${formatSourceRows([sourceRow])}, dự án ${record.projectCode || "Trống"}: chưa có số serial thiết bị. Vui lòng bổ sung số serial để đối soát.`,
        }));
        return;
      }
      const sourceKey = `${this.normalizeText(record.projectCode)}\u0000${serialKey}`;
      const current = groups.get(sourceKey) || { sourceKey, serialKey, serialNumber, records: [], sourceRows: [] };
      current.records.push(record);
      current.sourceRows.push(sourceRow);
      groups.set(sourceKey, current);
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
    if (kind === "date") return normalizeProjectSharePointDate(trimmed);
    return this.normalizeText(trimmed);
  }

  private normalizeText(value: string): string {
    return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  }

  private shouldReportValueMismatch(field: string, isSharedAcrossProjects: boolean): boolean {
    if (field === "DeviceName" || field === "PartNumber") return false;
    return !isSharedAcrossProjects || (field !== "SupportStartAt" && field !== "SupportEndAt");
  }

  private isUnknownVendor(value: string): boolean {
    return this.normalizeText(value) === this.normalizeText(PROJECT_IMPORT_UNKNOWN_VENDOR_CODE);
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
