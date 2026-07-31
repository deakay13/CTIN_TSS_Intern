export type ScopeType = 'Project' | 'Customer' | 'Technology' | 'Region' | 'SLA' | 'Severity' | 'Default';

export interface ITeamScope {
  id: string;
  teamId: string;
  teamCode: string;
  scopeType: ScopeType;
  scopeValueKey?: string;
  priority: number;
  isActive: boolean;
  modifiedDate?: string;
}
