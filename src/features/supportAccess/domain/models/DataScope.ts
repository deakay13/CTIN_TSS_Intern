import { PrincipalType } from './Principal';

export type ScopeType = 'All' | 'Region' | 'Team' | 'Project' | 'Customer' | 'Technology' | 'SLA' | 'Severity' | 'Own' | 'Assigned' | 'Participating' | 'Default';

export interface RawDataScopeConfig {
  scopeType: ScopeType;
  keys?: string[];
}

export interface PermissionGrantSource {
  assignmentId: number | string;
  principalType: PrincipalType;
  principalKey: string;
  permissionSetCode: string;
  grantedScopeType: string;
  grantedKeys?: string[];
}

export interface EffectiveDataScopeExpression {
  isSystemAdmin: boolean;
  all: boolean;
  keyedScopes: {
    Region?: string[];
    Team?: string[];
    Project?: string[];
    Customer?: string[];
    Technology?: string[];
    SLA?: string[];
    Severity?: string[];
  };
  dynamicScopes: Array<'Own' | 'Assigned' | 'Participating'>;
  sources: PermissionGrantSource[];
}
