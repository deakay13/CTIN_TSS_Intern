import type { ITicketActor, ITicketReadModel } from "../../contracts/ITicketContracts";
import type { ITicketWorkflowCapabilities } from "../../contracts/ITicketDependencyGateways";
import type { ITicketAccessGateway } from "../../contracts/ITicketDependencyGateways";
import { TICKET_PERMISSION_ACTION_CODES, type TicketPermissionActionCode } from "../../contracts/TicketAuthorization";

const DENIED_CAPABILITIES: Readonly<Record<string, boolean>> = {
  canTriage: false,
  canAssign: false,
  canWork: false,
  canWait: false,
  canResolve: false,
  canApprove: false,
  canReject: false,
  canClose: false,
  canReopen: false,
  canCancel: false,
  canEscalate: false,
  canWorklog: false,
  canMilestone: false,
  canUpdateResolutionContent: false,
  canCorrectWorklog: false,
  canCorrectScope: false,
};

export class SharePointTicketWorkflowCapabilities implements ITicketWorkflowCapabilities {
  public constructor(private readonly access?: ITicketAccessGateway) {}

  public async get(
    actor: ITicketActor,
    ticket: ITicketReadModel,
  ): Promise<Readonly<Record<string, boolean>>> {
    return (await this.getMany(actor, [ticket]))[0] || DENIED_CAPABILITIES;
  }

  public async getMany(
    actor: ITicketActor,
    tickets: readonly ITicketReadModel[],
  ): Promise<readonly Readonly<Record<string, boolean>>[]> {
    if (!actor || !tickets.length || !this.access?.canPerformMany) return tickets.map(() => DENIED_CAPABILITIES);
    const actions: readonly TicketPermissionActionCode[] = [
      TICKET_PERMISSION_ACTION_CODES.triage, TICKET_PERMISSION_ACTION_CODES.assign,
      TICKET_PERMISSION_ACTION_CODES.reassign, TICKET_PERMISSION_ACTION_CODES.statusUpdate,
      TICKET_PERMISSION_ACTION_CODES.resolve, TICKET_PERMISSION_ACTION_CODES.approve,
      TICKET_PERMISSION_ACTION_CODES.rejectResolution, TICKET_PERMISSION_ACTION_CODES.close,
      TICKET_PERMISSION_ACTION_CODES.reopen, TICKET_PERMISSION_ACTION_CODES.cancel,
      TICKET_PERMISSION_ACTION_CODES.escalate, TICKET_PERMISSION_ACTION_CODES.worklogAdd,
      TICKET_PERMISSION_ACTION_CODES.worklogCorrect,
      TICKET_PERMISSION_ACTION_CODES.milestoneRecord,
      TICKET_PERMISSION_ACTION_CODES.outOfScopeCreate,
      TICKET_PERMISSION_ACTION_CODES.scopeCorrect,
    ];
    const matrix = await this.access.canPerformMany(actor, tickets, actions);
    return tickets.map((ticket, index) => {
      const grants = matrix[index];
      if (!grants) return DENIED_CAPABILITIES;
      const assignment = grants[ticket.primaryAssigneeId
        ? TICKET_PERMISSION_ACTION_CODES.reassign : TICKET_PERMISSION_ACTION_CODES.assign];
      const isTerminal = ticket.status === "Closed" || ticket.status === "Cancelled";
      const hasCompleteAssignment = Boolean(ticket.assignedTeamId && ticket.primaryAssigneeId);
      return {
        canTriage: grants[TICKET_PERMISSION_ACTION_CODES.triage] && (ticket.status === "New" || ticket.status === "Triage"),
        canAssign: assignment && (ticket.status === "Triage" || ticket.status === "Assigned"),
        canWork: grants[TICKET_PERMISSION_ACTION_CODES.statusUpdate]
          && hasCompleteAssignment
          && (ticket.status === "Assigned" || ticket.status === "InProgress" || ticket.status === "Waiting"),
        canWait: grants[TICKET_PERMISSION_ACTION_CODES.statusUpdate] && hasCompleteAssignment && ticket.status === "InProgress",
        canResolve: grants[TICKET_PERMISSION_ACTION_CODES.resolve] && ticket.status === "InProgress",
        canWorklog: grants[TICKET_PERMISSION_ACTION_CODES.worklogAdd] && ticket.status === "InProgress",
        canUpdateResolutionContent: grants[TICKET_PERMISSION_ACTION_CODES.worklogAdd]
          && (ticket.status === "InProgress" || ticket.status === "Waiting"),
        canCorrectWorklog: Boolean(grants[TICKET_PERMISSION_ACTION_CODES.worklogCorrect]),
        canCorrectScope: (ticket.scopeResolutionState === "OutOfScope"
          || ticket.scopeStatus === "OutOfScope")
          && Boolean(grants[TICKET_PERMISSION_ACTION_CODES.outOfScopeCreate])
          && Boolean(grants[TICKET_PERMISSION_ACTION_CODES.scopeCorrect]),
        canMilestone: grants[TICKET_PERMISSION_ACTION_CODES.milestoneRecord] && ticket.status === "InProgress",
        canApprove: grants[TICKET_PERMISSION_ACTION_CODES.approve] && ticket.status === "PendingApproval",
        canReject: grants[TICKET_PERMISSION_ACTION_CODES.rejectResolution] && ticket.status === "PendingApproval",
        canClose: grants[TICKET_PERMISSION_ACTION_CODES.close] && ticket.status === "Resolved",
        canReopen: grants[TICKET_PERMISSION_ACTION_CODES.reopen] && ticket.status === "Closed",
        canCancel: grants[TICKET_PERMISSION_ACTION_CODES.cancel] && !isTerminal && ticket.status !== "Resolved" && ticket.status !== "PendingApproval",
        canEscalate: grants[TICKET_PERMISSION_ACTION_CODES.escalate] && !isTerminal && ticket.status !== "Resolved",
      };
    });
  }
}
