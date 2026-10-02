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
  private allAssignmentsRequest?: ReturnType<IPermissionAssignmentRepository['getAllAssignments']>;
  private permissionSetsRequest?: ReturnType<IPermissionSetRepository['getPermissionSets']>;
  private readonly principalAssignmentRequests = new Map<
    string,
    ReturnType<IPermissionAssignmentRepository['getAssignmentsByPrincipals']>
  >();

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
      this.getAllAssignments(),
      this.getAssignmentsByPrincipals(principalKeys),
      this.getPermissionSets(),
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

  private getAllAssignments(): ReturnType<IPermissionAssignmentRepository['getAllAssignments']> {
    if (!this.allAssignmentsRequest) {
      const request = this.assignmentRepo.getAllAssignments();
      this.allAssignmentsRequest = request;
      void request.then(
        () => { if (this.allAssignmentsRequest === request) this.allAssignmentsRequest = undefined; },
        () => { if (this.allAssignmentsRequest === request) this.allAssignmentsRequest = undefined; },
      );
    }
    return this.allAssignmentsRequest;
  }

  private getPermissionSets(): ReturnType<IPermissionSetRepository['getPermissionSets']> {
    if (!this.permissionSetsRequest) {
      const request = this.setRepo.getPermissionSets();
      this.permissionSetsRequest = request;
      void request.then(
        () => { if (this.permissionSetsRequest === request) this.permissionSetsRequest = undefined; },
        () => { if (this.permissionSetsRequest === request) this.permissionSetsRequest = undefined; },
      );
    }
    return this.permissionSetsRequest;
  }

  private getAssignmentsByPrincipals(
    principalKeys: string[],
  ): ReturnType<IPermissionAssignmentRepository['getAssignmentsByPrincipals']> {
    const cacheKey = principalKeys.slice().sort().join('\u0000');
    const existing = this.principalAssignmentRequests.get(cacheKey);
    if (existing) return existing;

    const request = this.assignmentRepo.getAssignmentsByPrincipals(principalKeys);
    this.principalAssignmentRequests.set(cacheKey, request);
    void request.then(
      () => { if (this.principalAssignmentRequests.get(cacheKey) === request) this.principalAssignmentRequests.delete(cacheKey); },
      () => { if (this.principalAssignmentRequests.get(cacheKey) === request) this.principalAssignmentRequests.delete(cacheKey); },
    );
    return request;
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
