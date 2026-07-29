import { PermissionAction } from '../../domain/models';

export interface IPermissionActionRepository {
  getActions(): Promise<PermissionAction[]>;
}
