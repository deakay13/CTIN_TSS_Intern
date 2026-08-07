import { PermissionAssignment, PermissionSet, PrincipalType } from '../../domain/models';
import { IPermissionAssignmentRepository, IPermissionSetRepository } from '../../repositories/interfaces';
import { AuthorizationService } from '../../services/AuthorizationService';
import { DataScopeConfigValidator } from '../../domain/policies/DataScopeConfigValidator';
import { PERMISSION_ACTION_CODES } from '../../constants';
import type { IAdmActionAuthorizer } from '../../services/AdmAccessService';

export class PermissionAssignmentViewModel {
  public assignments: PermissionAssignment[] = [];
  public permissionSets: PermissionSet[] = [];
  public isLoading: boolean = false;
  public errorMessage: string | null = null;
  public successMessage: string | null = null;
  public isCreateDialogOpen: boolean = false;
  public editingAssignment: PermissionAssignment | null = null;
  public prefillPrincipalKey?: string;
  public prefillPermissionSetCode?: string;

  constructor(
    private readonly assignmentRepo: IPermissionAssignmentRepository,
    private readonly setRepo: IPermissionSetRepository,
    private readonly authService: AuthorizationService,
    private readonly authorizer?: IAdmActionAuthorizer,
  ) {}

  public async loadData(): Promise<void> {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES);
    this.isLoading = true;
    this.errorMessage = null;
    try {
      const [assignments, sets] = await Promise.all([
        this.assignmentRepo.getAllAssignments(),
        this.setRepo.getPermissionSets(),
      ]);
      this.assignments = assignments;
      this.permissionSets = sets;
    } catch (err: any) {
      this.errorMessage = err?.message || 'Không thể tải danh sách gán phân quyền';
    } finally {
      this.isLoading = false;
    }
  }
  public async loadPermissionSetsOnly(): Promise<void> {
    this.isLoading = true;
    this.errorMessage = null;
    try {
      this.permissionSets = await this.setRepo.getPermissionSets();
    } catch (err: any) {
      this.errorMessage = err?.message || 'Không thể tải danh sách tập quyền';
    } finally {
      this.isLoading = false;
    }
  }

  public openCreateDialog(principalKey?: string, permissionSetCode?: string): void {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES);
    this.editingAssignment = null;
    this.prefillPrincipalKey = principalKey;
    this.prefillPermissionSetCode = permissionSetCode;
    this.isCreateDialogOpen = true;
    this.errorMessage = null;
    this.successMessage = null;
  }

  public openEditDialog(assignment: PermissionAssignment): void {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES);
    this.editingAssignment = assignment;
    this.isCreateDialogOpen = true;
    this.errorMessage = null;
    this.successMessage = null;
  }

  public closeCreateDialog(): void {
    this.isCreateDialogOpen = false;
    this.editingAssignment = null;
  }

  public clearMessages(): void {
    this.errorMessage = null;
    this.successMessage = null;
  }

  public async createAssignment(params: {
    principalKey: string;
    principalType: PrincipalType;
    permissionSetId: number | string;
    permissionSetCode: string;
    dataScopeJson?: string;
  }): Promise<boolean> {
    this.isLoading = true;
    this.errorMessage = null;
    this.successMessage = null;

    try {
      this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES);
      const rawScope = params.dataScopeJson || '{"scopeType":"All"}';
      const validation = DataScopeConfigValidator.parse(rawScope);
      if (!validation.isValid) {
        throw new Error((validation as { issue: { message: string } }).issue.message);
      }

      const newAssignment = await this.assignmentRepo.createAssignment({
        principalKey: params.principalKey,
        principalType: params.principalType,
        permissionSetId: params.permissionSetId,
        permissionSetCode: params.permissionSetCode,
        dataScopeJson: JSON.stringify(validation.config),
        isActive: true,
      });

      this.assignments = [newAssignment, ...this.assignments];
      this.successMessage = `Đã tạo gán quyền thành công cho đối tượng ${params.principalKey}`;
      this.isCreateDialogOpen = false;
      return true;
    } catch (err: any) {
      this.errorMessage = err?.message || 'Không thể tạo gán quyền mới';
      return false;
    } finally {
      this.isLoading = false;
    }
  }

  public async updateAssignment(params: {
    id: number | string;
    permissionSetId: number | string;
    permissionSetCode: string;
    dataScopeJson?: string;
  }): Promise<boolean> {
    this.isLoading = true;
    this.errorMessage = null;
    this.successMessage = null;

    try {
      this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES);
      const rawScope = params.dataScopeJson || '{"scopeType":"All"}';
      const validation = DataScopeConfigValidator.parse(rawScope);
      if (!validation.isValid) {
        throw new Error((validation as { issue: { message: string } }).issue.message);
      }

      const updated = await this.assignmentRepo.updateAssignment(params.id, {
        permissionSetId: params.permissionSetId,
        permissionSetCode: params.permissionSetCode,
        dataScopeJson: JSON.stringify(validation.config),
      });

      this.assignments = this.assignments.map((a) =>
        String(a.id) === String(params.id) ? { ...a, ...updated } : a
      );
      this.successMessage = `Đã cập nhật bản ghi gán quyền thành công`;
      this.isCreateDialogOpen = false;
      this.editingAssignment = null;
      return true;
    } catch (err: any) {
      this.errorMessage = err?.message || 'Không thể cập nhật bản ghi gán quyền';
      return false;
    } finally {
      this.isLoading = false;
    }
  }

  public async deactivateAssignment(id: number | string): Promise<boolean> {
    this.isLoading = true;
    this.errorMessage = null;
    this.successMessage = null;

    try {
      this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES);
      await this.authService.deactivateAssignment(id);
      this.assignments = this.assignments.map((a) =>
        String(a.id) === String(id) ? { ...a, isActive: false } : a
      );
      this.successMessage = 'Đã hủy kích hoạt bản ghi gán quyền thành công';
      return true;
    } catch (err: any) {
      this.errorMessage = err?.message || 'Không thể hủy kích hoạt bản ghi gán quyền';
      return false;
    } finally {
      this.isLoading = false;
    }
  }
}
