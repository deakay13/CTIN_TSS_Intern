import type { IParsedProjectRecord } from "../services/ProjectDataParser";
import type { IProjectDeviceAuditResult } from "../services/ProjectDeviceAuditService";

export type ProjectImportComparisonStatus = "new" | "link" | "unchanged" | "fill" | "conflict" | "invalid";
export interface IProjectImportFieldComparison {
  field: keyof Omit<IParsedProjectRecord, "sourceRow">;
  label: string;
  previous?: string;
  incoming?: string;
  changed: boolean;
  /** Explanation for the live SharePoint preview, derived alongside the comparison. */
  resultLabel?: string;
}
export interface IProjectImportComparisonRow {
  id: string;
  sourceRow: number;
  projectCode: string;
  poCode: string;
  serialNumber: string;
  deviceName: string;
  supplier: string;
  updatedDate: string;
  status: ProjectImportComparisonStatus;
  details: readonly IProjectImportFieldComparison[];
  messages: readonly string[];
  projectPoId?: number;
  projectPoKey?: string;
  poAssignment?: "assigned" | "unassigned" | "conflict";
  poServiceStartDate?: string;
  poServiceEndDate?: string;
}
export interface IProjectImportProject {
  id?: number;
  projectCode: string;
  projectName: string;
  customer: string;
  po: string;
  startDate: string;
  endDate: string;
  customerWarning: string;
  deviceIds: readonly number[];
}
export interface IProjectImportProjectPo {
  id: number;
  projectId: number;
  poCode: string;
  serviceStartDate: string;
  serviceEndDate: string;
  isActive: boolean;
}
export interface IProjectImportPreviewService {
  preview(records: readonly IParsedProjectRecord[], audit: IProjectDeviceAuditResult): Promise<readonly IProjectImportComparisonRow[]>;
}

export interface IProjectImportHeldRow {
  sourceRow: number;
  message: string;
}

export interface IProjectImportPlan {
  eligibleRecords: readonly IParsedProjectRecord[];
  heldRows: readonly IProjectImportHeldRow[];
  eligibleProjectCount: number;
  heldProjectCount: number;
  comparisonRows: readonly IProjectImportComparisonRow[];
}
