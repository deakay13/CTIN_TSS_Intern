import { SupportOrganizationService } from '../../services/SupportOrganizationService';
import { ITssEmployee, IHrmEmployeeSnapshot } from '../../domain/models';
import { TssRole } from '../../constants';

export class TssEmployeeViewModel {
  public employees: ITssEmployee[] = [];
  public searchQuery: string = '';
  public roleFilter: string = 'ALL';
  public statusFilter: string = 'ALL';
  public isSyncPanelOpen: boolean = false;
  public hrmSearchQuery: string = '';
  public hrmResults: IHrmEmployeeSnapshot[] = [];
  public isSearchingHrm: boolean = false;
  public isAllocating: boolean = false;
  public isLoading: boolean = false;
  public errorMessage: string | undefined = undefined;

  constructor(private service: SupportOrganizationService) {}

  public async loadEmployees(): Promise<void> {
    this.isLoading = true;
    this.errorMessage = undefined;
    try {
      this.employees = await this.service.getAllTssEmployees();
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : String(error);
    } finally {
      this.isLoading = false;
    }
  }

  public setSearchQuery(query: string): void {
    this.searchQuery = query;
  }

  public setRoleFilter(role: string): void {
    this.roleFilter = role;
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
    try {
      this.hrmResults = await this.service.searchHrmEmployees(query);
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : String(error);
    } finally {
      this.isSearchingHrm = false;
    }
  }

  public async allocateHrmEmployee(employeeId: string, tssRole: TssRole): Promise<void> {
    this.isAllocating = true;
    this.errorMessage = undefined;
    try {
      await this.service.allocateEmployee(employeeId, tssRole);
      await this.loadEmployees();
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : String(error);
    } finally {
      this.isAllocating = false;
    }
  }

  public async toggleEmployeeStatus(employeeId: string): Promise<void> {
    this.errorMessage = undefined;
    const emp = this.employees.find((e) => e.id === employeeId || e.employeeId === employeeId);
    if (!emp) return;

    const nextStatus = emp.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await this.service.updateEmployeeStatus(emp.id || emp.employeeId, nextStatus);
      await this.loadEmployees();
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : String(error);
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

      if (this.roleFilter && this.roleFilter !== 'ALL') {
        if (emp.tssRole !== this.roleFilter) {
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
