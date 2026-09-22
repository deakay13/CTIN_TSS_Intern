import type { IProjectPoGroupIssue, IProjectPoImportGroup } from "../models/IProjectPoImport";
import type { IParsedProjectRecord } from "./ProjectDataParser";
import { normalizeProjectSharePointDate } from "./ProjectSharePointDate";

const normalizeKey = (value: string): string => String(value || "").trim().toLocaleLowerCase();

export function projectPoKey(projectId: number, poCode: string): string {
  return `${projectId}|${normalizeKey(poCode)}`;
}

export function projectPoDeviceKey(projectPoId: number, deviceId: number): string {
  return `${projectPoId}|${deviceId}`;
}

export function groupProjectPoRows(records: readonly IParsedProjectRecord[]): IProjectPoImportGroup[] {
  const groups = new Map<string, IProjectPoImportGroup>();
  records.forEach(record => {
    const poCode = String(record.po || "").trim();
    if (!poCode) return;
    const projectCode = String(record.projectCode || "").trim();
    const key = `${normalizeKey(projectCode)}|${normalizeKey(poCode)}`;
    const current = groups.get(key) || {
      projectCode,
      poCode,
      serviceStartDate: record.startDate,
      serviceEndDate: record.endDate,
      sourceRows: [],
      records: [],
    };
    current.sourceRows.push(record.sourceRow || 0);
    current.records.push(record);
    groups.set(key, current);
  });
  return Array.from(groups.values());
}

export function validateProjectPoGroup(group: IProjectPoImportGroup): IProjectPoGroupIssue[] {
  const datePairs = new Set(group.records.map(record =>
    `${normalizeProjectSharePointDate(record.startDate)}|${normalizeProjectSharePointDate(record.endDate)}`,
  ));
  if (datePairs.size <= 1) return [];
  const sourceRows = Array.from(new Set(group.sourceRows)).sort((left, right) => left - right);
  return [{
    code: "ProjectPoDateConflict",
    projectCode: group.projectCode,
    poCode: group.poCode,
    sourceRows,
    message: `Dự án ${group.projectCode}, PO ${group.poCode} có ngày bắt đầu hoặc ngày kết thúc không thống nhất tại các dòng ${sourceRows.join(", ")}.`,
  }];
}
