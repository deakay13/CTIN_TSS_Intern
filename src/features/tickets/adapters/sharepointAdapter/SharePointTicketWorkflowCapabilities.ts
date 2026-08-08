import type { ITicketActor, ITicketReadModel } from "../../contracts/ITicketContracts";
import type { ITicketWorkflowCapabilities } from "../../contracts/ITicketDependencyGateways";
import type { ITicketAccessGateway } from "../../contracts/ITicketDependencyGateways";

export class SharePointTicketWorkflowCapabilities implements ITicketWorkflowCapabilities {
  public constructor(private readonly access?: ITicketAccessGateway) {}

  public async get(
    actor: ITicketActor,
    ticket: ITicketReadModel,
  ): Promise<Readonly<Record<string, boolean>>> {
    if (!actor || !ticket) {
      return {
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
      };
    }

    if (this.access?.canPerform) {
      const canAssign = await this.access.canPerform(actor, ticket, "ticket.assign");
      return {
        canAssign: canAssign && (ticket.status === "Triage" || ticket.status === "Assigned"),
        canTriage: canAssign && (ticket.status === "New" || ticket.status === "Triage"),
        canWork: canAssign && (ticket.status === "Assigned" || ticket.status === "InProgress" || ticket.status === "Waiting"),
        canWait: canAssign && ticket.status === "InProgress",
        canResolve: canAssign && ticket.status === "InProgress",
        canWorklog: canAssign && ticket.status === "InProgress",
        canMilestone: canAssign && ticket.status === "InProgress",
        canApprove: canAssign && ticket.status === "PendingApproval",
        canReject: canAssign && ticket.status === "PendingApproval",
        canClose: canAssign && ticket.status === "Resolved",
        canReopen: canAssign && ticket.status === "Closed",
        canCancel: canAssign && ticket.status !== "Closed" && ticket.status !== "Cancelled" && ticket.status !== "Resolved" && ticket.status !== "PendingApproval",
        canEscalate: canAssign && ticket.status !== "Closed" && ticket.status !== "Cancelled" && ticket.status !== "Resolved",
      };
    }

    const roles = (actor.roles || []).map((role) => role.trim().toLowerCase());
    const canOperate = roles.some((role) => [
      "dispatcher",
      "l1",
      "l2",
      "l3",
      "regionallead",
      "operationsmanager",
      "agent",
      "manager",
      "admin",
      "systemadmin",
    ].includes(role));
    const canApprove = roles.some((role) => [
      "regionallead",
      "operationsmanager",
      "manager",
      "admin",
      "systemadmin",
    ].includes(role));
    const status = ticket.status;

    const isTerminal = status === "Closed" || status === "Cancelled";

    return {
      canAssign: canOperate && (status === "Triage" || status === "Assigned"),
      canTriage: canOperate && (status === "New" || status === "Triage"),
      canWork: canOperate && (status === "Assigned" || status === "InProgress" || status === "Waiting"),
      canWait: canOperate && status === "InProgress",
      canResolve: canOperate && status === "InProgress",
      canWorklog: canOperate && status === "InProgress",
      canMilestone: canOperate && status === "InProgress",
      canApprove: canApprove && status === "PendingApproval",
      canReject: canApprove && status === "PendingApproval",
      canClose: canApprove && status === "Resolved",
      canReopen: canApprove && status === "Closed",
      canCancel: canOperate && !isTerminal && status !== "Resolved" && status !== "PendingApproval",
      canEscalate: canOperate && !isTerminal && status !== "Resolved",
    };
  }
}
