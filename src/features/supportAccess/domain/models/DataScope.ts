import { PrincipalType } from './Principal';
import type { DataScopeType } from '../../constants';

export interface RawDataScopeConfig {
  scopeType: DataScopeType;
  keys?: string[];
}

export type DataScopeIssueCode =
  | 'EMPTY_JSON'
  | 'INVALID_JSON'
  | 'INVALID_SHAPE'
  | 'UNKNOWN_SCOPE_TYPE'
  | 'INVALID_KEYS'
  | 'MISSING_KEYS'
  | 'UNEXPECTED_KEYS';

export interface DataScopeConfigIssue {
  code: DataScopeIssueCode;
  message: string;
}

export type DataScopeValidationResult =
  | { isValid: true; config: RawDataScopeConfig }
  | { isValid: false; issue: DataScopeConfigIssue };

export interface DataScopeEvaluationIssue extends DataScopeConfigIssue {
  assignmentId: number | string;
}

export interface IDataScopeResourceSnapshot {
  id: number | string;
  regionKey?: string;
  assignedTeamKey?: string;
  projectKey?: string;
  customerKey?: string;
  createdByEmail?: string;
  primaryAssigneeEmail?: string;
  participantEmails?: string[];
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
  };
  dynamicScopes: Array<'Own' | 'Assigned' | 'Participating'>;
  sources: PermissionGrantSource[];
  issues: DataScopeEvaluationIssue[];
}
