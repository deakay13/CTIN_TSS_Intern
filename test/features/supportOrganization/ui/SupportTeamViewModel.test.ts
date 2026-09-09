import { SupportTeamViewModel } from '../../../../src/features/supportOrganization/ui/viewModels/SupportTeamViewModel';
import { SupportOrganizationService } from '../../../../src/features/supportOrganization/services/SupportOrganizationService';
import { TssEmployeeRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/TssEmployeeRepositoryMock';
import { SupportTeamRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/SupportTeamRepositoryMock';
import { HrmReadRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/HrmReadRepositoryMock';
import { TEAM_MEMBER_ROLES } from '../../../../src/features/supportOrganization/constants';
import { MockTeamScopeRepository } from '../../../../src/features/supportOrganization/repositories/MockTeamScopeRepository';
import { RoutingService } from '../../../../src/features/supportOrganization/services/RoutingService';
import type { IEmployeeCapabilitySnapshot } from '../../../../src/features/supportOrganization/domain/models/EmployeeCapability';
import type { ITssEmployee } from '../../../../src/features/supportOrganization/domain/models/TssEmployee';
import { EmployeeCapabilityService } from '../../../../src/features/supportOrganization/services/EmployeeCapabilityService';
import type { IEmployeeCapabilityRepository } from '../../../../src/features/supportOrganization/repositories/IEmployeeCapabilityRepository';

const createEmployee = (overrides: Partial<ITssEmployee> = {}): ITssEmployee => ({
  id: '101',
  employeeId: 'NV-101',
  upn: 'nv101@ctin.vn',
  displayName: 'Nguyễn Văn An',
  email: 'nv101@ctin.vn',
  jobTitle: 'Support Engineer',
  departmentId: 'NET',
  departmentName: 'Mạng',
  isTssAllocated: true,
  tssRole: 'SupportAgent',
  status: 'Active',
  region: 'Miền Nam',
  createdDate: '2026-01-01T00:00:00.000Z',
  modifiedDate: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const createSnapshot = (
  capabilityOverrides: Partial<IEmployeeCapabilitySnapshot['capabilities'][number]> = {},
  snapshotOverrides: Partial<IEmployeeCapabilitySnapshot> = {}
): IEmployeeCapabilitySnapshot => ({
  employees: [{ id: 101, title: 'Nguyễn Văn An', employeeCode: 'NV-101', isActive: true }],
  domains: [{ id: 1, title: 'Mạng máy tính', isActive: true }],
  specializations: [{ id: 11, code: 'ROUTING', title: 'Routing', domainId: 1, isActive: true }],
  projects: [],
  capabilities: [{
    id: 501,
    capabilityKey: 'EMP:101|SP:ROUTING|RG:Miền Nam|ROLE:Engineer|PRJ:ALL',
    employeeId: 101,
    employeeTitle: 'Nguyễn Văn An',
    specializationId: 11,
    specializationTitle: 'Routing',
    specializationCode: 'ROUTING',
    domainId: 1,
    domainTitle: 'Mạng máy tính',
    region: 'Miền Nam',
    maxSupportLevel: 'L2',
    capabilityRole: 'Engineer',
    effectiveFrom: '2026-01-01T00:00:00.000Z',
    isActive: true,
    ...capabilityOverrides,
  }],
  ...snapshotOverrides,
});

describe('SupportTeamViewModel', () => {
  let service: SupportOrganizationService;
  let vm: SupportTeamViewModel;

  beforeEach(async () => {
    const tssEmpRepo = new TssEmployeeRepositoryMock();
    const teamRepo = new SupportTeamRepositoryMock();
    const hrmRepo = new HrmReadRepositoryMock();
    service = new SupportOrganizationService(tssEmpRepo as any, teamRepo as any, hrmRepo as any);
    const scopeRepo = new MockTeamScopeRepository();
    const routingService = new RoutingService(scopeRepo, teamRepo as any);
    vm = new SupportTeamViewModel(service, routingService, scopeRepo);
  });

  it('should load teams and available employees', async () => {
    await vm.loadData();
    expect(vm.teams.length).toBeGreaterThan(0);
    expect(vm.availableEmployees.length).toBeGreaterThan(0);
    expect(vm.isLoading).toBe(false);
  });

  it('should select team and populate formData', async () => {
    await vm.loadData();
    await vm.selectTeam('team-net-hn');

    expect(vm.selectedTeamId).toBe('team-net-hn');
    expect(vm.selectedTeam).toBeDefined();
    expect(vm.selectedTeam?.teamCode).toBe('TEAM_NET_HN');
    expect(vm.teamMembers.length).toBeGreaterThan(0);
    expect(vm.formData.teamCode).toBe('TEAM_NET_HN');
    expect(vm.formData.primaryLeaderId).toBe('NV002');
    expect(vm.formData).not.toHaveProperty('region');
  });

  it('should prepare form for creating team', () => {
    vm.createNewTeam();

    expect(vm.selectedTeamId).toBeNull();
    expect(vm.selectedTeam).toBeNull();
    expect(vm.isEditing).toBe(true);
    expect(vm.formData.teamCode).toBe('');
    expect(vm.formData.primaryLeaderId).toBe('');
  });

  it('should fail validation when saving team without primary leader', async () => {
    vm.createNewTeam();
    vm.setFormData({
      teamCode: 'TEAM_NEW',
      teamName: 'Đội mới',
      primaryLeaderId: '',
    });

    const result = await vm.saveTeam();
    expect(result).toBe(false);
    expect(vm.primaryLeaderError).toBe('Vui lòng chọn Trưởng nhóm chính.');
  });

  it('should create team successfully when valid', async () => {
    await vm.loadData();
    vm.createNewTeam();
    vm.setFormData({
      teamCode: 'TEAM_DEV_HCM',
      teamName: 'Đội Phát triển HCM',
      status: 'Active',
      primaryLeaderId: 'NV001',
      memberIds: ['NV003'],
    });

    const result = await vm.saveTeam();
    expect(result).toBe(true);
    expect(vm.successMessage).toBe('Tạo mới nhóm hỗ trợ thành công.');
    expect(vm.teams.some((t) => t.teamCode === 'TEAM_DEV_HCM')).toBe(true);
    expect(vm.formData).not.toHaveProperty('region');
    expect(vm.teams.find((t) => t.teamCode === 'TEAM_DEV_HCM')?.region).toBeUndefined();
  });

  it('should deactivate team', async () => {
    await vm.loadData();
    await vm.deactivateTeam('team-net-hn');

    expect(vm.successMessage).toBe('Đã vô hiệu hóa nhóm hỗ trợ.');
    const team = vm.teams.find((t) => t.id === 'team-net-hn');
    expect(team?.status).toBe('Inactive');
  });

  it('should update an existing team successfully', async () => {
    await vm.loadData();
    await vm.selectTeam('team-net-hn');
    vm.isEditing = true;
    vm.setFormData({
      teamName: 'Đội Mạng Hà Nội Đã Cập Nhật',
    });

    const result = await vm.saveTeam();
    expect(result).toBe(true);
    expect(vm.successMessage).toBe('Cập nhật nhóm hỗ trợ thành công.');
    expect(vm.isEditing).toBe(false);
    const updated = vm.teams.find((t) => t.id === 'team-net-hn');
    expect(updated?.teamName).toBe('Đội Mạng Hà Nội Đã Cập Nhật');
  });

  it('should fail validation when teamCode or teamName is empty', async () => {
    vm.createNewTeam();
    vm.setFormData({
      teamCode: '',
      teamName: 'Tên nhóm hợp lệ',
      primaryLeaderId: 'NV001',
    });

    let result = await vm.saveTeam();
    expect(result).toBe(false);
    expect(vm.teamCodeError).toBe('Mã nhóm không được để trống.');

    vm.setFormData({
      teamCode: 'TEAM_CODE',
      teamName: '   ',
      primaryLeaderId: 'NV001',
    });

    result = await vm.saveTeam();
    expect(result).toBe(false);
    expect(vm.teamNameError).toBe('Tên nhóm không được để trống.');
  });

  it('should fail validation when an employee is duplicated across roles', async () => {
    vm.createNewTeam();
    vm.setFormData({
      teamCode: 'TEAM_DUP',
      teamName: 'Nhóm Trùng Vai Trò',
      primaryLeaderId: 'NV001',
      memberIds: ['NV001'],
      backupIds: [],
    });

    let result = await vm.saveTeam();
    expect(result).toBe(false);
    expect(vm.errorMessage).toBe('Thành viên không được gán trùng lặp ở nhiều vai trò khác nhau trong cùng một nhóm.');

    vm.setFormData({
      teamCode: 'TEAM_DUP_2',
      teamName: 'Nhóm Trùng Member và Backup',
      primaryLeaderId: 'NV001',
      memberIds: ['NV002'],
      backupIds: ['NV002'],
    });

    result = await vm.saveTeam();
    expect(result).toBe(false);
    expect(vm.errorMessage).toBe('Thành viên không được gán trùng lặp ở nhiều vai trò khác nhau trong cùng một nhóm.');
  });

  it('filters by status without excluding teams by legacy region', async () => {
    await vm.loadData();

    expect(vm.filteredTeams).toHaveLength(vm.teams.length);
    vm.setStatusFilter('Active');
    expect(vm.filteredTeams.length).toBeGreaterThan(0);
    expect(vm.filteredTeams.every((t) => t.status === 'Active')).toBe(true);

    vm.setStatusFilter('Inactive');
    expect(vm.filteredTeams.length).toBeGreaterThan(0);
    expect(vm.filteredTeams.every((t) => t.status === 'Inactive')).toBe(true);
  });

  it('should sort active teams first before inactive teams', async () => {
    await vm.loadData();
    const filtered = vm.filteredTeams;
    expect(filtered.length).toBeGreaterThan(0);

    const firstInactiveIndex = filtered.findIndex((t) => t.status === 'Inactive');
    if (firstInactiveIndex !== -1) {
      for (let i = 0; i < firstInactiveIndex; i++) {
        expect(filtered[i].status).toBe('Active');
      }
      for (let i = firstInactiveIndex; i < filtered.length; i++) {
        expect(filtered[i].status).toBe('Inactive');
      }
    }
  });

  it('exposes only active teams with a non-empty team code as assignable', async () => {
    await vm.loadData();

    expect(vm.assignableTeams.length).toBeGreaterThan(0);
    expect(vm.assignableTeams.every((team) => team.status === 'Active')).toBe(true);
    expect(vm.assignableTeams.every((team) => team.teamCode.trim().length > 0)).toBe(true);
    expect(vm.assignableTeams.some((team) => team.teamCode === 'TEAM_LEGACY')).toBe(false);
  });

  it('delegates assignment validation to SupportOrganizationService', async () => {
    const validate = jest.spyOn(service, 'validateAssignableTeam');

    const result = await vm.validateAssignableTeam(' team_net_hn ');

    expect(validate).toHaveBeenCalledWith(' team_net_hn ');
    expect(result).toEqual({ isValid: true, teamCode: 'TEAM_NET_HN' });
  });

  it('should handle selecting a non-existent team ID', async () => {
    await vm.loadData();
    await vm.selectTeam('non-existent-team-id');

    expect(vm.selectedTeamId).toBe('non-existent-team-id');
    expect(vm.selectedTeam).toBeNull();
    expect(vm.teamMembers.length).toBe(0);
    expect(vm.isEditing).toBe(false);
    expect(vm.formData.teamCode).toBe('');
    expect(vm.errorMessage).toBe('Không tìm thấy nhóm hỗ trợ');
  });

  it('should call updateTeamScope when saveTeamScope is provided an existing scope id', async () => {
    await vm.loadData();
    await vm.selectTeam('team-north');
    
    const addedScope = await vm.saveTeamScope({
      teamId: 'team-north',
      teamCode: 'TEAM_NORTH_TSS',
      scopeType: 'Project',
      scopeValueKey: 'PRJ_TEST_NEW',
      priority: 10,
      isActive: true,
    });
    expect(addedScope.id).toBeDefined();

    const updatedScope = await vm.saveTeamScope({
      id: addedScope.id,
      teamId: 'team-north',
      teamCode: 'TEAM_NORTH_TSS',
      scopeType: 'Project',
      scopeValueKey: 'PRJ_TEST_UPDATED',
      priority: 5,
      isActive: true,
    });

    expect(updatedScope.id).toBe(addedScope.id);
    expect(updatedScope.scopeValueKey).toBe('PRJ_TEST_UPDATED');
    expect(updatedScope.priority).toBe(5);
  });

  it('refreshes only the capability snapshot without reloading team data', async () => {
    const capabilitySnapshot = {
      capabilities: [],
      employees: [],
      domains: [],
      specializations: [],
      projects: [],
    };
    const capabilityService = {
      getSnapshot: jest.fn().mockResolvedValue(capabilitySnapshot),
    } as any;
    const teamLoad = jest.spyOn(service, 'getAllTeams');
    const viewModel = new SupportTeamViewModel(
      service,
      undefined,
      undefined,
      undefined,
      capabilityService,
    );

    await expect(viewModel.refreshCapabilities()).resolves.toBe(true);

    expect(viewModel.capabilitySnapshot).toBe(capabilitySnapshot);
    expect(teamLoad).not.toHaveBeenCalled();
    expect(viewModel.capabilityErrorMessage).toBeUndefined();
  });

  it('fails closed and preserves membership draft when capability refresh fails', async () => {
    const capabilityService = {
      getSnapshot: jest.fn().mockRejectedValue(new Error('Mất kết nối')),
    } as any;
    const viewModel = new SupportTeamViewModel(
      service,
      undefined,
      undefined,
      undefined,
      capabilityService,
    );
    viewModel.createNewTeam();
    viewModel.setFormData({ memberIds: ['NV001'] });

    await expect(viewModel.refreshCapabilities()).resolves.toBe(false);

    expect(viewModel.formData.memberIds).toEqual(['NV001']);
    expect(viewModel.capabilitySnapshot).toBeUndefined();
    expect(viewModel.capabilityErrorMessage).toBe('Mất kết nối');
  });

  describe('saveTeam validation when assigned members are ineligible', () => {
    it('fails validation when an active member has no capability in the snapshot', async () => {
      const activeEligible = createEmployee();
      const activeWithoutCap = createEmployee({
        id: '102',
        employeeId: 'NV-102',
        displayName: 'Trần Thị Bình',
      });
      vm.availableEmployees = [activeEligible, activeWithoutCap];
      vm.capabilitySnapshot = createSnapshot();

      const createSpy = jest.spyOn(service, 'createSupportTeam');
      const updateSpy = jest.spyOn(service, 'updateSupportTeam');

      vm.createNewTeam();
      vm.setFormData({
        teamCode: 'TEAM_NEW',
        teamName: 'Đội mới',
        primaryLeaderId: 'NV-101',
        memberIds: ['NV-102'],
      });

      const result = await vm.saveTeam();
      expect(result).toBe(false);
      expect(vm.errorMessage).toBe(
        'Không thể lưu nhóm vì các nhân sự sau chưa có năng lực còn hiệu lực: Trần Thị Bình. Vui lòng vào “Ma trận năng lực” để bổ sung hoặc cập nhật năng lực, sau đó lưu lại nhóm.'
      );
      expect(createSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('fails validation when capability is expired', async () => {
      const activeEmp = createEmployee();
      vm.availableEmployees = [activeEmp];
      vm.capabilitySnapshot = createSnapshot({
        effectiveTo: '2020-01-01T00:00:00.000Z',
      });

      const createSpy = jest.spyOn(service, 'createSupportTeam');
      const updateSpy = jest.spyOn(service, 'updateSupportTeam');

      vm.createNewTeam();
      vm.setFormData({
        teamCode: 'TEAM_NEW',
        teamName: 'Đội mới',
        primaryLeaderId: 'NV-101',
      });

      const result = await vm.saveTeam();
      expect(result).toBe(false);
      expect(vm.errorMessage).toBe(
        'Không thể lưu nhóm vì các nhân sự sau chưa có năng lực còn hiệu lực: Nguyễn Văn An. Vui lòng vào “Ma trận năng lực” để bổ sung hoặc cập nhật năng lực, sau đó lưu lại nhóm.'
      );
      expect(createSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('fails validation when capability is in the future', async () => {
      const activeEmp = createEmployee();
      vm.availableEmployees = [activeEmp];
      vm.capabilitySnapshot = createSnapshot({
        effectiveFrom: '2999-01-01T00:00:00.000Z',
      });

      const createSpy = jest.spyOn(service, 'createSupportTeam');
      const updateSpy = jest.spyOn(service, 'updateSupportTeam');

      vm.createNewTeam();
      vm.setFormData({
        teamCode: 'TEAM_NEW',
        teamName: 'Đội mới',
        primaryLeaderId: 'NV-101',
      });

      const result = await vm.saveTeam();
      expect(result).toBe(false);
      expect(vm.errorMessage).toBe(
        'Không thể lưu nhóm vì các nhân sự sau chưa có năng lực còn hiệu lực: Nguyễn Văn An. Vui lòng vào “Ma trận năng lực” để bổ sung hoặc cập nhật năng lực, sau đó lưu lại nhóm.'
      );
      expect(createSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('fails validation when capability is inactive', async () => {
      const activeEmp = createEmployee();
      vm.availableEmployees = [activeEmp];
      vm.capabilitySnapshot = createSnapshot({
        isActive: false,
      });

      const createSpy = jest.spyOn(service, 'createSupportTeam');
      const updateSpy = jest.spyOn(service, 'updateSupportTeam');

      vm.createNewTeam();
      vm.setFormData({
        teamCode: 'TEAM_NEW',
        teamName: 'Đội mới',
        primaryLeaderId: 'NV-101',
      });

      const result = await vm.saveTeam();
      expect(result).toBe(false);
      expect(vm.errorMessage).toBe(
        'Không thể lưu nhóm vì các nhân sự sau chưa có năng lực còn hiệu lực: Nguyễn Văn An. Vui lòng vào “Ma trận năng lực” để bổ sung hoặc cập nhật năng lực, sau đó lưu lại nhóm.'
      );
      expect(createSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('reports inactive personnel with displayName/code and instruction to check status or remove', async () => {
      const activeEligible = createEmployee();
      const inactiveEmp = createEmployee({
        id: '102',
        employeeId: 'NV-102',
        displayName: 'Trần Thị Bình',
        status: 'Inactive',
      });
      vm.availableEmployees = [activeEligible, inactiveEmp];
      vm.capabilitySnapshot = createSnapshot();

      const createSpy = jest.spyOn(service, 'createSupportTeam');
      const updateSpy = jest.spyOn(service, 'updateSupportTeam');

      vm.createNewTeam();
      vm.setFormData({
        teamCode: 'TEAM_NEW',
        teamName: 'Đội mới',
        primaryLeaderId: 'NV-101',
        memberIds: ['NV-102'],
      });

      const result = await vm.saveTeam();
      expect(result).toBe(false);
      expect(vm.errorMessage).toBe(
        'Không thể lưu nhóm vì các nhân sự sau đã ngừng hoạt động: Trần Thị Bình (NV-102). Vui lòng kiểm tra trạng thái nhân sự hoặc xóa khỏi nhóm.'
      );
      expect(createSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('reports missing personnel with employee code and instruction to check or reselect', async () => {
      const activeEligible = createEmployee();
      vm.availableEmployees = [activeEligible];
      vm.capabilitySnapshot = createSnapshot();

      const createSpy = jest.spyOn(service, 'createSupportTeam');
      const updateSpy = jest.spyOn(service, 'updateSupportTeam');

      vm.createNewTeam();
      vm.setFormData({
        teamCode: 'TEAM_NEW',
        teamName: 'Đội mới',
        primaryLeaderId: 'NV-101',
        memberIds: ['NV-999'],
      });

      const result = await vm.saveTeam();
      expect(result).toBe(false);
      expect(vm.errorMessage).toBe(
        'Không thể lưu nhóm vì không tìm thấy nhân sự có mã: NV-999. Vui lòng kiểm tra hoặc chọn lại nhân sự.'
      );
      expect(createSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('validates ineligibility across primary leader, members, and backups', async () => {
      const activeEligible = createEmployee();
      const emp2 = createEmployee({ id: '102', employeeId: 'NV-102', displayName: 'Trần Thị Bình' });
      const emp3 = createEmployee({ id: '103', employeeId: 'NV-103', displayName: 'Lê Văn Cường' });
      const emp4 = createEmployee({ id: '104', employeeId: 'NV-104', displayName: 'Phạm Minh Đức' });
      vm.availableEmployees = [activeEligible, emp2, emp3, emp4];
      vm.capabilitySnapshot = createSnapshot();

      const createSpy = jest.spyOn(service, 'createSupportTeam');

      // Ineligible primary leader
      vm.createNewTeam();
      vm.setFormData({
        teamCode: 'TEAM_NEW',
        teamName: 'Đội mới',
        primaryLeaderId: 'NV-102',
      });
      let result = await vm.saveTeam();
      expect(result).toBe(false);
      expect(vm.errorMessage).toContain('Trần Thị Bình');

      // Ineligible backup member
      vm.createNewTeam();
      vm.setFormData({
        teamCode: 'TEAM_NEW',
        teamName: 'Đội mới',
        primaryLeaderId: 'NV-101',
        backupIds: ['NV-103'],
      });
      result = await vm.saveTeam();
      expect(result).toBe(false);
      expect(vm.errorMessage).toContain('Lê Văn Cường');

      // Ineligible across primary, member, and backup simultaneously
      vm.createNewTeam();
      vm.setFormData({
        teamCode: 'TEAM_NEW',
        teamName: 'Đội mới',
        primaryLeaderId: 'NV-102',
        memberIds: ['NV-103'],
        backupIds: ['NV-104'],
      });
      result = await vm.saveTeam();
      expect(result).toBe(false);
      expect(vm.errorMessage).toBe(
        'Không thể lưu nhóm vì các nhân sự sau chưa có năng lực còn hiệu lực: Trần Thị Bình, Lê Văn Cường, Phạm Minh Đức. Vui lòng vào “Ma trận năng lực” để bổ sung hoặc cập nhật năng lực, sau đó lưu lại nhóm.'
      );
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('reports all groups without omission when reasons are mixed', async () => {
      const activeEligible = createEmployee();
      const inactiveEmp = createEmployee({
        id: '102',
        employeeId: 'NV-102',
        displayName: 'Trần Thị Bình',
        status: 'Inactive',
      });
      const activeWithoutCap = createEmployee({
        id: '103',
        employeeId: 'NV-103',
        displayName: 'Lê Văn Cường',
      });
      vm.availableEmployees = [activeEligible, inactiveEmp, activeWithoutCap];
      vm.capabilitySnapshot = createSnapshot();

      const createSpy = jest.spyOn(service, 'createSupportTeam');
      const updateSpy = jest.spyOn(service, 'updateSupportTeam');

      vm.createNewTeam();
      vm.setFormData({
        teamCode: 'TEAM_NEW',
        teamName: 'Đội mới',
        primaryLeaderId: 'NV-103',
        memberIds: ['NV-102'],
        backupIds: ['NV-999'],
      });

      const result = await vm.saveTeam();
      expect(result).toBe(false);
      expect(vm.errorMessage).toBe(
        'Không thể lưu nhóm vì các nhân sự sau chưa có năng lực còn hiệu lực: Lê Văn Cường. Vui lòng vào “Ma trận năng lực” để bổ sung hoặc cập nhật năng lực, sau đó lưu lại nhóm. Các nhân sự sau đã ngừng hoạt động: Trần Thị Bình (NV-102). Vui lòng kiểm tra trạng thái nhân sự hoặc xóa khỏi nhóm. Không tìm thấy nhân sự có mã: NV-999. Vui lòng kiểm tra hoặc chọn lại nhân sự.'
      );
      expect(createSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('blocks save and reports error when capabilityService is configured but snapshot is unavailable', async () => {
      const mockCapRepo: IEmployeeCapabilityRepository = {
        getSnapshot: jest.fn().mockRejectedValue(new Error('Lỗi kết nối')),
        getByCapabilityKey: jest.fn(),
        create: jest.fn(),
        createMany: jest.fn(),
        update: jest.fn(),
      };
      const capService = new EmployeeCapabilityService(mockCapRepo);
      const vmWithCap = new SupportTeamViewModel(
        service,
        undefined,
        undefined,
        undefined,
        capService,
      );

      const createSpy = jest.spyOn(service, 'createSupportTeam');
      const updateSpy = jest.spyOn(service, 'updateSupportTeam');

      vmWithCap.createNewTeam();
      vmWithCap.setFormData({
        teamCode: 'TEAM_NEW',
        teamName: 'Đội mới',
        primaryLeaderId: 'NV-101',
      });

      const result = await vmWithCap.saveTeam();
      expect(result).toBe(false);
      expect(vmWithCap.errorMessage).toBe(
        'Chưa tải được ma trận năng lực nhân sự. Vui lòng tải lại trước khi lưu nhóm.'
      );
      expect(createSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('blocks save and reports missing person for alias or noncanonical employee keys even if person has qualifying capability', async () => {
      const activeEligible = createEmployee();
      vm.availableEmployees = [activeEligible];
      vm.capabilitySnapshot = createSnapshot();

      const createSpy = jest.spyOn(service, 'createSupportTeam');
      const updateSpy = jest.spyOn(service, 'updateSupportTeam');

      vm.createNewTeam();
      // Case alias 'nv-101' is not canonical 'NV-101'
      vm.setFormData({
        teamCode: 'TEAM_NEW',
        teamName: 'Đội mới',
        primaryLeaderId: 'nv-101',
      });

      const result = await vm.saveTeam();
      expect(result).toBe(false);
      expect(vm.errorMessage).toBe(
        'Không thể lưu nhóm vì không tìm thấy nhân sự có mã: nv-101. Vui lòng kiểm tra hoặc chọn lại nhân sự.'
      );
      expect(vm.errorMessage).not.toContain('Ma trận năng lực');
      expect(vm.errorMessage).not.toContain('chưa có năng lực còn hiệu lực');
      expect(createSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();

      // Numeric id alias '101'
      vm.setFormData({
        primaryLeaderId: '101',
      });

      const resultNumeric = await vm.saveTeam();
      expect(resultNumeric).toBe(false);
      expect(vm.errorMessage).toBe(
        'Không thể lưu nhóm vì không tìm thấy nhân sự có mã: 101. Vui lòng kiểm tra hoặc chọn lại nhân sự.'
      );
      expect(vm.errorMessage).not.toContain('Ma trận năng lực');
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('falls back to employeeId when displayName is blank', async () => {
      const unqualifiedBlankName = createEmployee({
        id: '102',
        employeeId: 'NV-102',
        displayName: '   ',
      });
      const inactiveBlankName = createEmployee({
        id: '103',
        employeeId: 'NV-103',
        displayName: '',
        status: 'Inactive',
      });
      vm.availableEmployees = [unqualifiedBlankName, inactiveBlankName];
      vm.capabilitySnapshot = createSnapshot();

      vm.createNewTeam();
      vm.setFormData({
        teamCode: 'TEAM_BLANK',
        teamName: 'Đội Tên Rỗng',
        primaryLeaderId: 'NV-102',
        memberIds: ['NV-103'],
      });

      const result = await vm.saveTeam();
      expect(result).toBe(false);
      expect(vm.errorMessage).toBe(
        'Không thể lưu nhóm vì các nhân sự sau chưa có năng lực còn hiệu lực: NV-102. Vui lòng vào “Ma trận năng lực” để bổ sung hoặc cập nhật năng lực, sau đó lưu lại nhóm. Các nhân sự sau đã ngừng hoạt động: NV-103. Vui lòng kiểm tra trạng thái nhân sự hoặc xóa khỏi nhóm.'
      );
    });

    it('succeeds when all assigned members have qualifying capabilities in the snapshot', async () => {
      await vm.loadData();
      const validEmployee = vm.availableEmployees.find((e) => e.employeeId === 'NV001');
      expect(validEmployee).toBeDefined();

      vm.capabilitySnapshot = {
        employees: [{ id: 1, title: 'Admin CTIN', employeeCode: 'NV001', isActive: true }],
        domains: [{ id: 1, title: 'Mạng máy tính', isActive: true }],
        specializations: [{ id: 11, code: 'ROUTING', title: 'Routing', domainId: 1, isActive: true }],
        projects: [],
        capabilities: [{
          id: 501,
          capabilityKey: 'EMP:1|SP:ROUTING|RG:Toàn quốc|ROLE:Engineer|PRJ:ALL',
          employeeId: 1,
          employeeTitle: 'Admin CTIN',
          specializationId: 11,
          specializationTitle: 'Routing',
          specializationCode: 'ROUTING',
          domainId: 1,
          domainTitle: 'Mạng máy tính',
          region: 'Toàn quốc',
          maxSupportLevel: 'L2',
          capabilityRole: 'Engineer',
          effectiveFrom: '2026-01-01T00:00:00.000Z',
          isActive: true,
        }],
      };

      const createSpy = jest.spyOn(service, 'createSupportTeam');

      vm.createNewTeam();
      vm.setFormData({
        teamCode: 'TEAM_VALID_TEST',
        teamName: 'Đội Hợp Lệ Test',
        status: 'Active',
        primaryLeaderId: 'NV001',
        memberIds: [],
        backupIds: [],
      });

      const result = await vm.saveTeam();
      expect(result).toBe(true);
      expect(vm.successMessage).toBe('Tạo mới nhóm hỗ trợ thành công.');
      expect(createSpy).toHaveBeenCalled();
    });
  });
});
