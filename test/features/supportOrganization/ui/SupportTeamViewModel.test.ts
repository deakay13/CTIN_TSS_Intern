import { SupportTeamViewModel } from '../../../../src/features/supportOrganization/ui/viewModels/SupportTeamViewModel';
import { SupportOrganizationService } from '../../../../src/features/supportOrganization/services/SupportOrganizationService';
import { TssEmployeeRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/TssEmployeeRepositoryMock';
import { SupportTeamRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/SupportTeamRepositoryMock';
import { HrmReadRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/HrmReadRepositoryMock';
import { TEAM_REGIONS, TEAM_MEMBER_ROLES } from '../../../../src/features/supportOrganization/constants';
import { MockTeamScopeRepository } from '../../../../src/features/supportOrganization/repositories/MockTeamScopeRepository';
import { RoutingService } from '../../../../src/features/supportOrganization/services/RoutingService';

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
      region: TEAM_REGIONS.SOUTH,
      status: 'Active',
      primaryLeaderId: 'NV001',
      memberIds: ['NV003'],
    });

    const result = await vm.saveTeam();
    expect(result).toBe(true);
    expect(vm.successMessage).toBe('Tạo mới nhóm hỗ trợ thành công.');
    expect(vm.teams.some((t) => t.teamCode === 'TEAM_DEV_HCM')).toBe(true);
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

  it('should filter teams correctly by region and status', async () => {
    await vm.loadData();

    vm.setRegionFilter(TEAM_REGIONS.NORTH);
    expect(vm.filteredTeams.length).toBeGreaterThan(0);
    expect(vm.filteredTeams.every((t) => t.region === TEAM_REGIONS.NORTH || t.region === TEAM_REGIONS.ALL)).toBe(true);

    vm.setRegionFilter('ALL');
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
});
