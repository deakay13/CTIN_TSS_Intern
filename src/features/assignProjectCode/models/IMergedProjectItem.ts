import type { IUserInfo } from "@core/models";
import type { IProjectCode } from "./IProjectCode";

export interface IMergedProjectItem extends IProjectCode {
  projectDetailId?: number;
  projectName?: string;
  investor?: string;
  otherCustomer?: string;
  typeOfBusiness?: string;
  description?: string;
  budget?: number;
  procurementMethod?: string;
  am?: IUserInfo;
}
