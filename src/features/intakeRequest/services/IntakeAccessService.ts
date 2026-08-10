import {
  INTAKE_PERMISSION_ACTION_CODES,
  INTAKE_PERMISSION_ACTION_CODE_LIST,
  IntakePermissionActionCode,
} from '../constants';
import type {
  IAuthorizationPrincipalContext,
  IEffectivePermissionEvaluation,
  IPermissionPreviewUser,
  ISupportTeamMembershipProvider,
} from '@features/supportAccess/domain/models';
import type { AuthorizationService } from '@features/supportAccess/services/AuthorizationService';

export class IntakeAuthorizationError extends Error {
  public readonly code = 'FORBIDDEN';

  public constructor(public readonly actionCode: string) {
    super(`Bạn không có quyền thực hiện thao tác '${actionCode}'.`);
    this.name = 'IntakeAuthorizationError';
    Object.setPrototypeOf(this, IntakeAuthorizationError.prototype);
  }
}

export interface IIntakeAccessSnapshot {
  readonly context: IAuthorizationPrincipalContext;
  readonly evaluations: Readonly<Record<string, IEffectivePermissionEvaluation>>;
  can(actionCode: IntakePermissionActionCode): boolean;
  require(actionCode: IntakePermissionActionCode): void;
  hasAnyAccess: boolean;
}

export interface IIntakeActionAuthorizer {
  require(actionCode: IntakePermissionActionCode): void;
}

class IntakeAccessSnapshot implements IIntakeAccessSnapshot {
  public readonly hasAnyAccess: boolean;

  public constructor(
    public readonly context: IAuthorizationPrincipalContext,
    public readonly evaluations: Readonly<Record<string, IEffectivePermissionEvaluation>>,
  ) {
    this.hasAnyAccess = INTAKE_PERMISSION_ACTION_CODE_LIST.some((actionCode) => this.can(actionCode));
  }

  public can(actionCode: IntakePermissionActionCode): boolean {
    return this.evaluations[actionCode]?.decision === 'granted';
  }

  public require(actionCode: IntakePermissionActionCode): void {
    if (!this.can(actionCode)) throw new IntakeAuthorizationError(actionCode);
  }
}

export const createDeniedIntakeAccessSnapshot = (): IIntakeAccessSnapshot =>
  new IntakeAccessSnapshot({ userEmail: '', m365GroupIds: [], supportTeamKeys: [] }, {});

export class IntakeAccessService {
  public constructor(
    private readonly authorizationService: AuthorizationService,
    private readonly teamMembershipProvider: ISupportTeamMembershipProvider,
  ) {}

  public async resolve(
    userEmail: string,
    isSiteAdminFallback = false,
  ): Promise<IIntakeAccessSnapshot> {
    const normalizedEmail = userEmail.trim().toLowerCase();
    if (!normalizedEmail) {
      console.error('[INTAKE_ACCESS_RESOLVED]', JSON.stringify({
        timestamp: new Date().toISOString(),
        userEmail: '',
        decision: 'denied',
        reason: 'missing-user-email',
      }));
      return createDeniedIntakeAccessSnapshot();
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
    const evaluations = await this.authorizationService.evaluateActions(context, INTAKE_PERMISSION_ACTION_CODE_LIST);
    const snapshot = new IntakeAccessSnapshot(context, evaluations);

    console.info('[INTAKE_ACCESS_RESOLVED]', JSON.stringify({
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
      permissions: INTAKE_PERMISSION_ACTION_CODE_LIST.map((actionCode) => ({
        actionCode,
        decision: evaluations[actionCode]?.decision || 'denied',
        sources: evaluations[actionCode]?.sources?.map((source) => ({
          assignmentId: source.assignmentId,
          principalType: source.principalType,
          principalKey: source.principalKey,
          permissionSetCode: source.permissionSetCode,
        })) || [],
      })),
      grantedActions: INTAKE_PERMISSION_ACTION_CODE_LIST.filter((actionCode) => snapshot.can(actionCode)),
    }));

    return snapshot;
  }
}
