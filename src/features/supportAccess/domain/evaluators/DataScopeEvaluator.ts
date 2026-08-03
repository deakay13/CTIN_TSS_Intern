import {
  PermissionAssignment,
  EffectiveDataScopeExpression,
  PermissionGrantSource,
  DataScopeEvaluationIssue
} from '../models';
import { DATA_SCOPE_TYPES, DYNAMIC_DATA_SCOPE_TYPES } from '../../constants';
import { DataScopeConfigValidator } from '../policies/DataScopeConfigValidator';

export class DataScopeEvaluator {
  public evaluateScope(assignments: PermissionAssignment[]): EffectiveDataScopeExpression {
    const sources: PermissionGrantSource[] = [];
    const issues: DataScopeEvaluationIssue[] = [];
    type KeyedScopeType = keyof EffectiveDataScopeExpression['keyedScopes'];
    type DynamicScopeType = EffectiveDataScopeExpression['dynamicScopes'][number];
    const keyedScopesMap: Partial<Record<KeyedScopeType, Map<string, string>>> = {};
    const dynamicScopesSet = new Set<DynamicScopeType>();
    let hasAllScope = false;

    for (const assignment of assignments) {
      if (!assignment.isActive) {
        continue;
      }

      const validation = DataScopeConfigValidator.parse(assignment.dataScopeJson);
      if (!validation.isValid) {
        issues.push({ assignmentId: assignment.id, ...(validation as { issue: Omit<DataScopeEvaluationIssue, 'assignmentId'> }).issue });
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

      if (scopeType === DATA_SCOPE_TYPES.ALL) {
        hasAllScope = true;
      } else if ((DYNAMIC_DATA_SCOPE_TYPES as readonly string[]).indexOf(scopeType) >= 0) {
        dynamicScopesSet.add(scopeType as DynamicScopeType);
      } else {
        const keyedScopeType = scopeType as KeyedScopeType;
        if (!keyedScopesMap[keyedScopeType]) {
          keyedScopesMap[keyedScopeType] = new Map<string, string>();
        }
        for (const k of keys) {
          if (k && k.trim()) {
            keyedScopesMap[keyedScopeType]!.set(k.trim().toLowerCase(), k.trim());
          }
        }
      }
    }

    const keyedScopes: EffectiveDataScopeExpression['keyedScopes'] = {};
    for (const [scopeKey, keyMap] of Object.entries(keyedScopesMap)) {
      if (keyMap.size > 0) {
        (keyedScopes as Record<string, string[]>)[scopeKey] = Array.from(keyMap.values());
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
