// ── Interfaces ────────────────────────────────────────────────────────────────

export type SyncCodeStatus =
  | "approved"
  | "pendingBUApproval"
  | "pendingBODApproval"
  | "notFound"
  | "error"
  | "none";

export interface IProjectHistoryEvent {
  action: string;
  timestamp: string;
  actorName: string;
  actorEmail: string;
  details?: string;
}

export interface IProject {
  id: number;
  projectCode?: string;       // Mã DA chính thức
  internalCode: string;       // Mã nội bộ, unique, auto-gen (PRJ-xxx)
  title: string;              // Tên dự án
  description: string;        // Mô tả
  startDate?: string;         // ISO date string
  milestoneId?: number;       // Lookup → LST_CategoryProject (Giai đoạn)
  milestoneTitle?: string;
  progressId?: number;        // Lookup → LST_CategoryProject (Tiến độ)
  progressTitle?: string;
  statusId?: number;          // Lookup → LST_CategoryProject (Kết quả)
  statusTitle?: string;
  customer: string;           // Tên khách hàng / chủ đầu tư
  businessUnitCode: string;   // BU code từ LST_Departments
  businessUnitName?: string;
  am: string;                 // Email AM phụ trách
  technologyIds: number[];    // Multi-lookup → LST_CategoryProject (Công nghệ)
  technologyTitles?: string[];
  leaderId?: number;          // Person ID
  leaderName?: string;
  leaderEmail?: string;
  memberIds: number[];        // Person IDs
  memberNames?: string[];
  memberEmails: string[];
  isDeleted: boolean;
  histories: IProjectHistoryEvent[];
  createdAt: string;
  modifiedAt: string;

  // ── Runtime sync fields (computed by enrichProjects, not stored in SP directly) ──
  syncReference?: string;       // Token đang theo dõi
  syncCodeStatus?: SyncCodeStatus;
  isSyncedFromPMS?: boolean;    // true khi APC đã Approved + có code
  lastSyncAt?: string;          // ISO timestamp lần enrich gần nhất
}

// SP raw item type
export interface IProjectSPItem {
  Id: number;
  ProjectCode?: string;
  ProjectInternalCode: string;
  Title: string;
  ProjectDescription?: string;
  StartDate?: string;
  Milestone?: { Id: number; Title?: string };
  Progress?: { Id: number; Title?: string };
  ProjectStatus?: { Id: number; Title?: string };
  Customer: string;
  BusinessUnit?: string;
  AM?: string;
  Technologies?: { results?: { Id: number; Title?: string }[] } | { Id: number; Title?: string };
  Leader?: { Id: number; Title?: string; EMail?: string };
  Members?: { results?: { Id: number; Title?: string; EMail?: string }[] } | { Id: number; Title?: string; EMail?: string };
  IsDeleted?: boolean;
  Histories?: string;
  Created: string;
  Modified: string;
}

export interface IProjectInput {
  projectCode?: string;
  title: string;
  description: string;
  startDate?: string;
  milestoneId?: number;
  progressId?: number;
  statusId?: number;
  customer: string;
  businessUnitCode: string;
  am: string;
  technologyIds: number[];
  leaderEmail?: string;
  memberEmails: string[];
}
