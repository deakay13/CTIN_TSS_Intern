export const HRM_DIRECTORY_FIELDS = {
  id: "Id",
  title: "Title",
  employeeKey: "EmployeeKey",
  email: "Email",
  displayName: "DisplayName",
  departmentsJson: "DepartmentsJson",
  membershipTypesJson: "MembershipTypesJson",
  isInTttk: "IsInTttk",
  lastSyncedAt: "LastSyncedAt",
  syncState: "SyncState",
} as const;

export const SUPPORT_STAFF_FIELDS = {
  id: "Id",
  title: "Title",
  employeeKey: "EmployeeKey",
  emailSnapshot: "EmailSnapshot",
  displayNameSnapshot: "DisplayNameSnapshot",
  organizationRole: "OrganizationRole",
  supportLevel: "SupportLevel",
  supportedRegions: "SupportedRegions",
  isActive: "IsActive",
  effectiveFrom: "EffectiveFrom",
  effectiveTo: "EffectiveTo",
  note: "Note",
  configuredByEmail: "ConfiguredByEmail",
  configuredAt: "ConfiguredAt",
} as const;

export const SUPPORT_TEAM_FIELDS = {
  id: "Id",
  title: "Title",
  teamCode: "TeamCode",
  teamName: "TeamName",
  region: "Region",
  isActive: "IsActive",
  description: "Description",
} as const;

export const TEAM_MEMBER_FIELDS = {
  id: "Id",
  title: "Title",
  teamId: "TeamId",
  memberRole: "MemberRole",
  employeeId: "EmployeeId",
} as const;

export const TEAM_SCOPE_FIELDS = {
  id: "Id",
  title: "Title",
  teamId: "TeamId",
  scopeType: "ScopeType",
  scopeValueKey: "ScopeValueKey",
  priority: "Priority",
  isActive: "IsActive",
} as const;

export const HRM_DIRECTORY_SELECT_FIELDS = Object.values(HRM_DIRECTORY_FIELDS);
export const SUPPORT_STAFF_SELECT_FIELDS = Object.values(SUPPORT_STAFF_FIELDS);
export const SUPPORT_TEAM_SELECT_FIELDS = [...Object.values(SUPPORT_TEAM_FIELDS), "Created", "Modified"];

export const TEAM_MEMBER_SELECT_FIELDS = [
  "Id",
  "Title",
  "TeamId/Id",
  "MemberRole",
  "EmployeeId/Id",
  "EmployeeId/Title",
  "EmployeeId/EMail"
];
export const TEAM_MEMBER_EXPAND_FIELDS = ["TeamId", "EmployeeId"];

export const TEAM_SCOPE_SELECT_FIELDS = [
  "Id",
  "Title",
  "TeamId/Id",
  "TeamId/Title",
  "TeamId/TeamCode",
  "TeamId/TeamName",
  "ScopeType",
  "ScopeValueKey",
  "Priority",
  "IsActive",
  "Created",
  "Modified"
];
export const TEAM_SCOPE_EXPAND_FIELDS = ["TeamId"];


