import { SupportOrganizationService } from '../../services/SupportOrganizationService';
import { ITssEmployee, IHrmEmployeeSnapshot } from '../../domain/models';
import type { ITssEmployeeSynchronizationResult } from '../../domain/models/TssEmployeeSynchronization';
import type { PermissionAssignment } from '../../../supportAccess/domain/models';
import { TssRole } from '../../constants';
import { toSupportDataAccessMessage } from '@features/supportCore';

export class TssEmployeeViewModel {
  public employees: ITssEmployee[] = [];
  public searchQuery: string = '';
  public statusFilter: string = 'ALL';
  public isSyncPanelOpen: boolean = false;
  public hrmSearchQuery: string = '';
  public hrmResults: IHrmEmployeeSnapshot[] = [];
  public isSearchingHrm: boolean = false;
  public hrmSearchError: string | undefined = undefined;
  public isAllocating: boolean = false;
  public allocatingEmployeeId: string | null = null;
  public isLoading: boolean = false;
  public isSynchronizing: boolean = false;
  public synchronizationResult: ITssEmployeeSynchronizationResult | undefined = undefined;
  public synchronizationError: string | undefined = undefined;
  public togglingEmployeeId: string | null = null;
  public errorMessage: string | undefined = undefined;

  constructor(private service: SupportOrganizationService) {}


  public async loadEmployees(): Promise<void> {
    this.isLoading = true;
    this.errorMessage = undefined;
    try {
      this.employees = await this.service.getAllTssEmployees();
      console.log(
        '[TSS_ROLE_DEBUG] TssEmployeeViewModel.loadEmployees completed:',
        JSON.stringify(
          this.employees.map((e) => ({
            id: e.id,
            employeeId: e.employeeId,
            displayName: e.displayName,
            tssRole: e.tssRole,
            status: e.status,
          })),
          null,
          2
        )
      );
    } catch (error) {
      this.errorMessage = toSupportDataAccessMessage(error, 'Không thể tải danh sách Nhân sự TSS.', 'Nhân sự TSS');
    } finally {
      this.isLoading = false;
    }
  }

  public setSearchQuery(query: string): void {
    this.searchQuery = query;
  }


  public setStatusFilter(status: string): void {
    this.statusFilter = status;
  }

  public openSyncPanel(): void {
    this.isSyncPanelOpen = true;
  }

  public closeSyncPanel(): void {
    this.isSyncPanelOpen = false;
    this.hrmSearchQuery = '';
    this.hrmResults = [];
  }

  public async searchHrm(query: string): Promise<void> {
    this.isSearchingHrm = true;
    this.hrmSearchQuery = query;
    this.errorMessage = undefined;
    this.hrmSearchError = undefined;
    try {
      const results = await this.service.searchHrmEmployees(query);
      this.hrmResults = results.filter(
        emp => emp.employmentStatus === 'Active' || emp.employmentStatus === 'Probation'
      );
    } catch (error) {
      this.hrmSearchError = toSupportDataAccessMessage(error, 'Không thể tìm kiếm nhân sự HRM.', 'Nhân sự TSS');
    } finally {
      this.isSearchingHrm = false;
    }
  }

  public async allocateHrmEmployee(employeeId: string, tssRole: TssRole): Promise<void> {
    this.isAllocating = true;
    this.allocatingEmployeeId = employeeId;
    console.log(
      '[TssEmployeeViewModel] allocateHrmEmployee:START',
      JSON.stringify({
        timestamp: new Date().toISOString(),
        employeeId,
        tssRole,
      })
    );
    this.errorMessage = undefined;
    let capturedError: string | undefined = undefined;

    try {
      await this.service.allocateEmployee(employeeId, tssRole);
      await this.loadEmployees();
    } catch (error) {
      capturedError = toSupportDataAccessMessage(error, 'Không thể phân bổ Nhân sự TSS.', 'Nhân sự TSS');
      this.errorMessage = capturedError;
      console.error(
        '[TssEmployeeViewModel] allocateHrmEmployee:ERROR',
        JSON.stringify({
          timestamp: new Date().toISOString(),
          employeeId,
          errorMessage: this.errorMessage,
        })
      );
    } finally {
      if (capturedError) {
        this.errorMessage = capturedError;
      }
      console.log(
        '[TssEmployeeViewModel] allocateHrmEmployee:END',
        JSON.stringify({
          timestamp: new Date().toISOString(),
          employeeId,
          errorMessage: this.errorMessage,
        })
      );
      this.isAllocating = false;
      this.allocatingEmployeeId = null;
    }
  }

  public async updateEmployeeRole(employeeId: string, tssRole: TssRole): Promise<void> {
    return this.allocateHrmEmployee(employeeId, tssRole);
  }

  public bulkAllocationProgress: { current: number; total: number } | null = null;

