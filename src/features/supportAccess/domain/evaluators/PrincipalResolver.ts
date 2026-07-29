import { Principal } from '../models';

export class PrincipalResolver {
  public resolvePrincipals(userEmail: string, m365GroupIds: string[] = [], supportTeamCodes: string[] = []): Principal[] {
    const normalizedEmail = (userEmail || '').trim().toLowerCase();
    const principals: Principal[] = [];

    if (normalizedEmail) {
      principals.push({
        type: 'User',
        key: normalizedEmail,
        displayName: normalizedEmail
      });
    }

    for (const groupId of m365GroupIds) {
      if (groupId && groupId.trim()) {
        const cleanKey = groupId.trim();
        principals.push({
          type: 'M365Group',
          key: cleanKey,
          displayName: `Group ${cleanKey}`
        });
      }
    }

    for (const teamCode of supportTeamCodes) {
      if (teamCode && teamCode.trim()) {
        const cleanKey = teamCode.trim();
        principals.push({
          type: 'SupportTeam',
          key: cleanKey,
          displayName: `Team ${cleanKey}`
        });
      }
    }

    return principals;
  }
}
