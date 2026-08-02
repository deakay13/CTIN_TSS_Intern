import {
  IPermissionActionRepository,
  IPermissionSetRepository,
  IPermissionAssignmentRepository
} from '../repositories/interfaces';
import { PrincipalResolver } from '../domain/evaluators/PrincipalResolver';
import { EffectivePermissionEvaluator } from '../domain/evaluators/EffectivePermissionEvaluator';
import { AuthorizationPolicy } from '../domain/policies/AuthorizationPolicy';
import { AntiLockoutPolicy } from '../domain/policies/AntiLockoutPolicy';
import {
  EffectiveDataScopeExpression,
  IEffectivePermissionEvaluation,
  IAuthorizationPrincipalContext,
  IDataScopeResourceSnapshot,
} from '../domain/models';
import { SYSTEM_ADMIN_SET_CODE } from '../constants';

export class AuthorizationService {
  private readonly principalResolver = new PrincipalResolver();
  private readonly effectivePermissionEvaluator = new EffectivePermissionEvaluator();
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
    return (await this.evaluateAction(context, actionCode)).effectiveScope;
  }

  public async evaluateAction(
    context: IAuthorizationPrincipalContext,
    actionCode: string,
  ): Promise<IEffectivePermissionEvaluation> {
    const results = await this.evaluateActions(context, [actionCode]);
    return results[actionCode];
  }

  public async evaluateActions(
    context: IAuthorizationPrincipalContext,
    actionCodes: readonly string[],
  ): Promise<Record<string, IEffectivePermissionEvaluation>> {
    const principals = this.principalResolver.resolvePrincipals(context);
    const principalKeys = principals.map((principal) => principal.key);
    const [allAssignments, knownAssignments, permissionSets] = await Promise.all([
      this.assignmentRepo.getAllAssignments(),
      this.assignmentRepo.getAssignmentsByPrincipals(principalKeys),
      this.setRepo.getPermissionSets(),
    ]);
    const hasActiveSystemAdminAssignment = allAssignments.some(
      (assignment) => assignment.isActive && assignment.permissionSetCode === SYSTEM_ADMIN_SET_CODE,
    );
    const uniqueActionCodes = Array.from(new Set(actionCodes));
    const result: Record<string, IEffectivePermissionEvaluation> = {};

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
