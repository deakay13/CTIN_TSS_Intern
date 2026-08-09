import { SinglePrimaryLeaderPolicy } from '../../../../src/features/supportOrganization/domain/policies/SinglePrimaryLeaderPolicy';
import { ITeamMember } from '../../../../src/features/supportOrganization/domain/models';

describe('SinglePrimaryLeaderPolicy', () => {
  it('should pass validation when exactly 1 active PrimaryLeader exists', () => {
    const members: ITeamMember[] = [
      {
        id: 'tm-1',
        teamId: 'team-1',
        employeeId: 'emp-1',
        roleInTeam: 'PrimaryLeader',
        status: 'Active',
        joinedDate: '2026-01-01',
      },
      {
        id: 'tm-2',
        teamId: 'team-1',
        employeeId: 'emp-2',
        roleInTeam: 'Member',
        status: 'Active',
        joinedDate: '2026-01-01',
      },
    ];

    const result = SinglePrimaryLeaderPolicy.validate(members);
    expect(result.isValid).toBe(true);
    expect(result.errorMessage).toBeUndefined();
  });

  it('should fail validation when 0 PrimaryLeader exists', () => {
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
        employeeId: 'emp-2',
        roleInTeam: 'Backup',
        status: 'Active',
        joinedDate: '2026-01-01',
      },
    ];

    const result = SinglePrimaryLeaderPolicy.validate(members);
    expect(result.isValid).toBe(false);
    expect(result.errorMessage).toBe('Nhóm hỗ trợ phải có đúng 1 Trưởng nhóm chính ở trạng thái Active.');
  });

  it('should fail validation when >1 PrimaryLeader exists', () => {
    const members: ITeamMember[] = [
      {
        id: 'tm-1',
        teamId: 'team-1',
        employeeId: 'emp-1',
        roleInTeam: 'PrimaryLeader',
        status: 'Active',
        joinedDate: '2026-01-01',
      },
      {
        id: 'tm-2',
        teamId: 'team-1',
        employeeId: 'emp-2',
        roleInTeam: 'PrimaryLeader',
        status: 'Active',
        joinedDate: '2026-01-01',
      },
    ];

    const result = SinglePrimaryLeaderPolicy.validate(members);
    expect(result.isValid).toBe(false);
    expect(result.errorMessage).toBe('Nhóm hỗ trợ phải có đúng 1 Trưởng nhóm chính ở trạng thái Active.');
  });
});
