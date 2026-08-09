import { ITeamMember } from '../models';

export interface IPolicyResult {
  isValid: boolean;
  errorMessage?: string;
}

export class SinglePrimaryLeaderPolicy {
  public static validate(members: ITeamMember[]): IPolicyResult {
    const activeLeaders = members.filter(
      (m) => m.roleInTeam === 'PrimaryLeader' && m.status === 'Active'
    );

    if (activeLeaders.length !== 1) {
      return {
        isValid: false,
        errorMessage: 'Nhóm hỗ trợ phải có đúng 1 Trưởng nhóm chính ở trạng thái Active.',
      };
    }

    return { isValid: true };
  }
}
