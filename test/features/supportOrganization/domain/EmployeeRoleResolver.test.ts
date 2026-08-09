import { EmployeeRoleResolver } from '../../../../src/features/supportOrganization/domain/policies/EmployeeRoleResolver';
import { ITssEmployee, ITeamMember } from '../../../../src/features/supportOrganization/domain/models';
import { TSS_ROLES, TEAM_MEMBER_ROLES } from '../../../../src/features/supportOrganization/constants';

describe('EmployeeRoleResolver', () => {
  const baseEmp: ITssEmployee = {
    id: 'emp-1',
    employeeId: 'NV001',
    upn: 'nva@ctin.vn',
    displayName: 'Nguyễn Văn A',
    email: 'nva@ctin.vn',
    jobTitle: 'Cán bộ kỹ thuật',
    departmentId: 'PB01',
    departmentName: 'Phòng Kỹ Thuật',
    isTssAllocated: true,
    status: 'Active',
    tssRole: TSS_ROLES.SUPPORT_AGENT,
    createdDate: '2026-01-01',
    modifiedDate: '2026-01-01',
  };

  it('should resolve SYSTEM_ADMIN if employee has SystemAdmin permission set assignment', () => {
    const assignments = [{ principalKey: 'NV001', permissionSetId: TSS_ROLES.SYSTEM_ADMIN, isActive: true }];
    const role = EmployeeRoleResolver.resolveRole(baseEmp, [], assignments);
    expect(role).toBe(TSS_ROLES.SYSTEM_ADMIN);
  });

  it('should resolve COORDINATOR if employee is PrimaryLeader or SecondaryLeader in active team', () => {
    const members: ITeamMember[] = [
      { id: 'm-1', teamId: 'team-1', employeeId: 'NV001', roleInTeam: TEAM_MEMBER_ROLES.PRIMARY_LEADER, status: 'Active', joinedDate: '2026-01-01' },
    ];
    const role = EmployeeRoleResolver.resolveRole(baseEmp, members, []);
    expect(role).toBe(TSS_ROLES.COORDINATOR);
  });

  it('should resolve COORDINATOR when the team member is identified by employee email', () => {
    const members: ITeamMember[] = [
      { id: 'm-1', teamId: 'team-1', employeeId: baseEmp.email, roleInTeam: TEAM_MEMBER_ROLES.PRIMARY_LEADER, status: 'Active', joinedDate: '2026-01-01' },
    ];

    const role = EmployeeRoleResolver.resolveRole(baseEmp, members, []);

    expect(role).toBe(TSS_ROLES.COORDINATOR);
  });

  it('should resolve MANAGER if employee has Manager permission assignment', () => {
    const assignments = [{ principalKey: 'NV001', permissionSetId: TSS_ROLES.MANAGER, isActive: true }];
    const role = EmployeeRoleResolver.resolveRole(baseEmp, [], assignments);
    expect(role).toBe(TSS_ROLES.MANAGER);
  });

  it('should fallback to SUPPORT_AGENT if employee is a regular team member or has no special role', () => {
    const members: ITeamMember[] = [
      { id: 'm-2', teamId: 'team-1', employeeId: 'NV001', roleInTeam: TEAM_MEMBER_ROLES.MEMBER, status: 'Active', joinedDate: '2026-01-01' },
    ];
    const role = EmployeeRoleResolver.resolveRole(baseEmp, members, []);
    expect(role).toBe(TSS_ROLES.SUPPORT_AGENT);
  });
});
