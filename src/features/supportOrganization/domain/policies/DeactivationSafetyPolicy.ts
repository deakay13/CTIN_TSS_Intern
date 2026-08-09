import { ISupportTeam, ITeamMember, ITssEmployee } from '../models';
import { matchesTssEmployeeIdentity } from '../EmployeeIdentity';
import { TEAM_MEMBER_ROLES } from '../../constants';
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
        matchesTssEmployeeIdentity(employee, m.employeeId) &&
        m.roleInTeam === TEAM_MEMBER_ROLES.PRIMARY_LEADER &&
        m.status === 'Active' &&
        activeTeamIds.has(m.teamId)
    );

    if (leaderRole) {
      const targetTeam = teams.find((t) => t.id === leaderRole.teamId);
      const teamName = targetTeam ? targetTeam.teamName : leaderRole.teamId;
      return {
        isValid: false,
        errorMessage: `Không thể vô hiệu hóa nhân sự ${employee.displayName} vì đang là Trưởng nhóm chính của Nhóm hỗ trợ ${teamName}. Vui lòng chỉ định Trưởng nhóm chính mới trước.`,
      };
    }

    return { isValid: true };
  }
}
