import { IPermissionActionRepository } from '../interfaces';
import { PermissionAction } from '../../domain/models';
import { PERMISSION_ACTION_CODES } from '../../constants';

export class MockPermissionActionRepository implements IPermissionActionRepository {
  private actions: PermissionAction[] = [
    { id: 1, actionCode: PERMISSION_ACTION_CODES.TICKET_READ, title: 'Đọc thông tin Ticket', category: 'TKT' },
    { id: 2, actionCode: PERMISSION_ACTION_CODES.TICKET_CREATE, title: 'Tạo mới Ticket', category: 'TKT' },
    { id: 3, actionCode: PERMISSION_ACTION_CODES.TICKET_ASSIGN, title: 'Phân công xử lý Ticket', category: 'TKT' },
    { id: 4, actionCode: PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES, title: 'Quản lý Phân quyền Hệ thống', category: 'ADM' }
  ];


  public async getActions(): Promise<PermissionAction[]> {
    return [...this.actions];
  }
}
