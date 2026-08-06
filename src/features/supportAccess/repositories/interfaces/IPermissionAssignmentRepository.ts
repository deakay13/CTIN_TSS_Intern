import { PermissionAssignment } from '../../domain/models';

export interface IPermissionPreviewAssignmentLoad {
  knownPrincipalAssignments: PermissionAssignment[];
  activeM365Assignments: PermissionAssignment[];
}

export interface IPermissionAssignmentRepository {
  getAssignmentsByPrincipals(principalKeys: string[]): Promise<PermissionAssignment[]>;
  getPreviewAssignments(principalKeys: string[]): Promise<IPermissionPreviewAssignmentLoad>;
  getAllAssignments(): Promise<PermissionAssignment[]>;
  createAssignment(assignment: Omit<PermissionAssignment, 'id'>): Promise<PermissionAssignment>;
  updateAssignment(id: number | string, updates: Partial<PermissionAssignment>): Promise<PermissionAssignment>;
  deactivateAssignment(id: number | string): Promise<void>;
}
