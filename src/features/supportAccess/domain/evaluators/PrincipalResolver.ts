import { IAuthorizationPrincipalContext, Principal } from '../models';

export class PrincipalResolver {
  public resolvePrincipals(context: IAuthorizationPrincipalContext): Principal[] {
    const principals: Principal[] = [];
    const email = context.userEmail.trim().toLowerCase();

    if (email) {
      principals.push({ type: 'User', key: email, displayName: email });
    }

    context.m365GroupIds.forEach((key) => {
      const cleanKey = key.trim();
      if (cleanKey) {
        principals.push({ type: 'M365Group', key: cleanKey, displayName: cleanKey });
      }
    });

    context.supportTeamKeys.forEach((key) => {
      const cleanKey = key.trim();
      if (cleanKey) {
        principals.push({ type: 'SupportTeam', key: cleanKey, displayName: cleanKey });
      }
    });

    return principals;
  }
}
