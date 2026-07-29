export const SYSTEM_ADMIN_SET_CODE = 'ADM_SYS_ADMIN';

export const PERMISSION_ACTION_CODES = {
  TICKET_READ: 'ticket.read',
  TICKET_CREATE: 'ticket.create',
  TICKET_ASSIGN: 'ticket.assign',
  ADM_MANAGE_ROLES: 'adm.manage_roles',
} as const;

export const SCOPE_TYPES = {
  ALL: 'All',
  REGION: 'Region',
  PROJECT: 'Project',
  CUSTOMER: 'Customer',
  TECHNOLOGY: 'Technology',
  SLA: 'SLA',
  SEVERITY: 'Severity',
  OWN: 'Own',
  ASSIGNED: 'Assigned',
  PARTICIPATING: 'Participating',
  DEFAULT: 'Default',
} as const;
