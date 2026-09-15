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

  describe('synchronizeTssEmployees', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('creates a new active source employee with the Employee role', async () => {
      jest.spyOn(hrmRepo, 'getAllTssScopeEmployees').mockResolvedValue([
        {
          employeeId: 'NV004',
          upn: 'user.test@ctin.vn',
          displayName: 'Chuyên viên Kiểm thử',
          email: 'user.test@ctin.vn',
          phone: '0901000000',
          jobTitle: 'Software Tester',
          departmentId: 'TK',
          departmentName: 'Trung tâm TK',
          employmentStatus: 'Active',
          region: 'Bắc',
        },
      ]);

      const result = await service.synchronizeTssEmployees();
      const employees = await tssEmpRepo.getAllForSynchronization();

      expect(result.createdCount).toBe(1);
      expect(employees).toEqual(expect.arrayContaining([
        expect.objectContaining({
          employeeId: 'NV004',
          phone: '0901000000',
          tssRole: TSS_ROLES.EMPLOYEE,
          status: 'Active',
        }),
      ]));
    });

    it('preserves a TSS phone when the HRM phone is blank', async () => {
      const existing = (await tssEmpRepo.getAllForSynchronization())
        .find((employee) => employee.employeeId === 'NV001')!;
      await tssEmpRepo.update(existing.id, { phone: '0901999999' });
      const source = await hrmRepo.getAllTssScopeEmployees();
      jest.spyOn(hrmRepo, 'getAllTssScopeEmployees').mockResolvedValue([
        { ...source[0], phone: '' },
      ]);

      await service.synchronizeTssEmployees();

      const synchronized = (await tssEmpRepo.getAllForSynchronization())
        .find((employee) => employee.employeeId === 'NV001')!;
      expect(synchronized.phone).toBe('0901999999');
    });

    it('warns and preserves the existing TSS department when the HRM department is ambiguous', async () => {
      const existing = (await tssEmpRepo.getAllForSynchronization())
        .find((employee) => employee.employeeId === 'NV001')!;
      const source = await hrmRepo.getAllTssScopeEmployees();
      jest.spyOn(hrmRepo, 'getAllTssScopeEmployees').mockResolvedValue([{
        ...source[0],
        displayName: 'Admin CTIN đã cập nhật',
        departmentId: 'TK',
        departmentName: 'Trung tâm TK',
        departmentResolution: 'Ambiguous',
        departmentResolutionMessage: 'Có nhiều phòng ban cấp 3 trên hồ sơ HRM: TK-03, TK-04.',
      }]);

      const result = await service.synchronizeTssEmployees();

      const synchronized = (await tssEmpRepo.getAllForSynchronization())
        .find((employee) => employee.employeeId === 'NV001')!;
      expect(synchronized.departmentId).toBe(existing.departmentId);
      expect(synchronized.displayName).toBe('Admin CTIN đã cập nhật');
      expect(result.warnings).toEqual(expect.arrayContaining([
        expect.objectContaining({ kind: 'ambiguous-source-department', employeeId: 'NV001' }),
      ]));
    });

    it('logs when both HRM and TSS have no phone for an employee', async () => {
      const source = await hrmRepo.getAllTssScopeEmployees();
      jest.spyOn(hrmRepo, 'getAllTssScopeEmployees').mockResolvedValue([
        { ...source[0], phone: '' },
      ]);
      const log = jest.spyOn(console, 'info').mockImplementation();

      await service.synchronizeTssEmployees();

      const payload = JSON.parse(
        log.mock.calls.find(([event]) => event === '[TSS_EMPLOYEE_PHONE_SYNC]')![1] as string,
      );
      expect(payload.phoneDiagnostics).toEqual(expect.arrayContaining([
        expect.objectContaining({
          operation: 'update',
          employeeId: 'NV001',
          displayName: 'Admin CTIN',
          sourcePhonePresent: false,
          tssPhonePresent: false,
          phoneDecision: 'SOURCE_AND_TSS_PHONE_EMPTY',
        }),
      ]));
    });

    it('preserves a manually Inactive employee when HRM says Active', async () => {
      const existing = (await tssEmpRepo.getAllForSynchronization())
        .find((employee) => employee.employeeId === 'NV001')!;
      await tssEmpRepo.update(existing.id, {
        status: 'Inactive',
        isTssAllocated: false,
        tssRole: TSS_ROLES.COORDINATOR,
      });
      jest.spyOn(hrmRepo, 'getAllTssScopeEmployees').mockResolvedValue([
        {
          employeeId: 'NV001',
          upn: 'admin@ctin.vn',
          displayName: 'Admin được đổi tên',
          email: 'admin@ctin.vn',
          jobTitle: 'System Administrator',
          departmentId: 'TK',
          departmentName: 'Trung tâm TK',
          employmentStatus: 'Active',
          region: 'Bắc',
        },
      ]);

      await service.synchronizeTssEmployees();
      const updated = (await tssEmpRepo.getAllForSynchronization())
        .find((employee) => employee.employeeId === 'NV001')!;

      expect(updated.status).toBe('Inactive');
      expect(updated.tssRole).toBe(TSS_ROLES.COORDINATOR);
      expect(updated.displayName).toBe('Admin được đổi tên');
    });

    it('warns and leaves an active primary leader unchanged when deactivation is required', async () => {
      jest.spyOn(hrmRepo, 'getAllTssScopeEmployees').mockResolvedValue([
        {
          employeeId: 'NV002',
          upn: 'lead.hn@ctin.vn',
          displayName: 'Trưởng nhóm Hà Nội',
          email: 'lead.hn@ctin.vn',
          jobTitle: 'Team Leader',
          departmentId: 'TK',
          departmentName: 'Trung tâm TK',
          employmentStatus: 'OnLeave',
          region: 'Bắc',
        },
      ]);

      const result = await service.synchronizeTssEmployees();
      const employee = (await tssEmpRepo.getAllForSynchronization())
        .find((item) => item.employeeId === 'NV002')!;

      expect(employee.status).toBe('Active');
      expect(result.warnings).toEqual(expect.arrayContaining([
        expect.objectContaining({ kind: 'deactivation-blocked', employeeId: 'NV002' }),
      ]));
    });

    it('deactivates a non-primary employee when HRM reports OnLeave', async () => {
      jest.spyOn(hrmRepo, 'getAllTssScopeEmployees').mockResolvedValue([
        {
          employeeId: 'NV001',
          upn: 'admin@ctin.vn',
          displayName: 'Admin CTIN',
          email: 'admin@ctin.vn',
          jobTitle: 'System Administrator',
          departmentId: 'TK',
          departmentName: 'Trung tâm TK',
          employmentStatus: 'Active',
          region: 'Bắc',
        },
        {
          employeeId: 'NV002',
          upn: 'lead.hn@ctin.vn',
          displayName: 'Trưởng nhóm Hà Nội',
          email: 'lead.hn@ctin.vn',
          jobTitle: 'Team Leader',
          departmentId: 'TK',
          departmentName: 'Trung tâm TK',
          employmentStatus: 'Active',
          region: 'Bắc',
        },
        {
          employeeId: 'NV003',
          upn: 'agent.hn@ctin.vn',
          displayName: 'Kỹ thuật viên Hà Nội',
          email: 'agent.hn@ctin.vn',
          jobTitle: 'Support Engineer',
          departmentId: 'TK',
          departmentName: 'Trung tâm TK',
          employmentStatus: 'OnLeave',
          region: 'Bắc',
        },
      ]);

      const result = await service.synchronizeTssEmployees();
      const employee = (await tssEmpRepo.getAllForSynchronization())
        .find((item) => item.employeeId === 'NV003')!;

      expect(employee.status).toBe('Inactive');
      expect(result.deactivatedCount).toBe(1);
    });

    it('does not write when the strict TSS snapshot fails', async () => {
      jest.spyOn(tssEmpRepo, 'getAllForSynchronization')
        .mockRejectedValue(new Error('TSS read failed'));
      const add = jest.spyOn(tssEmpRepo, 'add');
      const update = jest.spyOn(tssEmpRepo, 'update');

      await expect(service.synchronizeTssEmployees()).rejects.toThrow('TSS read failed');
      expect(add).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    });

    it('rejects before reading snapshots when employee synchronization is unauthorized', async () => {
      const deniedHrm = { getAllTssScopeEmployees: jest.fn() } as any;
      const deniedTss = { getAllForSynchronization: jest.fn() } as any;
      const deniedService = new SupportOrganizationService(
        deniedTss,
        {} as any,
        deniedHrm,
        { require: () => { throw new AdmAuthorizationError('adm.employee.sync'); } },
      );

      await expect(deniedService.synchronizeTssEmployees())
        .rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(deniedHrm.getAllTssScopeEmployees).not.toHaveBeenCalled();
      expect(deniedTss.getAllForSynchronization).not.toHaveBeenCalled();
    });

    it('records one persistence failure and continues with a later independent operation', async () => {
      jest.spyOn(hrmRepo, 'getAllTssScopeEmployees').mockResolvedValue([
        {
          employeeId: 'NV004',
          upn: 'user.test@ctin.vn',
          displayName: 'Bản ghi lỗi',
          email: 'user.test@ctin.vn',
          jobTitle: 'Kỹ sư',
          departmentId: 'TK',
          departmentName: 'Trung tâm TK',
          employmentStatus: 'Active',
          region: 'Bắc',
        },
        {
          employeeId: 'NV005',
          upn: 'tester.tk201@ctin.vn',
          displayName: 'Bản ghi thành công',
          email: 'tester.tk201@ctin.vn',
          jobTitle: 'Kỹ sư',
          departmentId: 'TK',
          departmentName: 'Trung tâm TK',
          employmentStatus: 'Active',
          region: 'Bắc',
        },
      ]);
      jest.spyOn(tssEmpRepo, 'add')
        .mockRejectedValueOnce(new Error('Write NV004 failed'))
        .mockImplementationOnce((employee) => TssEmployeeRepositoryMock.prototype.add.call(tssEmpRepo, employee));

      const result = await service.synchronizeTssEmployees();

      expect(result.failures).toEqual(expect.arrayContaining([
        expect.objectContaining({ kind: 'persistence-failed', employeeId: 'NV004' }),
      ]));
      expect((await tssEmpRepo.getAllForSynchronization())
        .some((employee) => employee.employeeId === 'NV005')).toBe(true);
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
