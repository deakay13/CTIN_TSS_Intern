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
