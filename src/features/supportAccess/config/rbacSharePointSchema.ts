export const PERMISSION_ACTION_FIELDS = {
  id: "Id",
  actionCode: "ActionCode",
  title: "Title",
} as const;

export const PERMISSION_ACTION_SELECT_FIELDS = [
  PERMISSION_ACTION_FIELDS.id,
  PERMISSION_ACTION_FIELDS.actionCode,
  PERMISSION_ACTION_FIELDS.title,
] as const;

export const PERMISSION_SET_FIELDS = {
  id: "Id",
  permissionSetCode: "PermissionSetCode",
  title: "Title",
  description: "Description",
} as const;

export const PERMISSION_SET_SELECT_FIELDS = [
  PERMISSION_SET_FIELDS.id,
  PERMISSION_SET_FIELDS.permissionSetCode,
  PERMISSION_SET_FIELDS.title,
  PERMISSION_SET_FIELDS.description,
] as const;

export const PERMISSION_ASSIGNMENT_FIELDS = {
  id: "Id",
  principalKey: "PrincipalKey",
  principalType: "PrincipalType",
  permissionSetId: "PermissionSetId",
  dataScopeJson: "DataScopeJson",
  isActive: "IsActive",
} as const;

export const PERMISSION_ASSIGNMENT_SELECT_FIELDS = [
  PERMISSION_ASSIGNMENT_FIELDS.id,
  PERMISSION_ASSIGNMENT_FIELDS.principalKey,
  PERMISSION_ASSIGNMENT_FIELDS.principalType,
  "PermissionSetId/Id",
  "PermissionSetId/Title",
  "PermissionSetId/PermissionSetCode",
  PERMISSION_ASSIGNMENT_FIELDS.dataScopeJson,
  PERMISSION_ASSIGNMENT_FIELDS.isActive,
] as const;

export const PERMISSION_ASSIGNMENT_EXPAND_FIELDS = [
  "PermissionSetId",
] as const;

