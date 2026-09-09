"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PrincipalResolver = void 0;
class PrincipalResolver {
    resolvePrincipals(context) {
        const principals = [];
        const email = context.userEmail.trim().toLowerCase();
        if (email) {
            principals.push({ type: 'User', key: email, displayName: email });
        }
        context.m365GroupIds.forEach((key) => {
            const cleanKey = key.trim();
            if (cleanKey) {
                principals.push({ type: 'M365Group', key: cleanKey, displayName: cleanKey });
            }
        });
        context.supportTeamKeys.forEach((key) => {
            const cleanKey = key.trim();
            if (cleanKey) {
                principals.push({ type: 'SupportTeam', key: cleanKey, displayName: cleanKey });
            }
        });
        return principals;
    }
}
exports.PrincipalResolver = PrincipalResolver;
