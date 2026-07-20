export interface IProjectHistoryEvent {
  action: string;
  timestamp: string;
  actorName: string;
  actorEmail: string;
  details?: string;
}

export type ProjectSyncCodeStatus =
  | "PendingBUApproval"
  | "PendingBODApproval"
  | "Approved";

export interface IProject {
  id: number;
  projectCode?: string;
  internalCode: string;
  title: string;
  description: string;
  startDate?: string;
  milestoneId?: number;
  milestoneTitle?: string;
  progressId?: number;
  progressTitle?: string;
  currentProgress?: string;
  statusId?: number;
  statusTitle?: string;
  budget?: number;
  customer: string;
  businessUnitCode: string;
  businessUnitName?: string;
  am: string;
  technologyIds: number[];
  technologyTitles?: string[];
  leaderId?: number;
  leaderName?: string;
  leaderEmail?: string;
  memberIds: number[];
  memberNames?: string[];
  memberEmails: string[];
  isSyncedFromPMS: boolean;
  syncReference?: string;
  syncCodeStatus?: ProjectSyncCodeStatus | null;
  lastSyncAt?: string;
  isDeleted: boolean;
  histories: IProjectHistoryEvent[];
  createdAt: string;
  modifiedAt: string;
  authorEmail?: string;
}

export interface IProjectSPItem {
  Id: number;
  ProjectCode?: string;
  ProjectInternalCode: string;
  ProjectName: string;
  Description?: string;
  StartDate?: string;
  MilestoneId?: number;
  Milestone?: { Id: number; Title?: string };
  ProgressId?: number;
  Progress?: { Id: number; Title?: string };
  CurrentProgress?: string;
  StatusId?: number;
  Status?: { Id: number; Title?: string };
  Customer: string;
  BusinessUnit?: string;
  AM?: string;
  Technologies?:
    | { results?: { Id: number; Title?: string }[] }
    | { Id: number; Title?: string };
  Leader?: { Id: number; Title?: string; EMail?: string };
  Members?:
    | { results?: { Id: number; Title?: string; EMail?: string }[] }
    | { Id: number; Title?: string; EMail?: string };
  Author?: { Id: number; Title?: string; EMail?: string };
  IsDeleted?: boolean;
  Histories?: string;
  Created: string;
  Modified: string;
}

export interface IProjectInput {
  title: string;
  description: string;
  startDate?: string;
  milestoneId?: number;
  progressId?: number;
  currentProgress?: string;
  statusId?: number;
  budget?: number;
  customer: string;
  businessUnitCode: string;
  am: string;
  internalCode?: string;
  regenerateInternalCode?: boolean;
  technologyIds: number[];
  leaderEmail?: string;
  memberEmails: string[];
}
