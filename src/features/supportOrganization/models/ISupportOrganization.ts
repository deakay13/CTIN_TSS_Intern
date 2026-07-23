import type { SupportLevel, SupportRegion } from "@features/supportCore";

export const HRM_MEMBERSHIP_TYPES = ["Manager", "DeputyManager", "Member", "Collaborator"] as const;
export type HrmMembershipType = (typeof HRM_MEMBERSHIP_TYPES)[number];

export const HRM_DIRECTORY_SYNC_STATES = ["Synced", "RemovedFromHrm", "MissingEmail", "Error"] as const;
export type HrmDirectorySyncState = (typeof HRM_DIRECTORY_SYNC_STATES)[number];

export const SUPPORT_ORGANIZATION_ROLES = [
  "CenterLeader",
  "RegionalLeader",
  "Coordinator",
  "SupportEngineer",
] as const;
export type SupportOrganizationRole = (typeof SUPPORT_ORGANIZATION_ROLES)[number];

export interface IHrmDepartmentMembership {
  id: number;
  code: string;
  name: string;
}

/** A read-only employee projection synchronized from HRM LST_Departments. */
export interface IHrmCenterEmployee {
  employeeKey: string;
  email: string;
  displayName: string;
  departments: readonly IHrmDepartmentMembership[];
  membershipTypes: readonly HrmMembershipType[];
  isInTttk: boolean;
  lastSyncedAt: Date;
  syncState: HrmDirectorySyncState;
}

/** TSS-owned decision that an HRM employee participates in technical support. */
export interface ISupportStaff {
  id: number;
  employeeKey: string;
  emailSnapshot: string;
  displayNameSnapshot: string;
  organizationRole: SupportOrganizationRole;
  supportLevel?: SupportLevel;
  supportedRegions: readonly SupportRegion[];
  isActive: boolean;
  effectiveFrom: Date;
  effectiveTo?: Date;
  note?: string;
  configuredByEmail: string;
  configuredAt: Date;
}

export type ISupportStaffDraft = Omit<ISupportStaff, "id" | "emailSnapshot" | "displayNameSnapshot" | "configuredByEmail" | "configuredAt">;
export type ISupportStaffPersistenceDraft = ISupportStaffDraft & Pick<ISupportStaff, "emailSnapshot" | "displayNameSnapshot" | "configuredByEmail" | "configuredAt">;

export interface IHrmDirectorySynchronizationResult {
  synchronizedEmployees: readonly IHrmCenterEmployee[];
  removedEmployeeKeys: readonly string[];
}

export interface ISupportOrganizationRepository {
  getDirectory(): Promise<readonly IHrmCenterEmployee[]>;
  synchronizeDirectory(): Promise<IHrmDirectorySynchronizationResult>;
  getStaff(): Promise<readonly ISupportStaff[]>;
  saveStaff(draft: ISupportStaffPersistenceDraft, id?: number): Promise<ISupportStaff>;
}
