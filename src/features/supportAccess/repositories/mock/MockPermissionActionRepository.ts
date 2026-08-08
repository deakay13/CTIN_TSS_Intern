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
    { id: 5, actionCode: PERMISSION_ACTION_CODES.ADM_PERMISSION_VIEW, title: 'Xem trước quyền hiệu lực', category: 'ADM' },
    { id: 6, actionCode: PERMISSION_ACTION_CODES.ADM_EMPLOYEE_READ, title: 'Đọc nhân sự TSS từ HRM', category: 'ADM' },
    { id: 7, actionCode: PERMISSION_ACTION_CODES.ADM_EMPLOYEE_SYNC, title: 'Đồng bộ và phân bổ nhân sự TSS', category: 'ADM' },
    { id: 8, actionCode: PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE, title: 'Quản lý Nhóm Hỗ trợ', category: 'ADM' },
    { id: 9, actionCode: PERMISSION_ACTION_CODES.ADM_ROUTING_MANAGE, title: 'Cấu hình phạm vi định tuyến', category: 'ADM' },
    { id: 10, actionCode: PERMISSION_ACTION_CODES.ADM_ROUTING_EVALUATE, title: 'Đánh giá định tuyến', category: 'ADM' },
    { id: 11, actionCode: 'mdm.customer.view', title: 'Xem Customer', category: 'MDM' },
    { id: 12, actionCode: 'mdm.customer.manage', title: 'Quan ly Customer', category: 'MDM' },
    { id: 13, actionCode: 'mdm.project.view', title: 'Xem Project', category: 'MDM' },
    { id: 14, actionCode: 'mdm.project.manage', title: 'Quan ly Project', category: 'MDM' },
    { id: 15, actionCode: 'mdm.device.view', title: 'Xem Device', category: 'MDM' },
    { id: 16, actionCode: 'mdm.device.manage', title: 'Quan ly Device', category: 'MDM' },
    { id: 17, actionCode: 'mdm.serial.search', title: 'Tra cuu Device theo Serial Number', category: 'MDM' },
    { id: 18, actionCode: 'mdm.serial.replace', title: 'Quan ly lich su thay the Serial Number', category: 'MDM' },
    { id: 19, actionCode: 'mdm.import.execute', title: 'Import master data', category: 'MDM' },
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
