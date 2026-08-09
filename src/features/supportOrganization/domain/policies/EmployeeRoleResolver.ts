import { ITssEmployee, ITeamMember } from '../models';
import { TSS_ROLES, TssRole, TEAM_MEMBER_ROLES } from '../../constants';
import { matchesTssEmployeeIdentity } from '../EmployeeIdentity';

export interface IPermissionAssignmentLike {
  principalKey: string;
  permissionSetId: string;
  isActive?: boolean;
}

export class EmployeeRoleResolver {
  public static resolveRole(
    employee: ITssEmployee,
    teamMembers: ITeamMember[] = [],
    permissionAssignments: IPermissionAssignmentLike[] = []
  ): TssRole {
    const key = employee.employeeId || employee.id || employee.upn;

    // 1. Ưu tiên System Admin
    const hasAdmin = permissionAssignments.some(
      (a) =>
        (a.isActive !== false) &&
        (a.principalKey === key || a.principalKey === employee.email || a.principalKey === employee.upn) &&
        (a.permissionSetId === TSS_ROLES.SYSTEM_ADMIN || a.permissionSetId === 'SystemAdmin')
    );
    // 2. Ưu tiên Điều phối viên (Leader nhóm HTKT)
    const empMembers = teamMembers.filter(
      (m) =>
        m.status !== 'Inactive' &&
        matchesTssEmployeeIdentity(employee, m.employeeId)
    );
    const isLeader = empMembers.some(
      (m) => m.roleInTeam === TEAM_MEMBER_ROLES.PRIMARY_LEADER || m.roleInTeam === TEAM_MEMBER_ROLES.BACKUP
    );

    // 3. Ưu tiên Quản lý (Manager)
    const hasManager = permissionAssignments.some(
      (a) =>
        (a.isActive !== false) &&
        (a.principalKey === key || a.principalKey === employee.email || a.principalKey === employee.upn) &&
        (a.permissionSetId === TSS_ROLES.MANAGER || a.permissionSetId === 'Manager')
    );

    let resolved: TssRole;
    let stepReason: string;

    if (hasAdmin) {
      resolved = TSS_ROLES.SYSTEM_ADMIN;
      stepReason = '1. SystemAdmin permission assigned';
    } else if (isLeader) {
      resolved = TSS_ROLES.COORDINATOR;
      stepReason = '2. Support team Leader/Backup member';
    } else if (hasManager) {
      resolved = TSS_ROLES.MANAGER;
      stepReason = '3. Manager permission assigned';
    } else if (employee.tssRole) {
      resolved = employee.tssRole;
      stepReason = '4. Direct tssRole on employee record';
    } else {
      resolved = TSS_ROLES.SUPPORT_AGENT;
      stepReason = '5. Default Support Agent';
    }

    console.log(
      '[TSS_ROLE_DEBUG] EmployeeRoleResolver.resolveRole:',
      JSON.stringify(
        {
          displayName: employee.displayName,
          employeeId: employee.employeeId,
          key,
          rawEmployeeTssRole: employee.tssRole,
          hasAdmin,
          isLeader,
          hasManager,
          stepReason,
          resolvedRole: resolved,
        },
        null,
        2
      )
    );

    return resolved;
  }
}
