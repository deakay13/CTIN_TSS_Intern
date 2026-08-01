import { IPermissionSetRepository } from '../interfaces';
import { PermissionSet } from '../../domain/models';
import { SYSTEM_ADMIN_SET_CODE, PERMISSION_ACTION_CODES } from '../../constants';

export class MockPermissionSetRepository implements IPermissionSetRepository {
  private sets: PermissionSet[] = [
    {
      id: 1,
      permissionSetCode: SYSTEM_ADMIN_SET_CODE,
      title: 'Quản trị viên Hệ thống (System Admin)',
      description: 'Quyền toàn năng quản trị hệ thống ADM',
      actionCodes: [
        PERMISSION_ACTION_CODES.TICKET_READ,
        PERMISSION_ACTION_CODES.TICKET_CREATE,
        PERMISSION_ACTION_CODES.TICKET_ASSIGN,
        PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES,
      ],
    },
    {
      id: 2,
      permissionSetCode: 'TKT_AGENT',
      title: 'Nhân viên Hỗ trợ (Support Agent)',
      description: 'Xử lý và cập nhật ticket',
      actionCodes: [
        PERMISSION_ACTION_CODES.TICKET_READ,
        PERMISSION_ACTION_CODES.TICKET_ASSIGN,
      ],
    },
    {
      id: 3,
      permissionSetCode: 'TL_L1',
      title: 'Trưởng nhóm Hỗ trợ Kỹ thuật L1',
      description: 'Duyệt ticket và phân công kỹ sư',
      actionCodes: [
        PERMISSION_ACTION_CODES.TICKET_READ,
        PERMISSION_ACTION_CODES.TICKET_ASSIGN,
      ],
    },
    {
      id: 4,
      permissionSetCode: 'ENG_L1',
      title: 'Kỹ sư Hỗ trợ Kỹ thuật L1',
      description: 'Tiếp nhận và xử lý sự cố ticket',
      actionCodes: [
        PERMISSION_ACTION_CODES.TICKET_READ,
      ],
    },
    {
      id: 5,
      permissionSetCode: 'DISPATCHER',
      title: 'Điều phối viên Ticket TSS',
      description: 'Phân loại và định tuyến ticket',
      actionCodes: [
        PERMISSION_ACTION_CODES.TICKET_READ,
        PERMISSION_ACTION_CODES.TICKET_ASSIGN,
      ],
    },
    {
      id: 6,
      permissionSetCode: 'TKT_DISPATCHER',
      title: 'Điều phối viên Phiếu hỗ trợ',
      description: 'Cho phép xem, tạo và phân công phiếu hỗ trợ cho kỹ sư xử lý.',
      actionCodes: [
        PERMISSION_ACTION_CODES.TICKET_READ,
        PERMISSION_ACTION_CODES.TICKET_CREATE,
        PERMISSION_ACTION_CODES.TICKET_ASSIGN,
      ],
    },
  ];

  public async getPermissionSets(): Promise<PermissionSet[]> {
    return [...this.sets];
  }

  public async getPermissionSetByCode(code: string): Promise<PermissionSet | null> {
    const found = this.sets.find((s) => s.permissionSetCode === code);
    return found ? { ...found } : null;
  }

  public async createPermissionSet(set: {
    permissionSetCode: string;
    title: string;
    description?: string;
    actionCodes?: string[];
  }): Promise<PermissionSet> {
    const newId = this.sets.length > 0 ? Math.max(...this.sets.map((s) => Number(s.id) || 0)) + 1 : 1;
    const newItem: PermissionSet = {
      id: newId,
      permissionSetCode: set.permissionSetCode,
      title: set.title,
      description: set.description || '',
      actionCodes: set.actionCodes || [],
    };
    this.sets.unshift(newItem);
    return { ...newItem };
  }

  public async updatePermissionSet(
    code: string,
    set: {
      title?: string;
      description?: string;
      actionCodes?: string[];
    }
  ): Promise<PermissionSet> {
    const index = this.sets.findIndex((s) => s.permissionSetCode === code);
    if (index === -1) {
      throw new Error(`Không tìm thấy Tập quyền với mã "${code}"`);
    }
    const current = this.sets[index];
    const updated: PermissionSet = {
      ...current,
      title: set.title !== undefined ? set.title : current.title,
      description: set.description !== undefined ? set.description : current.description,
      actionCodes: set.actionCodes !== undefined ? set.actionCodes : current.actionCodes,
    };
    this.sets[index] = updated;
    return { ...updated };
  }

  public async deletePermissionSet(code: string): Promise<void> {
    const index = this.sets.findIndex((s) => s.permissionSetCode === code);
    if (index !== -1) {
      this.sets.splice(index, 1);
    }
  }
}
