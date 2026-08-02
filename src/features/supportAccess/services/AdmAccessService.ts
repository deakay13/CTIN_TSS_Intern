import {
  ADM_PERMISSION_ACTION_CODES,
  PERMISSION_ACTION_CODES,
} from '../constants';
import type {
  IAuthorizationPrincipalContext,
  IEffectivePermissionEvaluation,
  IPermissionPreviewUser,
  ISupportTeamMembershipProvider,
} from '../domain/models';
import { AuthorizationService } from './AuthorizationService';

export class AdmAuthorizationError extends Error {
  public readonly code = 'FORBIDDEN';

  public constructor(public readonly actionCode: string) {
    super(`Bạn không có quyền thực hiện thao tác '${actionCode}'.`);
    this.name = 'AdmAuthorizationError';
    Object.setPrototypeOf(this, AdmAuthorizationError.prototype);
  }
}

export interface IAdmAccessSnapshot {
  readonly context: IAuthorizationPrincipalContext;
  readonly evaluations: Readonly<Record<string, IEffectivePermissionEvaluation>>;
  can(actionCode: string): boolean;
  require(actionCode: string): void;
  hasAnyAccess: boolean;
  canReadEmployees: boolean;
  canSynchronizeEmployees: boolean;
  canManageTeams: boolean;
  canManageRouting: boolean;
  canEvaluateRouting: boolean;
  canManageRoles: boolean;
  canPreviewPermissions: boolean;
}

export interface IAdmActionAuthorizer {
  require(actionCode: string): void;
}

class AdmAccessSnapshot implements IAdmAccessSnapshot {
  public readonly hasAnyAccess: boolean;
  public readonly canReadEmployees: boolean;
  public readonly canSynchronizeEmployees: boolean;
  public readonly canManageTeams: boolean;
  public readonly canManageRouting: boolean;
  public readonly canEvaluateRouting: boolean;
  public readonly canManageRoles: boolean;
  public readonly canPreviewPermissions: boolean;

  public constructor(
    public readonly context: IAuthorizationPrincipalContext,
    public readonly evaluations: Readonly<Record<string, IEffectivePermissionEvaluation>>,
  ) {
    this.canReadEmployees = this.can(PERMISSION_ACTION_CODES.ADM_EMPLOYEE_READ);
    this.canSynchronizeEmployees = this.can(PERMISSION_ACTION_CODES.ADM_EMPLOYEE_SYNC);
    this.canManageTeams = this.can(PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE);
    this.canManageRouting = this.can(PERMISSION_ACTION_CODES.ADM_ROUTING_MANAGE);
    this.canEvaluateRouting = this.can(PERMISSION_ACTION_CODES.ADM_ROUTING_EVALUATE);
    this.canManageRoles = this.can(PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES);
    this.canPreviewPermissions = this.can(PERMISSION_ACTION_CODES.ADM_PERMISSION_VIEW);
    this.hasAnyAccess = (ADM_PERMISSION_ACTION_CODES as readonly string[]).some((actionCode) => this.can(actionCode));
  }

  public can(actionCode: string): boolean {
    return this.evaluations[actionCode]?.decision === 'granted';
  }

  public require(actionCode: string): void {
    if (!this.can(actionCode)) throw new AdmAuthorizationError(actionCode);
  }
}

export const createDeniedAdmAccessSnapshot = (): IAdmAccessSnapshot =>
  new AdmAccessSnapshot({ userEmail: '', m365GroupIds: [], supportTeamKeys: [] }, {});

export class AdmAccessService {
  public constructor(
    private readonly authorizationService: AuthorizationService,
    private readonly teamMembershipProvider: ISupportTeamMembershipProvider,
  ) {}

  public async resolve(
    userEmail: string,
    isSiteAdminFallback = false,
  ): Promise<IAdmAccessSnapshot> {
    const normalizedEmail = userEmail.trim().toLowerCase();
    if (!normalizedEmail) {
      console.warn('[ADM_ACCESS_RESOLVED]', JSON.stringify({
        timestamp: new Date().toISOString(),
        userEmail: '',
        decision: 'denied',
        reason: 'missing-user-email',
      }));
      return createDeniedAdmAccessSnapshot();
    }

    const user: IPermissionPreviewUser = {
      id: normalizedEmail,
      email: normalizedEmail,
      displayName: normalizedEmail,
      status: 'active',
    };
    const teams = await this.teamMembershipProvider.getActiveTeamsForUser(user);
    const context: IAuthorizationPrincipalContext = {
      userEmail: normalizedEmail,
      m365GroupIds: [],
      supportTeamKeys: teams.map((team) => team.key),
      isSiteAdminFallback,
    };
    const evaluations = await this.authorizationService.evaluateActions(context, ADM_PERMISSION_ACTION_CODES);
    const snapshot = new AdmAccessSnapshot(context, evaluations);

    console.info('[ADM_ACCESS_RESOLVED]', JSON.stringify({
      timestamp: new Date().toISOString(),
      userEmail: normalizedEmail,
      principals: {
        user: normalizedEmail,
        supportTeams: context.supportTeamKeys,
        m365Groups: {
          status: 'unavailable',
          reason: 'not-implemented-in-this-release',
        },
      },
      siteAdminBootstrap: isSiteAdminFallback,
      permissions: (ADM_PERMISSION_ACTION_CODES as readonly string[]).map((actionCode) => ({
        actionCode,
        decision: evaluations[actionCode].decision,
        sources: evaluations[actionCode].sources.map((source) => ({
          assignmentId: source.assignmentId,
          principalType: source.principalType,
          principalKey: source.principalKey,
          permissionSetCode: source.permissionSetCode,
        })),
      })),
      grantedActions: (ADM_PERMISSION_ACTION_CODES as readonly string[]).filter((actionCode) => snapshot.can(actionCode)),
    }));

    return snapshot;
  }
}
