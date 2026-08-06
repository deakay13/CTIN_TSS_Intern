import type { ITicketActor, ITicketReadModel } from "../../contracts/ITicketContracts";
import type { ITicketWorkflowCapabilities } from "../../contracts/ITicketDependencyGateways";

export class SharePointTicketWorkflowCapabilities implements ITicketWorkflowCapabilities {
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

    const roles = actor.roles || [];
    const canOperate = roles.some((role) => ["Dispatcher", "L1", "L2", "L3", "RegionalLead", "OperationsManager", "Agent", "Manager", "Admin"].includes(role));
    const canApprove = roles.some((role) => ["RegionalLead", "OperationsManager", "Manager", "Admin"].includes(role));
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
