import { PermissionAssignment, PermissionSet, PrincipalType } from '../../domain/models';
import { IPermissionAssignmentRepository, IPermissionSetRepository } from '../../repositories/interfaces';
import { AuthorizationService } from '../../services/AuthorizationService';
import { DataScopeConfigValidator } from '../../domain/policies/DataScopeConfigValidator';
import {
  PERMISSION_ASSIGNMENT_DUPLICATE_MESSAGE,
  PermissionAssignmentDuplicatePolicy,
} from '../../domain/policies/PermissionAssignmentDuplicatePolicy';
import { PERMISSION_ACTION_CODES } from '../../constants';
import type { IAdmActionAuthorizer } from '../../services/AdmAccessService';
import { toSupportDataAccessMessage } from '@features/supportCore';

export interface ICreatePermissionAssignmentParams {
  principalKey: string;
  principalType: PrincipalType;
  permissionSetId: number | string;
  permissionSetCode: string;
  dataScopeJson?: string;
}

export interface IBulkPermissionAssignmentFailure {
  principalKey: string;
  message: string;
}

export interface IBulkPermissionAssignmentResult {
  totalCount: number;
  createdCount: number;
  reactivatedCount: number;
  skippedCount: number;
  failures: IBulkPermissionAssignmentFailure[];
}

