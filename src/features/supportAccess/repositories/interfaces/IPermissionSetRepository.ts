import { PermissionSet } from '../../domain/models';

export interface IPermissionSetRepository {
  getPermissionSets(): Promise<PermissionSet[]>;
  getPermissionSetByCode(code: string): Promise<PermissionSet | null>;
  createPermissionSet(set: {
    permissionSetCode: string;
    title: string;
    description?: string;
    actionCodes?: string[];
  }): Promise<PermissionSet>;
  updatePermissionSet(
    code: string,
    set: {
      title?: string;
      description?: string;
      actionCodes?: string[];
    }
  ): Promise<PermissionSet>;
  deletePermissionSet(code: string): Promise<void>;
}
