import { PermissionAssignment } from '../../domain/models';

export interface IPermissionAssignmentRepository {
  getAssignmentsByPrincipals(principalKeys: string[]): Promise<PermissionAssignment[]>;
  getAllAssignments(): Promise<PermissionAssignment[]>;
  createAssignment(assignment: Omit<PermissionAssignment, 'id'>): Promise<PermissionAssignment>;
  deactivateAssignment(id: number | string): Promise<void>;
}
