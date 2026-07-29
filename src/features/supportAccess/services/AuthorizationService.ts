import {
  IPermissionActionRepository,
  IPermissionSetRepository,
  IPermissionAssignmentRepository
} from '../repositories/interfaces';
import { PrincipalResolver } from '../domain/evaluators/PrincipalResolver';
import { DataScopeEvaluator } from '../domain/evaluators/DataScopeEvaluator';
import { AuthorizationPolicy, TicketEntitySample } from '../domain/policies/AuthorizationPolicy';
import { AntiLockoutPolicy } from '../domain/policies/AntiLockoutPolicy';
import { EffectiveDataScopeExpression, PermissionAssignment } from '../domain/models';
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
    userEmail: string,
    actionCode: string,
    m365GroupIds: string[] = [],
    isSiteAdminFallback: boolean = false
  ): Promise<EffectiveDataScopeExpression> {
    const principals = this.principalResolver.resolvePrincipals(
      userEmail,
      m365GroupIds,
      [] // SupportTeam resolver returns empty until Phase 2
    );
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

    if (isUserAdminAssignment || (activeAdminAssignments.length === 0 && isSiteAdminFallback)) {
      return {
        isSystemAdmin: true,
        all: true,
        keyedScopes: {},
        dynamicScopes: [],
        sources: [
          {
            assignmentId: 0,
            principalType: 'User',
            principalKey: userEmail,
            permissionSetCode: SYSTEM_ADMIN_SET_CODE,
            grantedScopeType: 'All'
          }
        ]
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

  public async isEntityAllowed(
    entity: TicketEntitySample,
    userEmail: string,
    actionCode: string,
    m365GroupIds: string[] = []
  ): Promise<boolean> {
    const scopeExpr = await this.getEffectiveDataScope(userEmail, actionCode, m365GroupIds);
    return this.authorizationPolicy.isEntityAllowed(entity, scopeExpr, userEmail);
  }

  public async deactivateAssignment(assignmentId: number | string): Promise<void> {
    const allAssignments = await this.assignmentRepo.getAllAssignments();
    this.antiLockoutPolicy.validateAssignmentDeactivation(assignmentId, allAssignments);
    await this.assignmentRepo.deactivateAssignment(assignmentId);
  }
}
