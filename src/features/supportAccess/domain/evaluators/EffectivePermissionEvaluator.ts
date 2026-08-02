import { SYSTEM_ADMIN_SET_CODE } from '../../constants';
import {
  EffectiveDataScopeExpression,
  IEffectivePermissionEvaluation,
  PermissionAssignment,
  PermissionSet,
} from '../models';
import { DataScopeEvaluator } from './DataScopeEvaluator';

export interface IEffectivePermissionEvaluationInput {
  actionCode: string;
  permissionSets: PermissionSet[];
  knownAssignments: PermissionAssignment[];
  m365ImpactAssignments: PermissionAssignment[];
  hasActiveSystemAdminAssignment: boolean;
  isSiteAdminFallback: boolean;
}

export class EffectivePermissionEvaluator {
  private readonly dataScopeEvaluator = new DataScopeEvaluator();

  public evaluate(input: IEffectivePermissionEvaluationInput): IEffectivePermissionEvaluation {
    const activeKnownAssignments = input.knownAssignments.filter((assignment) => assignment.isActive);
    const knownSystemAdmin = activeKnownAssignments.find(
      (assignment) => assignment.permissionSetCode === SYSTEM_ADMIN_SET_CODE
    );

    if (knownSystemAdmin || (!input.hasActiveSystemAdminAssignment && input.isSiteAdminFallback)) {
      const effectiveScope: EffectiveDataScopeExpression = {
        isSystemAdmin: true,
        all: true,
        keyedScopes: {},
        dynamicScopes: [],
        sources: [
          {
            assignmentId: knownSystemAdmin ? knownSystemAdmin.id : 0,
            principalType: knownSystemAdmin ? knownSystemAdmin.principalType : 'User',
            principalKey: knownSystemAdmin ? knownSystemAdmin.principalKey : '',
            permissionSetCode: SYSTEM_ADMIN_SET_CODE,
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
    const matchingKnownAssignments = activeKnownAssignments.filter((assignment) =>
      this.assignmentAllowsAction(assignment, input.actionCode, setByCode)
    );
    const effectiveScope = this.dataScopeEvaluator.evaluateScope(matchingKnownAssignments);

    if (effectiveScope.sources.length > 0) {
      return {
        decision: 'granted',
        effectiveScope,
        sources: effectiveScope.sources,
        issues: effectiveScope.issues,
      };
    }

    const hasM365Impact = input.m365ImpactAssignments.some(
      (assignment) => assignment.isActive && this.assignmentAllowsAction(assignment, input.actionCode, setByCode)
    );

    return {
      decision: hasM365Impact ? 'indeterminate' : 'denied',
      effectiveScope,
      sources: effectiveScope.sources,
      issues: effectiveScope.issues,
    };
  }

  private assignmentAllowsAction(
    assignment: PermissionAssignment,
    actionCode: string,
    setByCode: Map<string, PermissionSet>
  ): boolean {
    const permissionSet = setByCode.get(assignment.permissionSetCode);
    return Boolean(permissionSet && permissionSet.actionCodes.indexOf(actionCode) >= 0);
  }
}
