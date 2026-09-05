import { SharePointSupportTeamRepository } from '../../../../src/features/supportOrganization/repositories/SharePointSupportTeamRepository';
import { SharePointTssEmployeeRepository } from '../../../../src/features/supportOrganization/repositories/SharePointTssEmployeeRepository';
import { TSS_ROLES } from '../../../../src/features/supportOrganization/constants';

describe('SharePointSupportTeamRepository', () => {
  it('creates without Region and never overwrites historical Region on update', async () => {
    const repository = new SharePointSupportTeamRepository({} as any);
    const raw = { Id: 10, TeamCode: 'TEAM', TeamName: 'Nhóm', IsActive: true };
    const add = jest.spyOn(repository as any, 'addItem').mockResolvedValue(raw);
    const created = await repository.addTeam({ teamCode: 'TEAM', teamName: 'Nhóm', status: 'Active' });
    expect(add.mock.calls[0][1]).not.toHaveProperty('Region');
    expect(created.region).toBeUndefined();
    const update = jest.spyOn(repository as any, 'updateItem').mockResolvedValue(undefined);
    jest.spyOn(repository as any, 'getItemById').mockResolvedValue({ ...raw, Region: 'Miền Bắc' });
    const updated = await repository.updateTeam('10', { teamName: 'Nhóm mới', region: 'Miền Nam' });
    expect(update.mock.calls[0][2]).not.toHaveProperty('Region');
    expect(updated.region).toBe('Miền Bắc');
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('maps a Person email to the canonical TSS EmployeeKey when reading team members', async () => {
    const repository = new SharePointSupportTeamRepository({} as any);
    const employee = {
      id: '27',
      employeeId: '336618011999',
      upn: 'minhnv@ctin.vn',
      displayName: 'Nguyễn Văn Minh',
      email: 'minhnv@ctin.vn',
      jobTitle: 'Kỹ sư Cấp 1',
      departmentId: 'TK03',
      departmentName: 'TK03',
      isTssAllocated: true,
      tssRole: TSS_ROLES.SUPPORT_AGENT,
      status: 'Active' as const,
      createdDate: '2026-01-01',
      modifiedDate: '2026-01-01',
    };

    jest.spyOn(repository as any, 'getAllItems').mockResolvedValue([
      {
        Id: 1,
        TeamId: { Id: 10 },
        MemberRole: 'PrimaryLeader',
        EmployeeId: { Id: 27, EMail: 'minhnv@ctin.vn', Title: 'Nguyen Van Minh' },
      },
    ]);
    jest.spyOn(SharePointTssEmployeeRepository.prototype, 'getAll').mockResolvedValue([employee]);

    const members = await repository.getAllMembers();

    expect(members).toEqual([
      expect.objectContaining({
        teamId: '10',
        employeeId: '336618011999',
        roleInTeam: 'PrimaryLeader',
        status: 'Active',
      }),
    ]);
  });
});
