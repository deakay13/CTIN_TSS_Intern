import type { ScopeType } from '../domain/models/TeamScope';

export const ROUTING_PRIORITY_MIN = 1;
export const ROUTING_PRIORITY_MAX = 999;

export const ROUTING_PRIORITY_SUGGESTIONS: Readonly<Record<ScopeType, number>> = {
  Project: 10,
  Customer: 20,
  Technology: 30,
  Region: 40,
  SLA: 50,
  Severity: 50,
  Default: 999,
};

export const ROUTING_SCOPE_WEIGHTS: Readonly<
  Record<Exclude<ScopeType, 'Default'>, number>
> = {
  Project: 100,
  Customer: 90,
  Technology: 70,
  Region: 50,
  SLA: 40,
  Severity: 40,
};

export const TEAM_MEMBER_ROLES = {
  PRIMARY_LEADER: 'PrimaryLeader',
  MEMBER: 'Member',
  BACKUP: 'Backup',
} as const;

export type TeamMemberRole = typeof TEAM_MEMBER_ROLES[keyof typeof TEAM_MEMBER_ROLES];

export const TEAM_REGIONS = {
  NORTH: 'Miền Bắc',
  CENTRAL: 'Miền Trung',
  SOUTH: 'Miền Nam',
  ALL: 'Toàn quốc',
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

export const formatTeamRegionText = (region?: string): string => {
  if (!region) return 'Chưa xác định';
  switch (region.trim()) {
    case TEAM_REGIONS.NORTH:
    case 'North':
    case 'Bắc':
      return 'Miền Bắc';
    case TEAM_REGIONS.CENTRAL:
    case 'Central':
    case 'Trung':
      return 'Miền Trung';
    case TEAM_REGIONS.SOUTH:
    case 'South':
    case 'Nam':
      return 'Miền Nam';
    case TEAM_REGIONS.ALL:
    case 'All':
      return 'Toàn quốc';
    default:
      return region;
  }
};
