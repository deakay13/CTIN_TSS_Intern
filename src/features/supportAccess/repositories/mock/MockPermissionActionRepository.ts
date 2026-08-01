import { IPermissionActionRepository } from '../interfaces';
import { PermissionAction } from '../../domain/models';
import { inferCategoryFromActionCode } from '../../domain/policies';
import { PERMISSION_ACTION_CODES } from '../../constants';

export class MockPermissionActionRepository implements IPermissionActionRepository {
  private actions: PermissionAction[] = [
    { id: 1, actionCode: PERMISSION_ACTION_CODES.TICKET_READ, title: 'Đọc thông tin Ticket', category: 'TKT' },
    { id: 2, actionCode: PERMISSION_ACTION_CODES.TICKET_CREATE, title: 'Tạo mới Ticket', category: 'TKT' },
    { id: 3, actionCode: PERMISSION_ACTION_CODES.TICKET_ASSIGN, title: 'Phân công xử lý Ticket', category: 'TKT' },
    { id: 4, actionCode: PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES, title: 'Quản lý Phân quyền Hệ thống', category: 'ADM' },
    { id: 5, actionCode: 'mdm.view_catalog', title: 'Xem danh mục Master Data MDM', category: 'MDM' },
    { id: 6, actionCode: 'mdm.sync_hrm', title: 'Đồng bộ danh mục từ HRM', category: 'MDM' },
  ];

  public async getActions(): Promise<PermissionAction[]> {
    return [...this.actions];
  }

  public async createAction(action: {
    actionCode: string;
    title?: string;
  }): Promise<PermissionAction> {
    const newId = this.actions.length > 0 ? Math.max(...this.actions.map((a) => Number(a.id) || 0)) + 1 : 1;
    const newItem: PermissionAction = {
      id: newId,
      actionCode: action.actionCode,
      title: action.title || action.actionCode,
      category: inferCategoryFromActionCode(action.actionCode),
    };
    this.actions.unshift(newItem);
    return { ...newItem };
  }

  public async updateAction(
    code: string,
    action: {
      title?: string;
    }
  ): Promise<PermissionAction> {
    const index = this.actions.findIndex((a) => a.actionCode === code);
    if (index === -1) {
      throw new Error(`Không tìm thấy Mã Hành động với mã "${code}"`);
    }
    const current = this.actions[index];
    const updated: PermissionAction = {
      ...current,
      title: action.title !== undefined ? action.title : current.title,
      category: inferCategoryFromActionCode(current.actionCode),
    };
    this.actions[index] = updated;
    return { ...updated };
  }

  public async deleteAction(code: string): Promise<void> {
    const index = this.actions.findIndex((a) => a.actionCode === code);
    if (index !== -1) {
      this.actions.splice(index, 1);
    }
  }
}
