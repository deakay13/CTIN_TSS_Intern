import type { PermissionAssignment } from '../models';
import { DataScopeConfigValidator } from './DataScopeConfigValidator';

type AssignmentIdentity = Pick<
  PermissionAssignment,
  'principalKey' | 'principalType' | 'permissionSetId' | 'dataScopeJson'
>;

export const PERMISSION_ASSIGNMENT_DUPLICATE_MESSAGE =
  'Bản ghi gán quyền này đã tồn tại và đang hoạt động.';

export class PermissionAssignmentDuplicatePolicy {
  public static findActiveDuplicate(
    assignments: readonly PermissionAssignment[],
    candidate: AssignmentIdentity,
    excludeId?: number | string
  ): PermissionAssignment | undefined {
    return this.findDuplicateByState(assignments, candidate, true, excludeId);
  }

  public static findInactiveDuplicate(
    assignments: readonly PermissionAssignment[],
    candidate: AssignmentIdentity
  ): PermissionAssignment | undefined {
    return this.findDuplicateByState(assignments, candidate, false);
  }

  private static findDuplicateByState(
    assignments: readonly PermissionAssignment[],
    candidate: AssignmentIdentity,
    isActive: boolean,
    excludeId?: number | string
  ): PermissionAssignment | undefined {
    const candidateKey = this.createSemanticKey(candidate);
    if (!candidateKey) return undefined;

    return assignments.find((assignment) => (
      assignment.isActive === isActive &&
      (excludeId === undefined || String(assignment.id) !== String(excludeId)) &&
      this.createSemanticKey(assignment) === candidateKey
    ));
  }

  private static createSemanticKey(assignment: AssignmentIdentity): string | undefined {
    const scope = DataScopeConfigValidator.parse(assignment.dataScopeJson);
    if (!scope.isValid) return undefined;

    const permissionSetId = String(assignment.permissionSetId).trim();
    const numericPermissionSetId = Number(permissionSetId);
    const normalizedPermissionSetId = permissionSetId && Number.isFinite(numericPermissionSetId)
      ? String(numericPermissionSetId)
      : permissionSetId.toLowerCase();
    const normalizedKeys = (scope.config.keys || [])
      .map((key) => key.trim().toLowerCase())
      .filter(Boolean)
      .sort();

    return JSON.stringify([
      assignment.principalType.trim().toLowerCase(),
      assignment.principalKey.trim().toLowerCase(),
      normalizedPermissionSetId,
      scope.config.scopeType,
      normalizedKeys,
    ]);
  }
}
