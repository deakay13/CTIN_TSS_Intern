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
    { id: 11, actionCode: 'mdm.view_catalog', title: 'Xem danh mục Master Data MDM', category: 'MDM' },
    { id: 12, actionCode: 'mdm.sync_hrm', title: 'Đồng bộ danh mục từ HRM', category: 'MDM' },
    { id: 13, actionCode: PERMISSION_ACTION_CODES.FRM_TEMPLATE_VIEW, title: 'Xem mẫu biểu FRM', category: 'FRM' },
    { id: 14, actionCode: PERMISSION_ACTION_CODES.FRM_TEMPLATE_MANAGE, title: 'Quản lý mẫu biểu FRM', category: 'FRM' },
    { id: 15, actionCode: PERMISSION_ACTION_CODES.FRM_TEMPLATE_PUBLISH, title: 'Phát hành mẫu biểu FRM', category: 'FRM' },
    { id: 16, actionCode: PERMISSION_ACTION_CODES.FRM_RUNTIME_USE, title: 'Sử dụng biểu mẫu động FRM', category: 'FRM' },
    { id: 17, actionCode: 'mdm.customer.view', title: 'Xem Customer', category: 'MDM' },
    { id: 18, actionCode: 'mdm.customer.manage', title: 'Quản lý Customer', category: 'MDM' },
    { id: 19, actionCode: 'mdm.project.view', title: 'Xem Project', category: 'MDM' },
    { id: 20, actionCode: 'mdm.project.manage', title: 'Quản lý Project', category: 'MDM' },
    { id: 21, actionCode: 'mdm.device.view', title: 'Xem Device', category: 'MDM' },
    { id: 22, actionCode: 'mdm.device.manage', title: 'Quản lý Device', category: 'MDM' },
    { id: 23, actionCode: 'mdm.serial.search', title: 'Tra cứu Device theo Serial Number', category: 'MDM' },
    { id: 24, actionCode: 'mdm.serial.replace', title: 'Quản lý lịch sử thay thế Serial Number', category: 'MDM' },
    { id: 25, actionCode: 'mdm.import.execute', title: 'Import master data', category: 'MDM' },
    { id: 26, actionCode: 'sla.definition.view', title: 'Xem danh mục SLA', category: 'SLA' },
    { id: 27, actionCode: 'sla.definition.manage', title: 'Quản lý danh mục SLA', category: 'SLA' },
    { id: 28, actionCode: 'sla.definition.publish', title: 'Phát hành SLA', category: 'SLA' },
    { id: 29, actionCode: 'sla.calendar.manage', title: 'Quản lý business calendar SLA', category: 'SLA' },
    { id: 30, actionCode: 'sla.mapping.manage', title: 'Quản lý mapping SLA', category: 'SLA' },
    { id: 31, actionCode: 'sla.ticket.view', title: 'Xem SLA của Ticket', category: 'SLA' },
    { id: 32, actionCode: 'sla.ticket.pause.request', title: 'Gửi yêu cầu tạm dừng SLA', category: 'SLA' },
    { id: 33, actionCode: 'sla.ticket.pause.approve', title: 'Phê duyệt tạm dừng SLA', category: 'SLA' },
    { id: 34, actionCode: 'sla.ticket.pause.reject', title: 'Từ chối tạm dừng SLA', category: 'SLA' },
    { id: 35, actionCode: 'sla.ticket.resume', title: 'Tiếp tục SLA', category: 'SLA' },
    { id: 36, actionCode: 'sla.ticket.recalculate', title: 'Tính lại SLA', category: 'SLA' },
    { id: 37, actionCode: 'sla.escalation.manage', title: 'Quản lý escalation SLA', category: 'SLA' },
    { id: 38, actionCode: 'sla.ticket.pause', title: 'Legacy: tạm dừng SLA', category: 'SLA' },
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
