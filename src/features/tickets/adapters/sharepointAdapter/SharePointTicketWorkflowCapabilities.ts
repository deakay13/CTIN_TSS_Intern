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
        canResolve: false,
        canClose: false,
        canCancel: false,
      };
    }

    const roles = actor.roles || [];
    const isAgentOrManager = roles.includes("Agent") || roles.includes("Manager") || roles.includes("Admin");
    const isCustomer = roles.includes("Customer") || roles.includes("User");
    const status = ticket.status;

    const isTerminal = status === "Closed" || status === "Cancelled";

    return {
      canAssign: isAgentOrManager && !isTerminal,
      canWork: isAgentOrManager && !isTerminal && status !== "Resolved",
      canResolve: isAgentOrManager && (status === "InProgress" || status === "Assigned" || status === "Waiting" || status === "Triage"),
      canClose: (isManagerOrCustomer(roles) || isAgentOrManager) && status === "Resolved",
      canCancel: (isAgentOrManager || isCustomer) && !isTerminal,
    };
  }
}

function isManagerOrCustomer(roles: readonly string[]): boolean {
  return roles.includes("Manager") || roles.includes("Customer") || roles.includes("Admin");
}
