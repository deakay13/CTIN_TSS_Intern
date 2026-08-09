import { DeactivationSafetyPolicy } from '../../../../src/features/supportOrganization/domain/policies/DeactivationSafetyPolicy';
import { ISupportTeam, ITeamMember, ITssEmployee } from '../../../../src/features/supportOrganization/domain/models';
import { TEAM_REGIONS } from '../../../../src/features/supportOrganization/constants';

describe('DeactivationSafetyPolicy', () => {
  const employee: ITssEmployee = {
    id: 'emp-id-1',
    employeeId: 'emp-1',
    upn: 'emp1@ctin.vn',
    displayName: 'Nguyen Van A',
    email: 'emp1@ctin.vn',
    jobTitle: 'Engineer',
    departmentId: 'dept-1',
    departmentName: 'IT',
    isTssAllocated: true,
    tssRole: 'SupportAgent',
    status: 'Active',
    createdDate: '2026-01-01',
    modifiedDate: '2026-01-01',
  };

  const activeTeam: ISupportTeam = {
    id: 'team-1',
    teamCode: 'TEAM01',
    teamName: 'Team Alpha',
    region: TEAM_REGIONS.NORTH,
    status: 'Active',
    createdDate: '2026-01-01',
    modifiedDate: '2026-01-01',
  };

  it('should fail when trying to deactivate an employee who is Primary Leader of an active Support Team', () => {
    const members: ITeamMember[] = [
      {
        id: 'tm-1',
        teamId: 'team-1',
        employeeId: 'emp-1',
        roleInTeam: 'PrimaryLeader',
        status: 'Active',
        joinedDate: '2026-01-01',
      },
    ];

    const result = DeactivationSafetyPolicy.canDeactivateEmployee(employee, [activeTeam], members);
    expect(result.isValid).toBe(false);
    expect(result.errorMessage).toBe(
      'Không thể vô hiệu hóa nhân sự Nguyen Van A vì đang là Trưởng nhóm chính của Nhóm hỗ trợ Team Alpha. Vui lòng chỉ định Trưởng nhóm chính mới trước.'
    );
  });

  it('should pass when employee is a regular Member or Backup', () => {
    const members: ITeamMember[] = [
      {
        id: 'tm-1',
        teamId: 'team-1',
        employeeId: 'emp-1',
        roleInTeam: 'Member',
        status: 'Active',
        joinedDate: '2026-01-01',
      },
      {
        id: 'tm-2',
        teamId: 'team-1',
        employeeId: 'emp-1',
        roleInTeam: 'Backup',
        status: 'Active',
        joinedDate: '2026-01-01',
      },
    ];

    const result = DeactivationSafetyPolicy.canDeactivateEmployee(employee, [activeTeam], members);
    expect(result.isValid).toBe(true);
    expect(result.errorMessage).toBeUndefined();
  });

  it('should block deactivation when the team member is identified by the employee email', () => {
    const members: ITeamMember[] = [
      {
        id: 'tm-1',
        teamId: 'team-1',
        employeeId: employee.email,
        roleInTeam: 'PrimaryLeader',
        status: 'Active',
        joinedDate: '2026-01-01',
      },
    ];

    const result = DeactivationSafetyPolicy.canDeactivateEmployee(employee, [activeTeam], members);

    expect(result.isValid).toBe(false);
    expect(result.errorMessage).toContain('Trưởng nhóm chính');
  });
});
