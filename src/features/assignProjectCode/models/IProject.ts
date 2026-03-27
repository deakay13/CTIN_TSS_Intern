import type { IUserInfo } from "@core/models";

export interface IProject {
  id: number;
  title: string;
  projectName: string;
  investor: string;
  otherCustomer?: string;
  typeOfBusiness: string;
  description: string;
  budget: number;
  procurementMethod: string;
  projectYear: number;
  isDeleted: boolean;
  am?: IUserInfo;
  projectId: string;
  sccCode?: string;
  bu?: string;
  created?: string;
  modified?: string;
}
