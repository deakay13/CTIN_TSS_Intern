"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EffectivePermissionEvaluator = void 0;
const DataScopeEvaluator_1 = require("./DataScopeEvaluator");
class EffectivePermissionEvaluator {
    constructor() {
        this.dataScopeEvaluator = new DataScopeEvaluator_1.DataScopeEvaluator();
    }
    evaluate(input) {
        const activeKnownAssignments = input.knownAssignments.filter((assignment) => assignment.isActive);
        if (!input.hasActiveSystemAdminAssignment && input.isSiteAdminFallback) {
            const effectiveScope = {
                isSystemAdmin: true,
                all: true,
                keyedScopes: {},
                dynamicScopes: [],
                sources: [
                    {
                        assignmentId: 0,
                        principalType: 'User',
                        principalKey: '',
                        permissionSetCode: 'SITE_ADMIN_BOOTSTRAP',
                        grantedScopeType: 'All',
                    },
                ],
                issues: [],
            };
            return {
                decision: 'granted',
                effectiveScope,
                sources: effectiveScope.sources,
                issues: effectiveScope.issues,
            };
        }
        const setByCode = new Map(input.permissionSets.map((set) => [set.permissionSetCode, set]));
        const matchingKnownAssignments = activeKnownAssignments.filter((assignment) => this.assignmentAllowsAction(assignment, input.actionCode, setByCode));
        const effectiveScope = this.dataScopeEvaluator.evaluateScope(matchingKnownAssignments);
        if (effectiveScope.sources.length > 0) {
            return {
                decision: 'granted',
                effectiveScope,
                sources: effectiveScope.sources,
                issues: effectiveScope.issues,
            };
        }
        const hasM365Impact = input.m365ImpactAssignments.some((assignment) => assignment.isActive && this.assignmentAllowsAction(assignment, input.actionCode, setByCode));
        return {
            decision: hasM365Impact ? 'indeterminate' : 'denied',
            effectiveScope,
            sources: effectiveScope.sources,
            issues: effectiveScope.issues,
        };
    }
    assignmentAllowsAction(assignment, actionCode, setByCode) {
        const permissionSet = setByCode.get(assignment.permissionSetCode);
        return Boolean(permissionSet && permissionSet.actionCodes.indexOf(actionCode) >= 0);
    }
}
exports.EffectivePermissionEvaluator = EffectivePermissionEvaluator;
