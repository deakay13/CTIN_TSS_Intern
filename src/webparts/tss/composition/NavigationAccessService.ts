import { REPORT_PERMISSION_ACTION_CODES } from "@features/reporting/constants";
import type {
  IEffectivePermissionEvaluation,
  IPermissionPreviewUser,
  ISupportTeamMembershipProvider,
} from "@features/supportAccess/domain/models";
import type { AuthorizationService } from "@features/supportAccess/services";
import { SLA_PERMISSION_ACTION_CODES } from "@features/supportSla/constants";

export interface INavigationReadAccess {
  readonly reportView: boolean;
  readonly slaView: boolean;
}

const isGranted = (evaluation: IEffectivePermissionEvaluation | undefined): boolean =>
  evaluation?.decision === "granted" && evaluation.issues.length === 0;

/** Resolves view permissions that do not yet have an app-wide access context. */
export class NavigationAccessService {
  public constructor(
    private readonly authorizationService: Pick<AuthorizationService, "evaluateActions">,
    private readonly teamMembershipProvider: ISupportTeamMembershipProvider,
  ) {}

  public async resolve(userEmail: string): Promise<INavigationReadAccess> {
    const normalizedEmail = userEmail.trim().toLowerCase();
    if (!normalizedEmail) return { reportView: false, slaView: false };

    const user: IPermissionPreviewUser = {
      id: normalizedEmail,
      email: normalizedEmail,
      displayName: normalizedEmail,
      status: "active",
    };
    const teams = await this.teamMembershipProvider.getActiveTeamsForUser(user);
    const evaluations = await this.authorizationService.evaluateActions({
      userEmail: normalizedEmail,
      m365GroupIds: [],
      supportTeamKeys: teams.map((team) => team.key),
    }, [
      REPORT_PERMISSION_ACTION_CODES.view,
      SLA_PERMISSION_ACTION_CODES.view,
    ]);

    return {
      reportView: isGranted(evaluations[REPORT_PERMISSION_ACTION_CODES.view]),
      slaView: isGranted(evaluations[SLA_PERMISSION_ACTION_CODES.view]),
    };
  }
}
