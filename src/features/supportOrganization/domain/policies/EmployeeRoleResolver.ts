import { ITssEmployee, ITeamMember } from '../models';
import { TSS_ROLES, TssRole, TEAM_MEMBER_ROLES } from '../../constants';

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
    if (hasAdmin) {
      return TSS_ROLES.SYSTEM_ADMIN;
    }

    // 2. Ưu tiên Điều phối viên (Leader nhóm HTKT)
    const empMembers = teamMembers.filter(
      (m) =>
        m.status !== 'Inactive' &&
        (m.employeeId === key || m.employeeId === employee.id || m.employeeId === employee.employeeId)
    );
    const isLeader = empMembers.some(
      (m) => m.roleInTeam === TEAM_MEMBER_ROLES.PRIMARY_LEADER || m.roleInTeam === TEAM_MEMBER_ROLES.BACKUP
    );
    if (isLeader) {
      return TSS_ROLES.COORDINATOR;
    }

    // 3. Ưu tiên Quản lý (Manager)
    const hasManager = permissionAssignments.some(
      (a) =>
        (a.isActive !== false) &&
        (a.principalKey === key || a.principalKey === employee.email || a.principalKey === employee.upn) &&
        (a.permissionSetId === TSS_ROLES.MANAGER || a.permissionSetId === 'Manager')
    );
    if (hasManager) {
      return TSS_ROLES.MANAGER;
    }

    // 4. Nếu có tssRole chỉ định trực tiếp trên hồ sơ nhân sự
    if (employee.tssRole) {
      return employee.tssRole;
    }

    // 5. Mặc định Cán bộ hỗ trợ (Support Agent)
    return TSS_ROLES.SUPPORT_AGENT;
  }
}