type AssignmentCreateOutcome = 'created' | 'reactivated';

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
  private isCreateInFlight: boolean = false;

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
      this.errorMessage = toSupportDataAccessMessage(
        err,
        'Không thể tải danh sách gán phân quyền',
        'Ma trận phân quyền',
      );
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
      this.errorMessage = toSupportDataAccessMessage(
        err,
        'Không thể tải danh sách tập quyền',
        'Ma trận phân quyền',
      );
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

  public async createAssignment(params: ICreatePermissionAssignmentParams): Promise<boolean> {
    if (this.isCreateInFlight) return false;
    this.isCreateInFlight = true;
    this.isLoading = true;
    this.errorMessage = null;
    this.successMessage = null;

    try {
      this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES);
      const principalKey = params.principalKey.trim();
      const outcome = await this.createAssignmentRecord({ ...params, principalKey });
      if (outcome === 'reactivated') {
        this.successMessage = `Đã kích hoạt lại gán quyền cho đối tượng ${principalKey}`;
        this.isCreateDialogOpen = false;
        return true;
      }
      this.successMessage = `Đã tạo gán quyền thành công cho đối tượng ${principalKey}`;
      this.isCreateDialogOpen = false;
      return true;
    } catch (err: any) {
      this.errorMessage = toSupportDataAccessMessage(err, 'Không thể tạo gán quyền mới', 'Ma trận phân quyền');
      return false;
    } finally {
      this.isCreateInFlight = false;
      this.isLoading = false;
    }
  }

  public async createAssignments(
    principalKeys: readonly string[],
    params: Omit<ICreatePermissionAssignmentParams, 'principalKey'>,
  ): Promise<IBulkPermissionAssignmentResult> {
    const normalizedKeys = principalKeys.reduce<string[]>((keys, value) => {
      const key = (value || '').trim();
      if (!key || keys.some((existing) => existing.toLowerCase() === key.toLowerCase())) return keys;
      return [...keys, key];
    }, []);
    const result: IBulkPermissionAssignmentResult = {
      totalCount: normalizedKeys.length,
      createdCount: 0,
      reactivatedCount: 0,
      skippedCount: 0,
      failures: [],
    };

    if (this.isCreateInFlight) return result;
    this.isCreateInFlight = true;
    this.isLoading = true;
    this.errorMessage = null;
    this.successMessage = null;

    try {
      this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES);
      if (normalizedKeys.length === 0) {
        throw new Error('Vui lòng chọn ít nhất một nhân sự.');
      }

      const activeAssignments = await this.assignmentRepo.getAssignmentsByPrincipals(normalizedKeys);
      for (const principalKey of normalizedKeys) {
        try {
          const outcome = await this.createAssignmentRecord(
            { ...params, principalKey },
            activeAssignments,
          );
          if (outcome === 'created') result.createdCount += 1;
          if (outcome === 'reactivated') result.reactivatedCount += 1;
        } catch (err: any) {
          const message = toSupportDataAccessMessage(err, 'Không thể tạo gán quyền mới', 'Ma trận phân quyền');
          if (message === PERMISSION_ASSIGNMENT_DUPLICATE_MESSAGE) {
            result.skippedCount += 1;
          } else {
            result.failures.push({ principalKey, message });
          }
        }
      }

      const successCount = result.createdCount + result.reactivatedCount;
      const summary = this.formatBulkResultMessage(result);
      if (successCount > 0) {
        this.successMessage = summary;
        this.isCreateDialogOpen = false;
      } else {
        this.errorMessage = summary;
      }
      return result;
    } catch (err: any) {
      this.errorMessage = toSupportDataAccessMessage(err, 'Không thể tạo gán quyền mới', 'Ma trận phân quyền');
      return result;
    } finally {
      this.isCreateInFlight = false;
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

      const dataScopeJson = JSON.stringify(validation.config);
      const currentAssignment = this.assignments.find(
        (assignment) => String(assignment.id) === String(params.id)
      );
      if (currentAssignment?.isActive) {
        const activeAssignments = await this.assignmentRepo.getAssignmentsByPrincipals([
          currentAssignment.principalKey,
        ]);
        if (PermissionAssignmentDuplicatePolicy.findActiveDuplicate(activeAssignments, {
          principalKey: currentAssignment.principalKey,
          principalType: currentAssignment.principalType,
          permissionSetId: params.permissionSetId,
          dataScopeJson,
        }, params.id)) {
          throw new Error(PERMISSION_ASSIGNMENT_DUPLICATE_MESSAGE);
        }
      }

      const updated = await this.assignmentRepo.updateAssignment(params.id, {
        permissionSetId: params.permissionSetId,
        permissionSetCode: params.permissionSetCode,
        dataScopeJson,
      });

      this.assignments = this.assignments.map((a) =>
        String(a.id) === String(params.id) ? { ...a, ...updated } : a
      );
      this.successMessage = `Đã cập nhật bản ghi gán quyền thành công`;
      this.isCreateDialogOpen = false;
      this.editingAssignment = null;
      return true;
    } catch (err: any) {
      this.errorMessage = toSupportDataAccessMessage(
        err,
        'Không thể cập nhật bản ghi gán quyền',
        'Ma trận phân quyền',
      );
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
      this.errorMessage = toSupportDataAccessMessage(
        err,
        'Không thể hủy kích hoạt bản ghi gán quyền',
        'Ma trận phân quyền',
      );
      return false;
    } finally {
      this.isLoading = false;
    }
  }

  private async createAssignmentRecord(
    params: ICreatePermissionAssignmentParams,
    prefetchedActiveAssignments?: PermissionAssignment[],
  ): Promise<AssignmentCreateOutcome> {
    const rawScope = params.dataScopeJson || '{"scopeType":"All"}';
    const validation = DataScopeConfigValidator.parse(rawScope);
    if (!validation.isValid) {
      throw new Error((validation as { issue: { message: string } }).issue.message);
    }

    const principalKey = params.principalKey.trim();
    const dataScopeJson = JSON.stringify(validation.config);
    const activeAssignments = prefetchedActiveAssignments ||
      await this.assignmentRepo.getAssignmentsByPrincipals([principalKey]);
    const candidate = {
      principalKey,
      principalType: params.principalType,
      permissionSetId: params.permissionSetId,
      dataScopeJson,
    };
    if (PermissionAssignmentDuplicatePolicy.findActiveDuplicate(activeAssignments, candidate)) {
      throw new Error(PERMISSION_ASSIGNMENT_DUPLICATE_MESSAGE);
    }

    const inactiveDuplicate = PermissionAssignmentDuplicatePolicy.findInactiveDuplicate(this.assignments, candidate);
    if (inactiveDuplicate) {
      const reactivated = await this.assignmentRepo.updateAssignment(inactiveDuplicate.id, {
        permissionSetId: params.permissionSetId,
        permissionSetCode: params.permissionSetCode,
        dataScopeJson,
        isActive: true,
      });
      this.assignments = this.assignments.map((assignment) =>
        String(assignment.id) === String(inactiveDuplicate.id) ? { ...assignment, ...reactivated } : assignment
      );
      activeAssignments.push(reactivated);
      return 'reactivated';
    }

    const newAssignment = await this.assignmentRepo.createAssignment({
      principalKey,
      principalType: params.principalType,
      permissionSetId: params.permissionSetId,
      permissionSetCode: params.permissionSetCode,
      dataScopeJson,
      isActive: true,
    });
    this.assignments = [newAssignment, ...this.assignments];
    activeAssignments.push(newAssignment);
    return 'created';
  }

  private formatBulkResultMessage(result: IBulkPermissionAssignmentResult): string {
    const successCount = result.createdCount + result.reactivatedCount;
    return `Đã xử lý ${result.totalCount} người: ${successCount} thành công, ${result.skippedCount} đã tồn tại, ${result.failures.length} lỗi.`;
  }
}
