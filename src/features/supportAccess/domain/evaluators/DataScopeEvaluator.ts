import {
  PermissionAssignment,
  EffectiveDataScopeExpression,
  RawDataScopeConfig,
  PermissionGrantSource
} from '../models';

export class DataScopeEvaluator {
  public evaluateScope(assignments: PermissionAssignment[]): EffectiveDataScopeExpression {
    const sources: PermissionGrantSource[] = [];
    const keyedScopesMap: Record<string, Set<string>> = {};
    const dynamicScopesSet = new Set<'Own' | 'Assigned' | 'Participating'>();
    let hasAllScope = false;

    for (const assignment of assignments) {
      if (!assignment.isActive) {
        continue;
      }

      let parsedConfig: RawDataScopeConfig | null = null;
      try {
        parsedConfig = JSON.parse(assignment.dataScopeJson);
      } catch (_err) {
        // Skip corrupted JSON scopes safely
        continue;
      }

      if (!parsedConfig || !parsedConfig.scopeType) {
        continue;
      }

      const scopeType = parsedConfig.scopeType;
      const keys = Array.isArray(parsedConfig.keys) ? parsedConfig.keys : [];

      sources.push({
        assignmentId: assignment.id,
        principalType: assignment.principalType,
        principalKey: assignment.principalKey,
        permissionSetCode: assignment.permissionSetCode,
        grantedScopeType: scopeType,
        grantedKeys: keys.length > 0 ? keys : undefined
      });

      if (scopeType === 'All') {
        hasAllScope = true;
      } else if (
        scopeType === 'Own' ||
        scopeType === 'Assigned' ||
        scopeType === 'Participating'
      ) {
        dynamicScopesSet.add(scopeType);
      } else if (
        scopeType === 'Region' ||
        scopeType === 'Team' ||
        scopeType === 'Project' ||
        scopeType === 'Customer' ||
        scopeType === 'Technology' ||
        scopeType === 'SLA' ||
        scopeType === 'Severity'
      ) {
        if (!keyedScopesMap[scopeType]) {
          keyedScopesMap[scopeType] = new Set<string>();
        }
        for (const k of keys) {
          if (k && k.trim()) {
            keyedScopesMap[scopeType].add(k.trim());
          }
        }
      }
    }

    const keyedScopes: EffectiveDataScopeExpression['keyedScopes'] = {};
    for (const [scopeKey, keySet] of Object.entries(keyedScopesMap)) {
      if (keySet.size > 0) {
        (keyedScopes as Record<string, string[]>)[scopeKey] = Array.from(keySet);
      }
    }

    return {
      isSystemAdmin: false,
      all: hasAllScope,
      keyedScopes,
      dynamicScopes: Array.from(dynamicScopesSet),
      sources
    };
  }
}
