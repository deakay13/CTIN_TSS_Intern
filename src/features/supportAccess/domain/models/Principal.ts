export type PrincipalType = 'User' | 'M365Group' | 'SupportTeam';

export interface Principal {
  type: PrincipalType;
  key: string;
  displayName?: string;
}

export interface IAuthorizationPrincipalContext {
  userEmail: string;
  m365GroupIds: string[];
  supportTeamKeys: string[];
  isSiteAdminFallback?: boolean;
}
