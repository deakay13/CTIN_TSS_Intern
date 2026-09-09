"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DataScopeEvaluator = void 0;
const constants_1 = require("../../constants");
const DataScopeConfigValidator_1 = require("../policies/DataScopeConfigValidator");
class DataScopeEvaluator {
    evaluateScope(assignments) {
        const sources = [];
        const issues = [];
        const keyedScopesMap = {};
        const dynamicScopesSet = new Set();
        let hasAllScope = false;
        for (const assignment of assignments) {
            if (!assignment.isActive) {
                continue;
            }
            const validation = DataScopeConfigValidator_1.DataScopeConfigValidator.parse(assignment.dataScopeJson);
            if (!validation.isValid) {
                issues.push({ assignmentId: assignment.id, ...validation.issue });
                continue;
            }
            const { scopeType, keys = [] } = validation.config;
            sources.push({
                assignmentId: assignment.id,
                principalType: assignment.principalType,
                principalKey: assignment.principalKey,
                permissionSetCode: assignment.permissionSetCode,
                grantedScopeType: scopeType,
                grantedKeys: keys.length > 0 ? keys : undefined
            });
            if (scopeType === constants_1.DATA_SCOPE_TYPES.ALL) {
                hasAllScope = true;
            }
            else if (constants_1.DYNAMIC_DATA_SCOPE_TYPES.indexOf(scopeType) >= 0) {
                dynamicScopesSet.add(scopeType);
            }
            else {
                const keyedScopeType = scopeType;
                if (!keyedScopesMap[keyedScopeType]) {
                    keyedScopesMap[keyedScopeType] = new Map();
                }
                for (const k of keys) {
                    if (k && k.trim()) {
                        keyedScopesMap[keyedScopeType].set(k.trim().toLowerCase(), k.trim());
                    }
                }
            }
        }
        const keyedScopes = {};
        for (const [scopeKey, keyMap] of Object.entries(keyedScopesMap)) {
            if (keyMap.size > 0) {
                keyedScopes[scopeKey] = Array.from(keyMap.values());
            }
        }
        return {
            isSystemAdmin: false,
            all: hasAllScope,
            keyedScopes,
            dynamicScopes: Array.from(dynamicScopesSet),
            sources,
            issues
        };
    }
}
exports.DataScopeEvaluator = DataScopeEvaluator;
