import { SupportOrganizationService } from '../../../../src/features/supportOrganization/services/SupportOrganizationService';
import { AdmAuthorizationError } from '../../../../src/features/supportAccess/services/AdmAccessService';
import { TssEmployeeRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/TssEmployeeRepositoryMock';
import { SupportTeamRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/SupportTeamRepositoryMock';
import { HrmReadRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/HrmReadRepositoryMock';
import { TSS_ROLES, TEAM_MEMBER_ROLES, TEAM_REGIONS } from '../../../../src/features/supportOrganization/constants';
import { ITeamMember, ISupportTeam, ITssEmployee, IHrmEmployeeSnapshot } from '../../../../src/features/supportOrganization/domain/models';

describe('SupportOrganizationService', () => {
  let tssEmpRepo: TssEmployeeRepositoryMock;
  let teamRepo: SupportTeamRepositoryMock;
  let hrmRepo: HrmReadRepositoryMock;
  let service: SupportOrganizationService;

  beforeEach(() => {
    tssEmpRepo = new TssEmployeeRepositoryMock();
    teamRepo = new SupportTeamRepositoryMock();
    hrmRepo = new HrmReadRepositoryMock();
    service = new SupportOrganizationService(tssEmpRepo as any, teamRepo as any, hrmRepo as any);
  });

  it('rejects an unauthorized employee read before it reaches the repository', async () => {
    const getAll = jest.fn(async () => []);
    const deniedService = new SupportOrganizationService(
      { getAll },
      { getAllMembers: async (): Promise<any[]> => [] } as any,
      {} as any,
      { require: () => { throw new AdmAuthorizationError('adm.employee.read'); } },
    );

    await expect(deniedService.getAllTssEmployees()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(getAll).not.toHaveBeenCalled();
  });

  describe('searchHrmEmployees', () => {
    it('should search HRM employees by query and department', async () => {
      const results = await service.searchHrmEmployees('NV001');
      expect(results).toHaveLength(1);
      expect(results[0].employeeId).toBe('NV001');
      expect(results[0].displayName).toBe('Admin CTIN');
    });

    it('should filter HRM employees by departmentId', async () => {
      const results = await service.searchHrmEmployees('', 'TK');
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results.every((e: IHrmEmployeeSnapshot) => e.departmentId === 'TK')).toBe(true);
    });

  });

  describe('validateAssignableTeam', () => {
    it('returns the canonical code for an active team', async () => {
      const result = await service.validateAssignableTeam('  team_net_hn  ');

      expect(result).toEqual({ isValid: true, teamCode: 'TEAM_NET_HN' });
    });

    it('rejects an empty team code', async () => {
      const result = await service.validateAssignableTeam('   ');

      expect(result).toEqual({
        isValid: false,
        message: 'Vui lòng chọn một Đội HTKT trong danh sách.',
      });
    });

    it('rejects a missing or inactive team', async () => {
      await expect(service.validateAssignableTeam('TEAM_DOES_NOT_EXIST')).resolves.toEqual({
        isValid: false,
        message: 'Đội HTKT không còn khả dụng. Vui lòng chọn lại.',
      });
      await expect(service.validateAssignableTeam('TEAM_LEGACY')).resolves.toEqual({
        isValid: false,
        message: 'Đội HTKT không còn khả dụng. Vui lòng chọn lại.',
      });
    });

    it('hides repository details when validation cannot reach the data source', async () => {
      jest.spyOn(teamRepo, 'getTeamByCode').mockRejectedValueOnce(new Error('SharePoint 503'));

      await expect(service.validateAssignableTeam('TEAM_NET_HN')).resolves.toEqual({
        isValid: false,
        message: 'Không thể kiểm tra Đội HTKT lúc này. Vui lòng thử lại.',
      });
    });
  });

  describe('allocateEmployee', () => {
    it('should allocate new HRM employee into TSS', async () => {
      const allocated = await service.allocateEmployee('NV004', TSS_ROLES.SUPPORT_AGENT);
      expect(allocated).toBeDefined();
      expect(allocated.employeeId).toBe('NV004');
      expect(allocated.isTssAllocated).toBe(true);
      expect(allocated.tssRole).toBe(TSS_ROLES.SUPPORT_AGENT);
      expect(allocated.status).toBe('Active');

      const allEmp = await service.getAllTssEmployees();
      expect(allEmp.some((e: ITssEmployee) => e.employeeId === 'NV004')).toBe(true);
    });

    it('should update existing TSS employee allocation role', async () => {
      const updated = await service.allocateEmployee('NV001', TSS_ROLES.COORDINATOR);
      expect(updated.employeeId).toBe('NV001');
      expect(updated.tssRole).toBe(TSS_ROLES.COORDINATOR);
      expect(updated.status).toBe('Active');
    });

    it('should throw error when HRM employee does not exist', async () => {
      await expect(service.allocateEmployee('NON_EXISTENT', TSS_ROLES.SUPPORT_AGENT)).rejects.toThrow(
        'HRM Employee NON_EXISTENT not found.'
      );
    });
  });

  describe('updateEmployeeStatus', () => {
    it('should update status of employee when not a PrimaryLeader of active team', async () => {
      // NV003 is a Member, not PrimaryLeader
      const updated = await service.updateEmployeeStatus('NV003', 'Inactive');
      expect(updated.status).toBe('Inactive');
    });

    it('should throw error when deactivating a PrimaryLeader of an active team', async () => {
      // NV002 is PrimaryLeader of active team 'team-net-hn'
      await expect(service.updateEmployeeStatus('NV002', 'Inactive')).rejects.toThrow(
        'Không thể vô hiệu hóa nhân sự Trưởng nhóm Hà Nội vì đang là Trưởng nhóm chính của Nhóm hỗ trợ Đội Hạ tầng Mạng Hà Nội. Vui lòng chỉ định Trưởng nhóm chính mới trước.'
      );
    });

    it('should throw error when the PrimaryLeader membership is identified by email', async () => {
      await teamRepo.updateTeamMembers('team-net-hn', [
        {
          id: 'tm-1',
          teamId: 'team-net-hn',
          employeeId: 'lead.hn@ctin.vn',
          roleInTeam: TEAM_MEMBER_ROLES.PRIMARY_LEADER,
          status: 'Active',
          joinedDate: '2026-01-01T00:00:00Z',
        },
      ]);

      await expect(service.updateEmployeeStatus('NV002', 'Inactive')).rejects.toThrow('Trưởng nhóm chính');
    });

    it('should throw error if TSS employee is not found', async () => {
      await expect(service.updateEmployeeStatus('UNKNOWN_EMP', 'Inactive')).rejects.toThrow(
        'TSS Employee UNKNOWN_EMP not found.'
      );
    });
  });

  describe('createSupportTeam', () => {
    it('should create new Support Team with valid 1 Primary Leader and active members', async () => {
      const newTeamData: Omit<ISupportTeam, 'id' | 'createdDate' | 'modifiedDate'> = {
        teamCode: 'TEAM_DEV_HN',
        teamName: 'Đội Phát triển Phần mềm HN',
        region: TEAM_REGIONS.NORTH,
        description: 'Mô tả đội mới',
        status: 'Active',
      };

      const members: ITeamMember[] = [
        {
          id: '',
          teamId: '',
          employeeId: 'NV001',
          roleInTeam: TEAM_MEMBER_ROLES.PRIMARY_LEADER,
          status: 'Active',
          joinedDate: '2026-01-01T00:00:00Z',
        },
      ];

      const created = await service.createSupportTeam(newTeamData, members);
      expect(created.id).toBeDefined();
      expect(created.teamCode).toBe('TEAM_DEV_HN');

      const teamMembers = await service.getTeamMembers(created.id);
      expect(teamMembers).toHaveLength(1);
      expect(teamMembers[0].employeeId).toBe('NV001');
      expect(teamMembers[0].roleInTeam).toBe(TEAM_MEMBER_ROLES.PRIMARY_LEADER);
    });

    it('should throw error if teamCode already exists', async () => {
      const duplicateTeamData: Omit<ISupportTeam, 'id' | 'createdDate' | 'modifiedDate'> = {
        teamCode: 'TEAM_NET_HN',
        teamName: 'Đội trùng mã',
        region: TEAM_REGIONS.NORTH,
        status: 'Active',
      };

      const members: ITeamMember[] = [
        {
          id: '',
          teamId: '',
          employeeId: 'NV001',
          roleInTeam: TEAM_MEMBER_ROLES.PRIMARY_LEADER,
          status: 'Active',
          joinedDate: '2026-01-01T00:00:00Z',
        },
      ];

      await expect(service.createSupportTeam(duplicateTeamData, members)).rejects.toThrow(
        'Team Code TEAM_NET_HN đã tồn tại.'
      );
    });

    it('should block creating team without Primary Leader (0 PrimaryLeaders)', async () => {
      const newTeamData: Omit<ISupportTeam, 'id' | 'createdDate' | 'modifiedDate'> = {
        teamCode: 'TEAM_NO_LEADER',
        teamName: 'Đội không trưởng nhóm',
        region: TEAM_REGIONS.NORTH,
        status: 'Active',
      };

      const members: ITeamMember[] = [
        {
          id: '',
          teamId: '',
          employeeId: 'NV001',
          roleInTeam: TEAM_MEMBER_ROLES.MEMBER,
          status: 'Active',
          joinedDate: '2026-01-01T00:00:00Z',
        },
      ];

      await expect(service.createSupportTeam(newTeamData, members)).rejects.toThrow(
        'Nhóm hỗ trợ phải có đúng 1 Trưởng nhóm chính ở trạng thái Active.'
      );
    });

    it('should block creating team with member not active or not allocated in TSS', async () => {
      const newTeamData: Omit<ISupportTeam, 'id' | 'createdDate' | 'modifiedDate'> = {
        teamCode: 'TEAM_INVALID_MEMBER',
        teamName: 'Đội chứa thành viên không hợp lệ',
        region: TEAM_REGIONS.NORTH,
        status: 'Active',
      };

      const members: ITeamMember[] = [
        {
          id: '',
          teamId: '',
          employeeId: 'NV001',
          roleInTeam: TEAM_MEMBER_ROLES.PRIMARY_LEADER,
          status: 'Active',
          joinedDate: '2026-01-01T00:00:00Z',
        },
        {
          id: '',
          teamId: '',
          employeeId: 'NV999', // Not in TSS
          roleInTeam: TEAM_MEMBER_ROLES.MEMBER,
          status: 'Active',
          joinedDate: '2026-01-01T00:00:00Z',
        },
      ];

      await expect(service.createSupportTeam(newTeamData, members)).rejects.toThrow(
        'Thành viên [Mã NV: NV999] không tồn tại hoặc không ở trạng thái Active trong TSS.'
      );
    });
  });

  describe('updateSupportTeam & deactivateSupportTeam', () => {
    it('should update Support Team details and members', async () => {
      const updatedMembers: ITeamMember[] = [
        {
          id: 'tm-1',
          teamId: 'team-net-hn',
          employeeId: 'NV001', // Change primary leader to NV001
          roleInTeam: TEAM_MEMBER_ROLES.PRIMARY_LEADER,
          status: 'Active',
          joinedDate: '2026-01-01T00:00:00Z',
        },
        {
          id: 'tm-2',
          teamId: 'team-net-hn',
          employeeId: 'NV002',
          roleInTeam: TEAM_MEMBER_ROLES.MEMBER,
          status: 'Active',
          joinedDate: '2026-01-01T00:00:00Z',
        },
      ];

      const updatedTeam = await service.updateSupportTeam(
        'team-net-hn',
        { teamName: 'Đội Mạng Hà Nội Mới' },
        updatedMembers
      );

      expect(updatedTeam.teamName).toBe('Đội Mạng Hà Nội Mới');

      const members = await service.getTeamMembers('team-net-hn');
      expect(members.find((m: ITeamMember) => m.roleInTeam === TEAM_MEMBER_ROLES.PRIMARY_LEADER)?.employeeId).toBe('NV001');
    });

    it('should deactivate Support Team', async () => {
      const deactivated = await service.updateSupportTeam('team-net-hn', { status: 'Inactive' });
      expect(deactivated.status).toBe('Inactive');
    });
  });
});
