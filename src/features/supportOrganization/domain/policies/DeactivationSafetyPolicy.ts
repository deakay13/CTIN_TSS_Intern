import { ISupportTeam, ITeamMember, ITssEmployee } from '../models';
import { IPolicyResult } from './SinglePrimaryLeaderPolicy';

export class DeactivationSafetyPolicy {
  public static canDeactivateEmployee(
    employee: ITssEmployee,
    teams: ISupportTeam[],
    allMembers: ITeamMember[]
  ): IPolicyResult {
    const activeTeamIds = new Set(teams.filter((t) => t.status === 'Active').map((t) => t.id));

    const leaderRole = allMembers.find(
      (m) =>
        m.employeeId === employee.employeeId &&
        m.roleInTeam === 'PrimaryLeader' &&
        m.status === 'Active' &&
        activeTeamIds.has(m.teamId)
    );

    if (leaderRole) {
      const targetTeam = teams.find((t) => t.id === leaderRole.teamId);
      const teamName = targetTeam ? targetTeam.teamName : leaderRole.teamId;
      return {
        isValid: false,
        errorMessage: `Không thể vô hiệu hóa nhân sự ${employee.displayName} vì đang là Primary Leader của Support Team ${teamName}. Vui lòng chỉ định Primary Leader mới trước.`,
      };
    }

    return { isValid: true };
  }
}
