import { ITeamMember, ITssEmployee } from '../models';
import { getEmployeeIdentityCandidates, normalizeEmployeeIdentity } from '../EmployeeIdentity';
import { IPolicyResult } from './SinglePrimaryLeaderPolicy';

export class ActiveMemberPolicy {
  public static validate(members: ITeamMember[], employees: ITssEmployee[]): IPolicyResult {
    const employeeByIdentity = new Map<string, ITssEmployee>();
    employees.forEach((employee) => {
      getEmployeeIdentityCandidates(employee).forEach((identity) => {
        employeeByIdentity.set(identity, employee);
      });
    });

    for (const member of members) {
      const normalizedMemberId = normalizeEmployeeIdentity(member.employeeId);
      const emp = employeeByIdentity.get(normalizedMemberId);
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
