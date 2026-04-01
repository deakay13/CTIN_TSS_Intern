export interface IAPCProject {
  id: number;
  projectId: string;
  projectName: string;
  investor: string;
  bu: string;
  amEmail?: string;
  amName?: string;
  sccCode?: string;
  description?: string;
  created?: string;
}

export interface IAPCProjectCode {
  id: number;
  projectId: string;
  status: string;
  code?: string;
  created?: string;
  modified?: string;
}
