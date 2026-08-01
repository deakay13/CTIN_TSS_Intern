import {
  IPermissionActionRepository,
  IPermissionSetRepository,
  IPermissionAssignmentRepository
} from '../repositories/interfaces';
import { PrincipalResolver } from '../domain/evaluators/PrincipalResolver';
import { DataScopeEvaluator } from '../domain/evaluators/DataScopeEvaluator';
import { AuthorizationPolicy } from '../domain/policies/AuthorizationPolicy';
import { AntiLockoutPolicy } from '../domain/policies/AntiLockoutPolicy';
import {
  EffectiveDataScopeExpression,
  IAuthorizationPrincipalContext,
  IDataScopeResourceSnapshot,
  PermissionAssignment
} from '../domain/models';
import { SYSTEM_ADMIN_SET_CODE } from '../constants';

export class AuthorizationService {
  private readonly principalResolver = new PrincipalResolver();
  private readonly dataScopeEvaluator = new DataScopeEvaluator();
  private readonly authorizationPolicy = new AuthorizationPolicy();
  private readonly antiLockoutPolicy = new AntiLockoutPolicy();

  constructor(
    private readonly actionRepo: IPermissionActionRepository,
    private readonly setRepo: IPermissionSetRepository,
    private readonly assignmentRepo: IPermissionAssignmentRepository
  ) {}

  public async getEffectiveDataScope(
    context: IAuthorizationPrincipalContext,
    actionCode: string
  ): Promise<EffectiveDataScopeExpression> {
    const principals = this.principalResolver.resolvePrincipals(context);
    const principalKeys = principals.map(p => p.key);

    const allAssignments = await this.assignmentRepo.getAllAssignments();
    const userAssignments = await this.assignmentRepo.getAssignmentsByPrincipals(principalKeys);

    // SystemAdmin Bypass: check if user has an active ADM_SYS_ADMIN assignment
    const isUserAdminAssignment = userAssignments.some(
      a => a.permissionSetCode === SYSTEM_ADMIN_SET_CODE
    );

    // Bootstrap Fallback: if no admin exists in DB and caller is Site Collection Admin
    const activeAdminAssignments = allAssignments.filter(
      a => a.isActive && a.permissionSetCode === SYSTEM_ADMIN_SET_CODE
    );

    if (isUserAdminAssignment || (activeAdminAssignments.length === 0 && context.isSiteAdminFallback === true)) {
      return {
        isSystemAdmin: true,
        all: true,
        keyedScopes: {},
        dynamicScopes: [],
        sources: [
          {
            assignmentId: 0,
            principalType: 'User',
            principalKey: context.userEmail,
            permissionSetCode: SYSTEM_ADMIN_SET_CODE,
            grantedScopeType: 'All'
          }
        ],
        issues: []
      };
    }


    // Filter assignments that belong to a PermissionSet containing the target actionCode
    const sets = await this.setRepo.getPermissionSets();
    const setMap = new Map(sets.map(s => [s.permissionSetCode, s]));

    const matchingAssignments: PermissionAssignment[] = [];
    for (const assignment of userAssignments) {
      const setDef = setMap.get(assignment.permissionSetCode);
      if (setDef && setDef.actionCodes.includes(actionCode)) {
        matchingAssignments.push(assignment);
      }
    }

    return this.dataScopeEvaluator.evaluateScope(matchingAssignments);
  }

  public async isResourceAllowed(
    resource: IDataScopeResourceSnapshot,
    context: IAuthorizationPrincipalContext,
    actionCode: string
  ): Promise<boolean> {
    const scopeExpr = await this.getEffectiveDataScope(context, actionCode);
    return this.authorizationPolicy.isResourceAllowed(resource, scopeExpr, context.userEmail);
  }

  public async deactivateAssignment(assignmentId: number | string): Promise<void> {
    const allAssignments = await this.assignmentRepo.getAllAssignments();
    this.antiLockoutPolicy.validateAssignmentDeactivation(assignmentId, allAssignments);
    await this.assignmentRepo.deactivateAssignment(assignmentId);
  }
}