  public async bulkAllocateHrmEmployees(
    employeeIds: string[],
    tssRole: TssRole,
    onProgress?: (employeeId: string, current: number, total: number) => void
  ): Promise<{ successCount: number; failCount: number }> {
    this.isAllocating = true;
    const total = employeeIds.length;
    this.bulkAllocationProgress = { current: 0, total };
    this.errorMessage = undefined;
    let lastError: string | undefined = undefined;

    console.log(
      '[TssEmployeeViewModel] bulkAllocateHrmEmployees:START',
      JSON.stringify({
        timestamp: new Date().toISOString(),
        total,
        tssRole,
        employeeIds,
      })
    );

    let successCount = 0;
    let failCount = 0;

    try {
      for (let i = 0; i < employeeIds.length; i++) {
        const empId = employeeIds[i];
        this.allocatingEmployeeId = empId;
        this.bulkAllocationProgress = { current: i + 1, total };

        if (onProgress) {
          onProgress(empId, i + 1, total);
        }

        try {
          await this.service.allocateEmployee(empId, tssRole);
          successCount++;
        } catch (err) {
          failCount++;
          lastError = toSupportDataAccessMessage(err, 'Không thể phân bổ Nhân sự TSS.', 'Nhân sự TSS');
          this.errorMessage = lastError;
          console.error(
            '[TssEmployeeViewModel] bulkAllocateHrmEmployees:ITEM_ERROR',
            JSON.stringify({
              timestamp: new Date().toISOString(),
              employeeId: empId,
              error: lastError,
            })
          );
        }
      }

      await this.loadEmployees();
      if (lastError) {
        this.errorMessage = lastError;
      }
    } catch (error) {
      lastError = toSupportDataAccessMessage(error, 'Không thể phân bổ Nhân sự TSS.', 'Nhân sự TSS');
      this.errorMessage = lastError;
    } finally {
      if (lastError) {
        this.errorMessage = lastError;
      }
      console.log(
        '[TssEmployeeViewModel] bulkAllocateHrmEmployees:END',
        JSON.stringify({
          timestamp: new Date().toISOString(),
          successCount,
          failCount,
          errorMessage: this.errorMessage,
        })
      );
      this.isAllocating = false;
      this.allocatingEmployeeId = null;
      this.bulkAllocationProgress = null;
    }

    return { successCount, failCount };
  }

  public async synchronizeTssEmployees(): Promise<void> {
    if (this.isSynchronizing) return;

    this.isSynchronizing = true;
    this.synchronizationResult = undefined;
    this.synchronizationError = undefined;
    try {
      this.synchronizationResult = await this.service.synchronizeTssEmployees();
      console.log('[DEBUG_SYNC_RESULT]', JSON.stringify(this.synchronizationResult, null, 2));
      await this.loadEmployees();
    } catch (error) {
      this.synchronizationError = toSupportDataAccessMessage(error, 'Không thể đồng bộ Nhân sự TSS.', 'Nhân sự TSS');
    } finally {
      this.isSynchronizing = false;
    }
  }

  public clearSynchronizationFeedback(): void {
    this.synchronizationResult = undefined;
    this.synchronizationError = undefined;
  }

  public async toggleEmployeeStatus(employeeId: string): Promise<void> {
    this.togglingEmployeeId = employeeId;
    console.log(
      '[TssEmployeeViewModel] toggleEmployeeStatus:START',
      JSON.stringify({
        timestamp: new Date().toISOString(),
        employeeId,
        togglingEmployeeId: this.togglingEmployeeId,
      })
    );

    this.errorMessage = undefined;
    const emp = this.employees.find((e) => e.id === employeeId || e.employeeId === employeeId);
    if (!emp) {
      this.togglingEmployeeId = null;
      console.warn(
        '[TssEmployeeViewModel] toggleEmployeeStatus:NOT_FOUND',
        JSON.stringify({
          timestamp: new Date().toISOString(),
          employeeId,
        })
      );
      return;
    }

    const nextStatus = emp.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await this.service.updateEmployeeStatus(emp.id || emp.employeeId, nextStatus);
      await this.loadEmployees();
    } catch (error) {
      this.errorMessage = toSupportDataAccessMessage(error, 'Không thể cập nhật Nhân sự TSS.', 'Nhân sự TSS');
      console.error(
        '[TssEmployeeViewModel] toggleEmployeeStatus:ERROR',
        JSON.stringify({
          timestamp: new Date().toISOString(),
          employeeId,
          errorMessage: this.errorMessage,
        })
      );
    } finally {
      console.log(
        '[TssEmployeeViewModel] toggleEmployeeStatus:END',
        JSON.stringify({
          timestamp: new Date().toISOString(),
          employeeId,
          errorMessage: this.errorMessage,
        })
      );
      this.togglingEmployeeId = null;
    }
  }

  public get filteredEmployees(): ITssEmployee[] {
    return this.employees.filter((emp) => {
      if (this.searchQuery && this.searchQuery.trim() !== '') {
        const q = this.searchQuery.trim().toLowerCase();
        const nameMatch = (emp.displayName || '').toLowerCase().includes(q);
        const emailMatch = (emp.email || '').toLowerCase().includes(q);
        const codeMatch = (emp.employeeId || '').toLowerCase().includes(q);
        const jobMatch = (emp.jobTitle || '').toLowerCase().includes(q);
        const deptMatch = (emp.departmentName || '').toLowerCase().includes(q);
        if (!nameMatch && !emailMatch && !codeMatch && !jobMatch && !deptMatch) {
          return false;
        }
      }


      if (this.statusFilter && this.statusFilter !== 'ALL') {
        if (emp.status !== this.statusFilter) {
          return false;
        }
      }

      return true;
    });
  }
}
