import type { AuthorizationService } from "@features/supportAccess/services";
import type {
  IAuthorizationPrincipalContext,
  IPermissionPreviewUser,
  ISupportTeamMembershipProvider,
} from "@features/supportAccess/domain/models";

import {
  TICKET_PERMISSION_ACTION_CODE_LIST,
  type ITicketAuthorizationDecision,
  type ITicketAuthorizationSnapshot,
  type ITicketRuntimeAccess,
  type TicketPermissionActionCode,
} from "../../contracts/TicketAuthorization";

type AuthorizationEvaluator = Pick<AuthorizationService, "evaluateActions">;

/** Resolves one immutable RBAC v2 snapshot for the TKT runtime. */
export default class TicketRuntimeAccessResolver {
  private readonly snapshots = new Map<string, Promise<ITicketRuntimeAccess>>();

  public constructor(
    private readonly authorizationService: AuthorizationEvaluator,
    private readonly teamMembershipProvider: ISupportTeamMembershipProvider,
  ) {}

  public async resolve(userEmail: string): Promise<ITicketRuntimeAccess> {
    const normalizedEmail = userEmail.trim().toLowerCase();
    if (!normalizedEmail) throw new Error("TKT_RBAC_ACTOR_REQUIRED");

    const existing = this.snapshots.get(normalizedEmail);
    if (existing) return existing;

    const request = this.resolveSnapshot(normalizedEmail).catch((error) => {
      this.snapshots.delete(normalizedEmail);
      throw error;
    });
    this.snapshots.set(normalizedEmail, request);
    return request;
  }

  /** Drops the cached snapshot so assignment or membership revocation is visible after an explicit refresh. */
  public async refresh(userEmail: string): Promise<ITicketRuntimeAccess> {
    const normalizedEmail = userEmail.trim().toLowerCase();
    if (!normalizedEmail) throw new Error("TKT_RBAC_ACTOR_REQUIRED");
    this.snapshots.delete(normalizedEmail);
    return this.resolve(normalizedEmail);
  }

  private async resolveSnapshot(userEmail: string): Promise<ITicketRuntimeAccess> {
    const user: IPermissionPreviewUser = {
      id: userEmail,
      email: userEmail,
      displayName: userEmail,
      status: "active",
    };
    const teams = await this.teamMembershipProvider.getActiveTeamsForUser(user);
    const context: IAuthorizationPrincipalContext = {
      userEmail,
      m365GroupIds: [],
      supportTeamKeys: teams.map((team) => team.key),
      isSiteAdminFallback: false,
    };
    const evaluations = await this.authorizationService.evaluateActions(
      context,
      TICKET_PERMISSION_ACTION_CODE_LIST,
    );
    const decisions = TICKET_PERMISSION_ACTION_CODE_LIST.reduce<
      Record<TicketPermissionActionCode, ITicketAuthorizationDecision>
    >((result, action) => {
      const evaluation = evaluations[action];
      result[action] = evaluation
        ? this.freeze({
          action,
          allowed: evaluation.decision === "granted" && evaluation.effectiveScope.issues.length === 0,
          decision: evaluation.decision,
          effectiveScope: evaluation.effectiveScope,
          sources: evaluation.sources,
          issues: evaluation.issues,
        })
        : this.deniedDecision(action);
      return result;
    }, {} as Record<TicketPermissionActionCode, ITicketAuthorizationDecision>);

    const snapshot = this.freeze({
      principalEmail: userEmail,
      decisions: this.freeze(decisions),
      resolvedAt: Date.now(),
    }) as ITicketAuthorizationSnapshot;



    return {
      snapshot,
      canAction: (action: TicketPermissionActionCode): boolean => snapshot.decisions[action]?.allowed === true,
      assertActionAllowed: async (action: TicketPermissionActionCode): Promise<void> => {
        if (!snapshot.decisions[action]?.allowed) throw new Error("TKT_PERMISSION_DENIED");
      },
    };
  }

  private deniedDecision(action: TicketPermissionActionCode): ITicketAuthorizationDecision {
    return this.freeze({
      action,
      allowed: false,
      decision: "denied",
      effectiveScope: this.freeze({
        isSystemAdmin: false,
        all: false,
        keyedScopes: this.freeze({}),
        dynamicScopes: this.freeze([]),
        sources: this.freeze([]),
        issues: this.freeze([]),
      }),
      sources: this.freeze([]),
      issues: this.freeze([]),
    });
  }

  private freeze<T>(value: T): T {
    if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
    Object.values(value as Record<string, unknown>).forEach((child) => this.freeze(child));
    return Object.freeze(value);
  }
}
