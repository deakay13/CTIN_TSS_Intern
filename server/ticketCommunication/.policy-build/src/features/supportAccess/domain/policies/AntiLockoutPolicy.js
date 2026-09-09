"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AntiLockoutPolicy = void 0;
const constants_1 = require("../../constants");
class AntiLockoutPolicy {
    validateAssignmentDeactivation(targetAssignmentId, allAssignments) {
        const targetAssignment = allAssignments.find(a => String(a.id) === String(targetAssignmentId));
        if (!targetAssignment || !targetAssignment.isActive) {
            return;
        }
        if (targetAssignment.permissionSetCode === constants_1.SYSTEM_ADMIN_SET_CODE) {
            const activeAdminCount = allAssignments.filter(a => a.isActive && a.permissionSetCode === constants_1.SYSTEM_ADMIN_SET_CODE).length;
            if (activeAdminCount <= 1) {
                throw new Error('Không thể xóa hoặc hủy kích hoạt SystemAdmin duy nhất còn lại trong hệ thống (Anti Lock-out Protection)');
            }
        }
    }
}
exports.AntiLockoutPolicy = AntiLockoutPolicy;
