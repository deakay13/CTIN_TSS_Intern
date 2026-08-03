import { EffectiveDataScopeExpression, PermissionGrantSource } from './DataScope';
import { PrincipalType } from './Principal';

export type PermissionPreviewDecision = 'granted' | 'denied' | 'indeterminate';

export interface IPermissionPreviewPrincipal {
  type: PrincipalType;
  key: string;
  displayName: string;
  status: 'active' | 'inactive';
}

export interface IPermissionPreviewUser {
  id: string;
  email: string;
  displayName: string;
  status: 'active' | 'inactive';
}

export type IPermissionPreviewSource = PermissionGrantSource;

export interface IEffectivePermissionEvaluation {
  decision: PermissionPreviewDecision;
  effectiveScope: EffectiveDataScopeExpression;
  sources: IPermissionPreviewSource[];
  issues: EffectiveDataScopeExpression['issues'];
}

export interface IPermissionPreviewRow extends IEffectivePermissionEvaluation {
  actionCode: string;
}

export interface IPermissionPreviewResult {
  targetUser: IPermissionPreviewUser;
  principals: IPermissionPreviewPrincipal[];
  rows: IPermissionPreviewRow[];
  coverageWarnings: string[];
}

export interface ITssUserDirectoryProvider {
  findByUpn(upn: string): Promise<IPermissionPreviewUser | null>;
}

export interface ISupportTeamMembershipProvider {
  getActiveTeamsForUser(user: IPermissionPreviewUser): Promise<IPermissionPreviewPrincipal[]>;
}

export interface IM365GroupMembershipResult {
  status: 'available' | 'unavailable';
  reason?: 'tenant-permission-not-configured';
  groupIds: string[];
}

export interface IM365GroupMembershipProvider {
  getGroupsForUser(user: IPermissionPreviewUser): Promise<IM365GroupMembershipResult>;
}

export interface IPermissionPreviewEntityProvider {
  entityType: string;
}
