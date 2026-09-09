"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DYNAMIC_DATA_SCOPE_TYPES = exports.KEYED_DATA_SCOPE_TYPES = exports.DATA_SCOPE_TYPES = exports.FRM_PERMISSION_ACTION_CODES = exports.ADM_PERMISSION_ACTION_CODES = exports.PERMISSION_ACTION_CODES = exports.ADM_TEAM_LEAD_SET_CODE = exports.ADM_COORDINATOR_SET_CODE = exports.SYSTEM_ADMIN_SET_CODE = void 0;
exports.SYSTEM_ADMIN_SET_CODE = 'ADM_SYS_ADMIN';
exports.ADM_COORDINATOR_SET_CODE = 'ADM_COORDINATOR';
exports.ADM_TEAM_LEAD_SET_CODE = 'ADM_TEAM_LEAD';
exports.PERMISSION_ACTION_CODES = {
    TICKET_READ: 'ticket.read',
    TICKET_CREATE: 'ticket.create',
    TICKET_ASSIGN: 'ticket.assign',
    ADM_MANAGE_ROLES: 'adm.manage_roles',
    ADM_PERMISSION_VIEW: 'adm.permission.view',
    ADM_EMPLOYEE_READ: 'adm.employee.read',
    ADM_EMPLOYEE_SYNC: 'adm.employee.sync',
    ADM_TEAM_MANAGE: 'adm.team.manage',
    ADM_ROUTING_MANAGE: 'adm.routing.manage',
    ADM_ROUTING_EVALUATE: 'adm.routing.evaluate',
    FRM_TEMPLATE_VIEW: 'frm.template.view',
    FRM_TEMPLATE_MANAGE: 'frm.template.manage',
    FRM_TEMPLATE_PUBLISH: 'frm.template.publish',
    FRM_RUNTIME_USE: 'frm.runtime.use',
};
exports.ADM_PERMISSION_ACTION_CODES = [
    exports.PERMISSION_ACTION_CODES.ADM_EMPLOYEE_READ,
    exports.PERMISSION_ACTION_CODES.ADM_EMPLOYEE_SYNC,
    exports.PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE,
    exports.PERMISSION_ACTION_CODES.ADM_ROUTING_MANAGE,
    exports.PERMISSION_ACTION_CODES.ADM_ROUTING_EVALUATE,
    exports.PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES,
    exports.PERMISSION_ACTION_CODES.ADM_PERMISSION_VIEW,
];
exports.FRM_PERMISSION_ACTION_CODES = [
    exports.PERMISSION_ACTION_CODES.FRM_TEMPLATE_VIEW,
    exports.PERMISSION_ACTION_CODES.FRM_TEMPLATE_MANAGE,
    exports.PERMISSION_ACTION_CODES.FRM_TEMPLATE_PUBLISH,
    exports.PERMISSION_ACTION_CODES.FRM_RUNTIME_USE,
];
exports.DATA_SCOPE_TYPES = {
    ALL: 'All',
    REGION: 'Region',
    TEAM: 'Team',
    PROJECT: 'Project',
    CUSTOMER: 'Customer',
    OWN: 'Own',
    ASSIGNED: 'Assigned',
    PARTICIPATING: 'Participating',
};
exports.KEYED_DATA_SCOPE_TYPES = [
    exports.DATA_SCOPE_TYPES.REGION,
    exports.DATA_SCOPE_TYPES.TEAM,
    exports.DATA_SCOPE_TYPES.PROJECT,
    exports.DATA_SCOPE_TYPES.CUSTOMER,
];
exports.DYNAMIC_DATA_SCOPE_TYPES = [
    exports.DATA_SCOPE_TYPES.OWN,
    exports.DATA_SCOPE_TYPES.ASSIGNED,
    exports.DATA_SCOPE_TYPES.PARTICIPATING,
];
