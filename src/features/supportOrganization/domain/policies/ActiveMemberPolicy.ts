import { ITeamMember, ITssEmployee } from '../models';
import { IPolicyResult } from './SinglePrimaryLeaderPolicy';

export class ActiveMemberPolicy {
  public static validate(members: ITeamMember[], employees: ITssEmployee[]): IPolicyResult {
    const empMap = new Map(employees.map((e) => [e.employeeId, e]));

    for (const member of members) {
      const emp = empMap.get(member.employeeId);
      if (!emp || emp.status !== 'Active' || !emp.isTssAllocated) {
        return {
          isValid: false,
          errorMessage: `Thành viên [Mã NV: ${member.employeeId}] không tồn tại hoặc không ở trạng thái Active trong TSS.`,
        };
      }
    }

    return { isValid: true };
  }
}
