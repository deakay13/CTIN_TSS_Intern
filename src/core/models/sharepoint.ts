/**
 * SharePoint DTO Models for CTIN-SRM
 * Represents the raw shapes of items returned from SharePoint REST APIs.
 */

export interface ISPListItem {
  Id: number;
  Title?: string | null;
  Created?: string;
  Modified?: string;
  AuthorId?: number;
  EditorId?: number;
  Author?: { Id: number; Title?: string; EMail?: string } | null;
}

export interface ISPCategoryItem extends ISPListItem {
  Description?: string | null;
  Group?: string | null;
  IsStart?: boolean | null;
  IsFinish?: boolean | null;
}

export interface ISPProjectItem extends ISPListItem {
  ProjectName?: string | null;
  ProjectInternalCode?: string | null;
  ProjectCode?: string | null;
  Description?: string | null;
  StartDate?: string | null;
  MilestoneId?: number | null;
  Milestone?: { Id: number; Title?: string } | null;
  ProgressId?: number | null;
  Progress?: { Id: number; Title?: string } | null;
  StatusId?: number | null;
  Status?: { Id: number; Title?: string } | null;
  CurrentProgress?: string | null;
  Budget?: number | null;
  Customer?: string | null;
  BusinessUnit?: string | null;
  AM?: string | null;
  TechnologiesId?: { results: number[] } | number[] | null;
  Technologies?: { Id: number; Title?: string }[] | { results: { Id: number; Title?: string }[] } | null;
  LeaderId?: number | { Id: number } | null;
  Leader?: { Id: number; Title?: string; EMail?: string } | null;
  MembersId?: { results: number[] } | number[] | null;
  Members?: { Id: number; Title?: string; EMail?: string }[] | { results: { Id: number; Title?: string; EMail?: string }[] } | null;
  IsDeleted?: boolean | null;
  Histories?: string | null;
}

export interface ISPPlanItem extends ISPListItem {
  Content?: string | null;
  ActivityType?: string | null;
  CategoryId?: number | null;
  ProgressId?: number | null;
  StatusId?: number | null;
  EndDate?: string | null;
  Histories?: string | null;
}

export interface ISPWorklogItem extends ISPListItem {
  EmployeeId?: number | { Id: number } | null;
  Employee?: { Id: number; Title: string; EMail: string } | null;
  Week?: number | null;
  Year?: number | null;
  ActivityType?: string | null;
  ProjectId?: number | null;
  PlanId?: number | null;
  CategoryId?: { results: number[] } | number[] | null;
  ProgressId?: number | null;
  CurrentProgress?: string | null;
  StatusId?: number | null;
  WorklogScopeId?: { results: number[] } | number[] | null;
  Effort?: number | null;
  Description?: string | null;
  NextPlan?: string | null;
  Risk?: string | null;
  Recommendation?: string | null;
}

export interface ISPReportItem extends ISPListItem {
  EmployeeId?: number | { Id: number } | null;
  Employee?: { Id: number; Title: string; EMail: string } | null;
  Week?: number | null;
  Year?: number | null;
  Department?: string | null;
  ProjectCount?: number | null;
  LearnigCount?: number | null;
  SeminarCount?: number | null;
  OtherCount?: number | null;
  TotalWorklog?: number | null;
  TotalEffort?: number | null;
}

export interface ISPPinnedItem extends ISPListItem {
  PinnedProjectIds?: string | null;
  PinnedPlanIds?: string | null;
}

export interface ISPEmployeeItem extends ISPListItem {
  EMail?: string | null;
  Department?: string | null;
}

export interface ISPDepartmentItem extends ISPListItem {
  Code?: string | null;
  ManagerId?: number | { Id: number } | null;
  DeputyManagerId?: { results: number[] } | number[] | null;
  MembersId?: { results: number[] } | number[] | null;
}
