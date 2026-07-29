import { PermissionSet } from '../../domain/models';

export interface IPermissionSetRepository {
  getPermissionSets(): Promise<PermissionSet[]>;
  getPermissionSetByCode(code: string): Promise<PermissionSet | null>;
}
