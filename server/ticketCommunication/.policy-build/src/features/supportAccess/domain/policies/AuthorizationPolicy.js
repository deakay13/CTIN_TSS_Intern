"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthorizationPolicy = void 0;
const equalsNormalized = (left, right) => Boolean(left && right && left.trim().toLowerCase() === right.trim().toLowerCase());
const includesNormalized = (values, candidate) => Boolean(candidate && values?.some((value) => equalsNormalized(value, candidate)));
class AuthorizationPolicy {
    isResourceAllowed(resource, effectiveScope, currentUserEmail) {
        if (effectiveScope.isSystemAdmin || effectiveScope.all) {
            return true;
        }
        if (includesNormalized(effectiveScope.keyedScopes.Region, resource.regionKey))
            return true;
        if (includesNormalized(effectiveScope.keyedScopes.Team, resource.assignedTeamKey))
            return true;
        if (includesNormalized(effectiveScope.keyedScopes.Project, resource.projectKey))
            return true;
        if (includesNormalized(effectiveScope.keyedScopes.Customer, resource.customerKey))
            return true;
        if (effectiveScope.dynamicScopes.includes('Own') &&
            equalsNormalized(resource.createdByEmail, currentUserEmail)) {
            return true;
        }
        if (effectiveScope.dynamicScopes.includes('Assigned') &&
            equalsNormalized(resource.primaryAssigneeEmail, currentUserEmail)) {
            return true;
        }
        if (effectiveScope.dynamicScopes.includes('Participating') &&
            resource.participantEmails?.some((email) => equalsNormalized(email, currentUserEmail))) {
            return true;
        }
        return false;
    }
}
exports.AuthorizationPolicy = AuthorizationPolicy;
