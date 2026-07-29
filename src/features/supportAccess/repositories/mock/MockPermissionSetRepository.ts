import { IPermissionSetRepository } from '../interfaces';
import { PermissionSet } from '../../domain/models';
import { SYSTEM_ADMIN_SET_CODE, PERMISSION_ACTION_CODES } from '../../constants';

export class MockPermissionSetRepository implements IPermissionSetRepository {
  private sets: PermissionSet[] = [
    {
      id: 1,
      permissionSetCode: SYSTEM_ADMIN_SET_CODE,
      title: 'Quản trị viên Hệ thống (System Admin)',
      description: 'Quyền cao nhất hệ thống',
      actionCodes: [
        PERMISSION_ACTION_CODES.TICKET_READ,
        PERMISSION_ACTION_CODES.TICKET_CREATE,
        PERMISSION_ACTION_CODES.TICKET_ASSIGN,
        PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES
      ]
    },
    {
      id: 2,
      permissionSetCode: 'TKT_AGENT',
      title: 'Nhân viên Hỗ trợ (Support Agent)',
      description: 'Xử lý và cập nhật ticket',
      actionCodes: [
        PERMISSION_ACTION_CODES.TICKET_READ,
        PERMISSION_ACTION_CODES.TICKET_ASSIGN
      ]
    }
  ];


  public async getPermissionSets(): Promise<PermissionSet[]> {
    return [...this.sets];
  }

  public async getPermissionSetByCode(code: string): Promise<PermissionSet | null> {
    const found = this.sets.find(s => s.permissionSetCode === code);
    return found ? { ...found } : null;
  }
}
