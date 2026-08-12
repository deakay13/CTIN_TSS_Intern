import { IPermissionSetRepository } from '../interfaces';
import { PermissionSet } from '../../domain/models';
import {
  ADM_COORDINATOR_SET_CODE,
  ADM_TEAM_LEAD_SET_CODE,
  SYSTEM_ADMIN_SET_CODE,
  PERMISSION_ACTION_CODES,
} from '../../constants';

export class MockPermissionSetRepository implements IPermissionSetRepository {
  private sets: PermissionSet[] = [
    {
      id: 1,
      permissionSetCode: SYSTEM_ADMIN_SET_CODE,
      title: 'Quản trị viên Hệ thống',
      description: 'Sử dụng toàn bộ chức năng ADM, bao gồm quản lý phân quyền và xem trước quyền.',
      actionCodes: [
        PERMISSION_ACTION_CODES.ADM_EMPLOYEE_READ,
        PERMISSION_ACTION_CODES.ADM_EMPLOYEE_SYNC,
        PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE,
        PERMISSION_ACTION_CODES.ADM_ROUTING_MANAGE,
        PERMISSION_ACTION_CODES.ADM_ROUTING_EVALUATE,
        PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES,
        PERMISSION_ACTION_CODES.ADM_PERMISSION_VIEW,
        'sla.definition.view', 'sla.definition.manage', 'sla.definition.publish',
        'sla.calendar.manage', 'sla.mapping.manage', 'sla.ticket.view', 'sla.ticket.pause.request',
        'sla.ticket.pause.approve', 'sla.ticket.pause.reject', 'sla.ticket.resume',
        'sla.ticket.recalculate', 'sla.escalation.manage',
      ],
    },
    {
      id: 2,
      permissionSetCode: ADM_COORDINATOR_SET_CODE,
      title: 'Điều phối HTKT',
      description: 'Quản lý nhân sự, Nhóm Hỗ trợ, phạm vi định tuyến và xem trước quyền.',
      actionCodes: [
        PERMISSION_ACTION_CODES.ADM_EMPLOYEE_READ,
        PERMISSION_ACTION_CODES.ADM_EMPLOYEE_SYNC,
        PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE,
        PERMISSION_ACTION_CODES.ADM_ROUTING_MANAGE,
        PERMISSION_ACTION_CODES.ADM_PERMISSION_VIEW,
      ],
    },
    {
      id: 3,
      permissionSetCode: ADM_TEAM_LEAD_SET_CODE,
      title: 'Team Lead',
      description: 'Đánh giá định tuyến để đề xuất Nhóm Hỗ trợ.',
      actionCodes: [PERMISSION_ACTION_CODES.ADM_ROUTING_EVALUATE],
    },
    {
      id: 4,
      permissionSetCode: 'TKT_AGENT',
      title: 'Nhân viên Hỗ trợ (Support Agent)',
      description: 'Xử lý và cập nhật ticket',
      actionCodes: [
        PERMISSION_ACTION_CODES.TICKET_READ,
        PERMISSION_ACTION_CODES.TICKET_ASSIGN,
        'sla.ticket.view', 'sla.ticket.pause.request',
      ],
    },
    {
      id: 5,
      permissionSetCode: 'TL_L1',
      title: 'Trưởng nhóm Hỗ trợ Kỹ thuật L1',
      description: 'Duyệt ticket và phân công kỹ sư',
      actionCodes: [
        PERMISSION_ACTION_CODES.TICKET_READ,
        PERMISSION_ACTION_CODES.TICKET_ASSIGN,
        'sla.ticket.view', 'sla.ticket.pause.request', 'sla.ticket.pause.approve',
        'sla.ticket.pause.reject', 'sla.ticket.resume', 'sla.ticket.recalculate',
      ],
    },
    {
      id: 6,
      permissionSetCode: 'ENG_L1',
      title: 'Kỹ sư Hỗ trợ Kỹ thuật L1',
      description: 'Tiếp nhận và xử lý sự cố ticket',
      actionCodes: [
        PERMISSION_ACTION_CODES.TICKET_READ,
        'sla.ticket.view', 'sla.ticket.pause.request',
      ],
    },
    {
      id: 7,
      permissionSetCode: 'DISPATCHER',
      title: 'Điều phối viên Ticket TSS',
      description: 'Phân loại và định tuyến ticket',
      actionCodes: [
        PERMISSION_ACTION_CODES.TICKET_READ,
        PERMISSION_ACTION_CODES.TICKET_ASSIGN,
      ],
    },
    {
      id: 8,
      permissionSetCode: 'TKT_DISPATCHER',
      title: 'Điều phối viên Phiếu hỗ trợ',
      description: 'Cho phép xem, tạo và phân công phiếu hỗ trợ cho kỹ sư xử lý.',
      actionCodes: [
        PERMISSION_ACTION_CODES.TICKET_READ,
        PERMISSION_ACTION_CODES.TICKET_CREATE,
        PERMISSION_ACTION_CODES.TICKET_ASSIGN,
        'sla.ticket.view',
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
