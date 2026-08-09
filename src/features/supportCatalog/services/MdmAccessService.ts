import {
  MDM_PERMISSION_ACTION_CODES,
  MDM_PERMISSION_ACTION_CODE_LIST,
  MdmPermissionActionCode,
} from '../constants';
import type {
  IAuthorizationPrincipalContext,
  IEffectivePermissionEvaluation,
  IPermissionPreviewUser,
  ISupportTeamMembershipProvider,
} from '@features/supportAccess/domain/models';
import type { AuthorizationService } from '@features/supportAccess/services/AuthorizationService';

export class MdmAuthorizationError extends Error {
  public readonly code = 'FORBIDDEN';

  public constructor(public readonly actionCode: string) {
    super(`Bạn không có quyền thực hiện thao tác '${actionCode}'.`);
    this.name = 'MdmAuthorizationError';
    Object.setPrototypeOf(this, MdmAuthorizationError.prototype);
  }
}

export interface IMdmAccessSnapshot {
  readonly context: IAuthorizationPrincipalContext;
  readonly evaluations: Readonly<Record<string, IEffectivePermissionEvaluation>>;
  can(actionCode: MdmPermissionActionCode): boolean;
  require(actionCode: MdmPermissionActionCode): void;
  hasAnyAccess: boolean;
}

export interface IMdmActionAuthorizer {
  require(actionCode: MdmPermissionActionCode): void;
}

class MdmAccessSnapshot implements IMdmAccessSnapshot {
  public readonly hasAnyAccess: boolean;

  public constructor(
    public readonly context: IAuthorizationPrincipalContext,
    public readonly evaluations: Readonly<Record<string, IEffectivePermissionEvaluation>>,
  ) {
    this.hasAnyAccess = MDM_PERMISSION_ACTION_CODE_LIST.some((actionCode) => this.can(actionCode));
  }

  public can(actionCode: MdmPermissionActionCode): boolean {
    return this.evaluations[actionCode]?.decision === 'granted';
  }

  public require(actionCode: MdmPermissionActionCode): void {
    if (!this.can(actionCode)) throw new MdmAuthorizationError(actionCode);
  }
}

export const createDeniedMdmAccessSnapshot = (): IMdmAccessSnapshot =>
  new MdmAccessSnapshot({ userEmail: '', m365GroupIds: [], supportTeamKeys: [] }, {});

export class MdmAccessService {
  public constructor(
    private readonly authorizationService: AuthorizationService,
    private readonly teamMembershipProvider: ISupportTeamMembershipProvider,
  ) {}

  public async resolve(
    userEmail: string,
    isSiteAdminFallback = false,
  ): Promise<IMdmAccessSnapshot> {
    const normalizedEmail = userEmail.trim().toLowerCase();
    if (!normalizedEmail) {
      console.warn('[MDM_ACCESS_RESOLVED]', JSON.stringify({
        timestamp: new Date().toISOString(),
        userEmail: '',
        decision: 'denied',
        reason: 'missing-user-email',
      }));
      return createDeniedMdmAccessSnapshot();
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
    const evaluations = await this.authorizationService.evaluateActions(context, MDM_PERMISSION_ACTION_CODE_LIST);
    const snapshot = new MdmAccessSnapshot(context, evaluations);

    console.info('[MDM_ACCESS_RESOLVED]', JSON.stringify({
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
      permissions: MDM_PERMISSION_ACTION_CODE_LIST.map((actionCode) => ({
        actionCode,
        decision: evaluations[actionCode]?.decision || 'denied',
        sources: evaluations[actionCode]?.sources?.map((source) => ({
          assignmentId: source.assignmentId,
          principalType: source.principalType,
          principalKey: source.principalKey,
          permissionSetCode: source.permissionSetCode,
        })) || [],
      })),
      grantedActions: MDM_PERMISSION_ACTION_CODE_LIST.filter((actionCode) => snapshot.can(actionCode)),
    }));

    return snapshot;
  }
}
