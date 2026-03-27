import type { IUserInfo } from "@core/models";

export type ProjectCodeStatus =
  | "Draft"
  | "Submitted"
  | "PendingBUApproval"
  | "PendingBODApproval"
  | "Approved"
  | "Rejected";

export interface IProjectCode {
  id: number;
  title: string;
  code: string;
  status: ProjectCodeStatus;
  bu: string;
  projectId: string;
  approvedByBU?: IUserInfo;
  approvedByBUDate?: string;
  approvedByBOD?: IUserInfo;
  approvedByBODDate?: string;
  rejectedBy?: IUserInfo;
  rejectionReason?: string;
  authorEmail?: string;
  authorName?: string;
  changeLog?: string;
  created?: string;
  modified?: string;
}
