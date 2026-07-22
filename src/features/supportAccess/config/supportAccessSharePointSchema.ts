export const SUPPORT_ACCESS_FIELDS = {
  id: "Id",
  employee: "Employee",
  employeeEmail: "Employee/EMail",
  employeeName: "Employee/Title",
  isActive: "IsActive",
  roles: "Roles",
  homeRegion: "HomeRegion",
  permittedRegions: "PermittedRegions",
  permittedSupportProjects: "PermittedSupportProjectsId",
} as const;

export const SUPPORT_ACCESS_EXPAND_FIELDS = [SUPPORT_ACCESS_FIELDS.employee] as const;

export const SUPPORT_ACCESS_SELECT_FIELDS = [
  SUPPORT_ACCESS_FIELDS.id,
  SUPPORT_ACCESS_FIELDS.employeeEmail,
  SUPPORT_ACCESS_FIELDS.employeeName,
  SUPPORT_ACCESS_FIELDS.isActive,
  SUPPORT_ACCESS_FIELDS.roles,
  SUPPORT_ACCESS_FIELDS.homeRegion,
  SUPPORT_ACCESS_FIELDS.permittedRegions,
  SUPPORT_ACCESS_FIELDS.permittedSupportProjects,
] as const;
