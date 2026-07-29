export type PrincipalType = 'User' | 'M365Group' | 'SupportTeam';

export interface Principal {
  type: PrincipalType;
  key: string;
  displayName?: string;
}
