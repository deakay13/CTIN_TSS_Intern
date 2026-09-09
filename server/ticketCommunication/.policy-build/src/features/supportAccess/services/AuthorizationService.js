"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthorizationService = void 0;
const PrincipalResolver_1 = require("../domain/evaluators/PrincipalResolver");
const EffectivePermissionEvaluator_1 = require("../domain/evaluators/EffectivePermissionEvaluator");
const AuthorizationPolicy_1 = require("../domain/policies/AuthorizationPolicy");
const AntiLockoutPolicy_1 = require("../domain/policies/AntiLockoutPolicy");
const constants_1 = require("../constants");
class AuthorizationService {
    constructor(actionRepo, setRepo, assignmentRepo) {
        this.actionRepo = actionRepo;
        this.setRepo = setRepo;
        this.assignmentRepo = assignmentRepo;
        this.principalResolver = new PrincipalResolver_1.PrincipalResolver();
        this.effectivePermissionEvaluator = new EffectivePermissionEvaluator_1.EffectivePermissionEvaluator();
        this.authorizationPolicy = new AuthorizationPolicy_1.AuthorizationPolicy();
        this.antiLockoutPolicy = new AntiLockoutPolicy_1.AntiLockoutPolicy();
    }
    async getEffectiveDataScope(context, actionCode) {
        return (await this.evaluateAction(context, actionCode)).effectiveScope;
    }
    async evaluateAction(context, actionCode) {
        const results = await this.evaluateActions(context, [actionCode]);
        return results[actionCode];
    }
    async evaluateActions(context, actionCodes) {
        const principals = this.principalResolver.resolvePrincipals(context);
        const principalKeys = principals.map((principal) => principal.key);
        const [allAssignments, knownAssignments, permissionSets] = await Promise.all([
            this.assignmentRepo.getAllAssignments(),
            this.assignmentRepo.getAssignmentsByPrincipals(principalKeys),
            this.setRepo.getPermissionSets(),
        ]);
        const hasActiveSystemAdminAssignment = allAssignments.some((assignment) => assignment.isActive && assignment.permissionSetCode === constants_1.SYSTEM_ADMIN_SET_CODE);
        const uniqueActionCodes = Array.from(new Set(actionCodes));
        const result = {};
        uniqueActionCodes.forEach((actionCode) => {
            const isBootstrapAction = actionCode === 'adm.manage_roles' || actionCode === 'adm.permission.view';
            result[actionCode] = this.effectivePermissionEvaluator.evaluate({
                actionCode,
                permissionSets,
                knownAssignments,
                m365ImpactAssignments: [],
                hasActiveSystemAdminAssignment,
                isSiteAdminFallback: context.isSiteAdminFallback === true && isBootstrapAction,
            });
        });
        return result;
    }
    async isResourceAllowed(resource, context, actionCode) {
        const scopeExpr = await this.getEffectiveDataScope(context, actionCode);
        return this.authorizationPolicy.isResourceAllowed(resource, scopeExpr, context.userEmail);
    }
    async deactivateAssignment(assignmentId) {
        const allAssignments = await this.assignmentRepo.getAllAssignments();
        this.antiLockoutPolicy.validateAssignmentDeactivation(assignmentId, allAssignments);
        await this.assignmentRepo.deactivateAssignment(assignmentId);
    }
}
exports.AuthorizationService = AuthorizationService;
