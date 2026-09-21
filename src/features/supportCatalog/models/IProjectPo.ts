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
  source?: "relation" | "legacy-device";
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
