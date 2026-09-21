import type { IParsedProjectRecord } from "../services/ProjectDataParser";

export interface IProjectPoImportGroup {
  projectCode: string;
  poCode: string;
  serviceStartDate: string;
  serviceEndDate: string;
  sourceRows: number[];
  records: IParsedProjectRecord[];
}

export type ProjectPoGroupIssueCode = "ProjectPoDateConflict" | "DeviceAssignedToAnotherPo";

export interface IProjectPoGroupIssue {
  code: ProjectPoGroupIssueCode;
  projectCode: string;
  poCode: string;
  sourceRows: number[];
  message: string;
}

export interface IProjectPoResolution {
  id: number;
  created: boolean;
  updated: boolean;
  conflicts: Array<{ field: string; existingValue: string; importValue: string }>;
}

export interface IProjectPoDeviceAssignment {
  id: number;
  projectId: number;
  projectPoId?: number;
  supportStartAt?: string;
  supportEndAt?: string;
  key?: string;
  poCode: string;
  deviceId: number;
  isActive: boolean;
}
