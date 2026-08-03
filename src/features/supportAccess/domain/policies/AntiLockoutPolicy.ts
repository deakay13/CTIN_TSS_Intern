import { PermissionAssignment } from '../models';
import { SYSTEM_ADMIN_SET_CODE } from '../../constants';

export class AntiLockoutPolicy {
  public validateAssignmentDeactivation(
    targetAssignmentId: number | string,
    allAssignments: PermissionAssignment[]
  ): void {
    const targetAssignment = allAssignments.find(
      a => String(a.id) === String(targetAssignmentId)
    );

    if (!targetAssignment || !targetAssignment.isActive) {
      return;
    }

    if (targetAssignment.permissionSetCode === SYSTEM_ADMIN_SET_CODE) {
      const activeAdminCount = allAssignments.filter(
        a => a.isActive && a.permissionSetCode === SYSTEM_ADMIN_SET_CODE
      ).length;

      if (activeAdminCount <= 1) {
        throw new Error(
          'Không thể xóa hoặc hủy kích hoạt SystemAdmin duy nhất còn lại trong hệ thống (Anti Lock-out Protection)'
        );
      }
    }
  }
}

