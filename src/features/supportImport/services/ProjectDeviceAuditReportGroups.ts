import type { IParsedProjectRecord } from "./ProjectDataParser";
import type { IProjectDeviceAuditIssue } from "./ProjectDeviceAuditService";
import { formatImportValue } from "./ProjectImportMessages";

export interface IProjectDeviceAuditReportGroup {
  projectCode: string;
  serialNumber: string;
  sourceRows: number[];
  issues: Map<IProjectDeviceAuditIssue, number[]>;
}

const SOURCE_FIELDS: Record<string, keyof IParsedProjectRecord> = {
  DeviceCode: "serialNumber", SerialNumber: "serialNumber", SerialNumberNormalized: "serialNumber",
  DeviceName: "deviceName", PartNumber: "partNumber", VendorId: "supplier",
  SupportStartAt: "startDateSup", SupportEndAt: "endDateSup",
};
const normalize = (value: string): string => value.trim().replace(/\s+/g, " ").toUpperCase();

export function groupProjectDeviceAuditIssues(
  issues: readonly IProjectDeviceAuditIssue[], sources: ReadonlyMap<number, IParsedProjectRecord>,
): IProjectDeviceAuditReportGroup[] {
  const groups = new Map<string, IProjectDeviceAuditReportGroup>();
  issues.forEach((issue, issueIndex) => {
    const rows = Array.from(new Set(issue.sourceRows.filter(row => row > 0)));
    (rows.length ? rows : [0]).forEach(sourceRow => {
      const source = sources.get(sourceRow);
      const projectCode = source?.projectCode.trim() || "";
      const serialNumber = (source?.serialNumber || issue.serialNumber).trim();
      const key = JSON.stringify([normalize(projectCode), normalize(serialNumber),
        normalize(source?.po || ""), source?.startDateSup || "", source?.endDateSup || "",
        projectCode && serialNumber ? "" : `${issue.sharePointId ?? issueIndex}:${sourceRow}`]);
      const group = groups.get(key) || { projectCode: projectCode || "Chưa xác định", serialNumber: serialNumber || "Trống",
        sourceRows: [], issues: new Map<IProjectDeviceAuditIssue, number[]>() };
      if (sourceRow && !group.sourceRows.includes(sourceRow)) group.sourceRows.push(sourceRow);
      const scopedRows = group.issues.get(issue) || [];
      if (sourceRow && !scopedRows.includes(sourceRow)) scopedRows.push(sourceRow);
      group.issues.set(issue, scopedRows);
      groups.set(key, group);
    });
  });
  return Array.from(groups.values()).map(group => {
    group.sourceRows.sort((a, b) => a - b);
    return group;
  }).sort((a, b) => Number(a.projectCode === "Chưa xác định") - Number(b.projectCode === "Chưa xác định")
    || a.projectCode.localeCompare(b.projectCode) || a.serialNumber.localeCompare(b.serialNumber)
    || (a.sourceRows[0] || 0) - (b.sourceRows[0] || 0));
}

export function projectDeviceAuditGroupDetails(
  group: IProjectDeviceAuditReportGroup, sources: ReadonlyMap<number, IParsedProjectRecord>,
): string {
  const sections: string[] = [];
  const source = sources.get(group.sourceRows[0]);
  if (source) sections.push(`PO: ${source.po || "Không có PO — dữ liệu lịch sử"}\nKhoảng hỗ trợ: ${formatImportValue(source.startDateSup, "date")} – ${formatImportValue(source.endDateSup, "date")}`);
  group.issues.forEach((rows, issue) => {
    if (issue.field === "ProjectSerial") return;
    const field = SOURCE_FIELDS[issue.field];
    const isDate = issue.field === "SupportStartAt" || issue.field === "SupportEndAt";
    const format = (value: string): string => formatImportValue(value, isDate ? "date" : undefined);
    const values = new Map<string, number[]>();
    rows.slice().sort((a, b) => a - b).forEach(row => {
      const source = sources.get(row);
      const value = format(source && field ? String(source[field] || "") : issue.excelValue);
      values.set(value, [...(values.get(value) || []), row]);
    });
    const lines = [issue.fieldLabel + ":"];
    values.forEach((sourceRows, value) => lines.push(`Dòng ${sourceRows.join(", ")}: ${value}`));
    if (!rows.length) lines.push(`File gốc: ${format(issue.excelValue)}`);
    if (issue.sharePointValue) lines.push(`Hệ thống: ${format(issue.sharePointValue)}`);
    if ((!field || !rows.length) && issue.message) lines.push(issue.message);
    sections.push(lines.join("\n"));
  });
  return Array.from(new Set(sections)).join("\n\n")
    || "Kiểm tra các dòng gốc đang lặp lại cùng SN trong dự án này.";
}
