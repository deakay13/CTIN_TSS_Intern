import { PermissionAction } from '../../domain/models';

export interface IPermissionActionRepository {
  getActions(): Promise<PermissionAction[]>;
  createAction(action: {
    actionCode: string;
    title?: string;
  }): Promise<PermissionAction>;
  updateAction(
    code: string,
    action: {
      title?: string;
    }
  ): Promise<PermissionAction>;
  deleteAction(code: string): Promise<void>;
}
