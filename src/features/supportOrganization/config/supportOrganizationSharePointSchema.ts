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

export const HRM_DIRECTORY_SELECT_FIELDS = Object.values(HRM_DIRECTORY_FIELDS);
export const SUPPORT_STAFF_SELECT_FIELDS = Object.values(SUPPORT_STAFF_FIELDS);
