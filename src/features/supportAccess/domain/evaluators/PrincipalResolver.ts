import { Principal } from '../models';
import { ISupportTeamRepository } from '../../../supportOrganization/repositories/ISupportTeamRepository';

export class PrincipalResolver {
  constructor(private readonly teamRepo?: ISupportTeamRepository) {}

  public resolvePrincipals(
    userEmail: string,
    m365GroupIds: string[] = [],
    supportTeamCodes: string[] = []
  ): Principal[] {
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

  public async resolvePrincipalsForUser(
    upn: string,
    employeeId?: string,
    m365GroupIds: string[] = [],
    supportTeamCodes: string[] = []
  ): Promise<string[]> {
    const normalizedUpn = (upn || '').trim().toLowerCase();
    const principalsSet = new Set<string>();

    if (normalizedUpn) {
      principalsSet.add(`User:${normalizedUpn}`);
    }

    for (const groupId of m365GroupIds) {
      if (groupId && groupId.trim()) {
        principalsSet.add(`Group:${groupId.trim()}`);
      }
    }

    for (const teamCode of supportTeamCodes) {
      if (teamCode && teamCode.trim()) {
        principalsSet.add(`SupportTeam:${teamCode.trim()}`);
      }
    }

    if (this.teamRepo && employeeId && employeeId.trim()) {
      const normEmpId = employeeId.trim().toLowerCase();
      try {
        const [teams, members] = await Promise.all([
          this.teamRepo.getAllTeams(),
          this.teamRepo.getAllMembers()
        ]);

        const activeTeamMap = new Map<string, string>();
        for (const team of teams) {
          if (team.status === 'Active' && team.teamCode) {
            activeTeamMap.set(team.id, team.teamCode);
          }
        }

        for (const member of members) {
          if (
            member.status === 'Active' &&
            member.employeeId &&
            member.employeeId.trim().toLowerCase() === normEmpId
          ) {
            const teamCode = activeTeamMap.get(member.teamId);
            if (teamCode) {
              principalsSet.add(`SupportTeam:${teamCode}`);
            }
          }
        }
      } catch {
        // Return principals collected so far if repo fetch fails
      }
    }

    return Array.from(principalsSet);
  }
}
