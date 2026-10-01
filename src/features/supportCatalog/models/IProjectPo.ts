export type ProjectPoStatus = "Active" | "Inactive";

export interface IProjectDeviceSupportPeriod {
  id: number;
  projectId: number;
  projectPoId?: number;
  poCode: string;
  deviceId: number;
  serialNumber: string;
  supportStartAt?: string;
  supportEndAt?: string;
  source?: "relation";
  projectCode?: string;
  projectName?: string;
  etag?: string;
}

export interface IDeviceSupportPeriodDraft {
  projectId: number;
  projectPoId?: number;
  supportStartAt?: string;
  supportEndAt?: string;
  etag?: string;
}

export interface IProjectPo {
  id: number;
  projectId: number;
  poCode: string;
  serviceStartAt: string;
  serviceEndAt: string;
  status: ProjectPoStatus;
  deviceCount: number;
}

export interface IProjectPoDraft {
  poCode: string;
  serviceStartAt: string;
  serviceEndAt: string;
  status: ProjectPoStatus;
}
