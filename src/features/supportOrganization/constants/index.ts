export const TEAM_MEMBER_ROLES = {
  PRIMARY_LEADER: 'PrimaryLeader',
  MEMBER: 'Member',
  BACKUP: 'Backup',
} as const;

export type TeamMemberRole = typeof TEAM_MEMBER_ROLES[keyof typeof TEAM_MEMBER_ROLES];

export const TEAM_REGIONS = {
  NORTH: 'North',
  CENTRAL: 'Central',
  SOUTH: 'South',
  ALL: 'All',
} as const;

export type TeamRegion = typeof TEAM_REGIONS[keyof typeof TEAM_REGIONS];

export const TSS_ROLES = {
  SYSTEM_ADMIN: 'SystemAdmin',
  COORDINATOR: 'Coordinator',
  SUPPORT_AGENT: 'SupportAgent',
  MANAGER: 'Manager',
  EMPLOYEE: 'Employee',
} as const;

export type TssRole = typeof TSS_ROLES[keyof typeof TSS_ROLES];
