import { AuthorizationPolicy } from "@features/supportAccess/domain/policies/AuthorizationPolicy";
import type {
  IAuthorizationPrincipalContext,
  IDataScopeResourceSnapshot,
  IEffectivePermissionEvaluation,
  IPermissionPreviewUser,
  ISupportTeamMembershipProvider,
} from "@features/supportAccess/domain/models";
import type { AuthorizationService } from "@features/supportAccess/services";
import type { ITicketCommunicationAuthorizationPort } from "@features/ticketCommunication/contracts/TicketCommunicationPorts";

export class TicketCommunicationAuthorizationAdapter implements ITicketCommunicationAuthorizationPort {
  private readonly policy = new AuthorizationPolicy();
  public constructor(
    private readonly authorization: Pick<AuthorizationService, "evaluateActions">,
    private readonly teams: Pick<ISupportTeamMembershipProvider, "getActiveTeamsForUser">,
  ) {}

  public async can(input: Parameters<ITicketCommunicationAuthorizationPort["can"]>[0]): Promise<boolean> {
    const actorEmail = input.actorEmail.trim().toLowerCase();
    if (!actorEmail) return false;
    const user: IPermissionPreviewUser = { id: actorEmail, email: actorEmail, displayName: actorEmail, status: "active" };
    const memberships = await this.teams.getActiveTeamsForUser(user);
    const context: IAuthorizationPrincipalContext = {
      userEmail: actorEmail,
      m365GroupIds: [],
      supportTeamKeys: memberships.filter((item) => item.status === "active").map((item) => item.key),
      isSiteAdminFallback: false,
    };
    const evaluations = await this.authorization.evaluateActions(context, [input.action]);
    const evaluation = evaluations[input.action] as IEffectivePermissionEvaluation | undefined;
    if (!evaluation || evaluation.decision !== "granted" || evaluation.issues.length || evaluation.effectiveScope.issues.length) return false;
    const resource: IDataScopeResourceSnapshot = {
      id: input.ticket.ticketId,
      regionKey: input.ticket.regionKey,
      assignedTeamKey: input.ticket.assignedTeamKey,
      projectKey: input.ticket.projectKey || String(input.ticket.projectId || ""),
      customerKey: input.ticket.customerKey || String(input.ticket.customerId || ""),
      primaryAssigneeEmail: input.ticket.ownerEmail,
      participantEmails: input.ticket.participantEmails ? [...input.ticket.participantEmails] : undefined,
    };
    return this.policy.isResourceAllowed(resource, evaluation.effectiveScope, actorEmail);
  }
}
