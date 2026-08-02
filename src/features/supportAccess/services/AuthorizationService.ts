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
    const principals = this.principalResolver.resolvePrincipals(context);
    const principalKeys = principals.map(p => p.key);

    const allAssignments = await this.assignmentRepo.getAllAssignments();
    const userAssignments = await this.assignmentRepo.getAssignmentsByPrincipals(principalKeys);

    const sets = await this.setRepo.getPermissionSets();
    const hasActiveSystemAdminAssignment = allAssignments.some(
      (assignment) => assignment.isActive && assignment.permissionSetCode === SYSTEM_ADMIN_SET_CODE
    );

    return this.effectivePermissionEvaluator.evaluate({
      actionCode,
      permissionSets: sets,
      knownAssignments: userAssignments,
      m365ImpactAssignments: [],
      hasActiveSystemAdminAssignment,
      isSiteAdminFallback: context.isSiteAdminFallback === true,
    }).effectiveScope;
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
