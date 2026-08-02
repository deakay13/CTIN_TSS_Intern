export const SYSTEM_ADMIN_SET_CODE = 'ADM_SYS_ADMIN';

export const PERMISSION_ACTION_CODES = {
  TICKET_READ: 'ticket.read',
  TICKET_CREATE: 'ticket.create',
  TICKET_ASSIGN: 'ticket.assign',
  ADM_MANAGE_ROLES: 'adm.manage_roles',
  ADM_PERMISSION_VIEW: 'adm.permission.view',
} as const;

export const DATA_SCOPE_TYPES = {
  ALL: 'All',
  REGION: 'Region',
  TEAM: 'Team',
  PROJECT: 'Project',
  CUSTOMER: 'Customer',
  OWN: 'Own',
  ASSIGNED: 'Assigned',
  PARTICIPATING: 'Participating',
} as const;

export type DataScopeType = typeof DATA_SCOPE_TYPES[keyof typeof DATA_SCOPE_TYPES];

export const KEYED_DATA_SCOPE_TYPES = [
  DATA_SCOPE_TYPES.REGION,
  DATA_SCOPE_TYPES.TEAM,
  DATA_SCOPE_TYPES.PROJECT,
  DATA_SCOPE_TYPES.CUSTOMER,
] as const;

export const DYNAMIC_DATA_SCOPE_TYPES = [
  DATA_SCOPE_TYPES.OWN,
  DATA_SCOPE_TYPES.ASSIGNED,
  DATA_SCOPE_TYPES.PARTICIPATING,
] as const;
