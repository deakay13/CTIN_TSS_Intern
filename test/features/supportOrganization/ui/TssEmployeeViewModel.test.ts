import { TssEmployeeViewModel } from '../../../../src/features/supportOrganization/ui/viewModels/TssEmployeeViewModel';
import { SupportOrganizationService } from '../../../../src/features/supportOrganization/services/SupportOrganizationService';
import { TssEmployeeRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/TssEmployeeRepositoryMock';
import { SupportTeamRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/SupportTeamRepositoryMock';
import { HrmReadRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/HrmReadRepositoryMock';
import { TSS_ROLES } from '../../../../src/features/supportOrganization/constants';

describe('TssEmployeeViewModel', () => {
  let service: SupportOrganizationService;
  let vm: TssEmployeeViewModel;

  beforeEach(() => {
    const tssEmpRepo = new TssEmployeeRepositoryMock();
    const teamRepo = new SupportTeamRepositoryMock();
    const hrmRepo = new HrmReadRepositoryMock();
    service = new SupportOrganizationService(tssEmpRepo as any, teamRepo as any, hrmRepo as any);
    vm = new TssEmployeeViewModel(service);
  });

  it('should load employees from service', async () => {
    await vm.loadEmployees();
    expect(vm.employees.length).toBeGreaterThan(0);
    expect(vm.isLoading).toBe(false);
    expect(vm.errorMessage).toBeUndefined();
  });

  it('should filter employees by searchQuery, roleFilter, and statusFilter', async () => {
    await vm.loadEmployees();

    // Query search
    vm.setSearchQuery('Trần');
    expect(vm.filteredEmployees.every((e) => e.displayName.includes('Trần'))).toBe(true);

    // Role filter
    vm.setSearchQuery('');
    vm.setRoleFilter(TSS_ROLES.SYSTEM_ADMIN);
    expect(vm.filteredEmployees.every((e) => e.tssRole === TSS_ROLES.SYSTEM_ADMIN)).toBe(true);

    // Status filter
    vm.setRoleFilter('ALL');
    vm.setStatusFilter('Active');
    expect(vm.filteredEmployees.every((e) => e.status === 'Active')).toBe(true);
  });

  it('should open and close sync panel', () => {
    expect(vm.isSyncPanelOpen).toBe(false);
    vm.openSyncPanel();
    expect(vm.isSyncPanelOpen).toBe(true);

    vm.closeSyncPanel();
    expect(vm.isSyncPanelOpen).toBe(false);
    expect(vm.hrmSearchQuery).toBe('');
    expect(vm.hrmResults).toEqual([]);
  });

  it('should search HRM employees', async () => {
    await vm.searchHrm('NV001');
    expect(vm.hrmResults).toHaveLength(1);
    expect(vm.hrmResults[0].employeeId).toBe('NV001');
  });

  it('should allocate employee from HRM into TSS', async () => {
    await vm.loadEmployees();
    const initialCount = vm.employees.length;

    await vm.allocateHrmEmployee('NV004', TSS_ROLES.SUPPORT_AGENT);
    expect(vm.errorMessage).toBeUndefined();
    expect(vm.employees.length).toBe(initialCount + 1);
    expect(vm.employees.some((e) => e.employeeId === 'NV004')).toBe(true);
  });

  it('should update employee role using updateEmployeeRole', async () => {
    await vm.loadEmployees();

    await vm.updateEmployeeRole('NV001', TSS_ROLES.COORDINATOR);
    expect(vm.errorMessage).toBeUndefined();
    const updated = vm.employees.find((e) => e.employeeId === 'NV001');
    expect(updated?.tssRole).toBe(TSS_ROLES.COORDINATOR);
  });

  it('should bulk allocate multiple HRM employees into TSS and track progress', async () => {
    await vm.loadEmployees();
    const initialCount = vm.employees.length;

    expect(vm.bulkAllocationProgress).toBeNull();
    const result = await vm.bulkAllocateHrmEmployees(['NV004', 'NV005'], TSS_ROLES.SUPPORT_AGENT);

    expect(result.successCount).toBe(2);
    expect(result.failCount).toBe(0);
    expect(vm.bulkAllocationProgress).toBeNull();
    expect(vm.employees.length).toBe(initialCount + 2);
    expect(vm.employees.some((e) => e.employeeId === 'NV004')).toBe(true);
    expect(vm.employees.some((e) => e.employeeId === 'NV005')).toBe(true);
  });

  it('should toggle employee status and capture error when safety check fails', async () => {
    await vm.loadEmployees();

    // NV003 is a Member, can deactivate
    await vm.toggleEmployeeStatus('tss-emp-3');
    const emp3 = vm.employees.find((e) => e.id === 'tss-emp-3');
    expect(emp3?.status).toBe('Inactive');

    // NV002 is PrimaryLeader of active team, should fail to deactivate
    await vm.toggleEmployeeStatus('tss-emp-2');
    expect(vm.errorMessage).toContain('Trưởng nhóm chính');
  });

  it('should set togglingEmployeeId during toggleEmployeeStatus and reset to null after completion', async () => {
    let togglingIdDuringCall: string | null = null;
    let testVm: TssEmployeeViewModel;
    const mockService = {
      getAllTssEmployees: jest.fn().mockResolvedValue([
        { id: 'emp-1', employeeId: 'EMP001', displayName: 'Test User', status: 'Active', tssRole: 'SupportAgent' },
      ]),
      updateEmployeeStatus: jest.fn().mockImplementation(async () => {
        togglingIdDuringCall = testVm.togglingEmployeeId;
      }),
    } as any;

    testVm = new TssEmployeeViewModel(mockService);
    await testVm.loadEmployees();

    expect(testVm.togglingEmployeeId).toBeNull();
    const togglePromise = testVm.toggleEmployeeStatus('emp-1');
    await togglePromise;

    expect(togglingIdDuringCall).toBe('emp-1');
    expect(testVm.togglingEmployeeId).toBeNull();
    expect(mockService.updateEmployeeStatus).toHaveBeenCalledWith('emp-1', 'Inactive');
  });
});

