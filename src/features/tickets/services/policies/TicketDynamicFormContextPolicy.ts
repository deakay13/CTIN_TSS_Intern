import type { ITicketDynamicFormContext, TicketDynamicFormAction } from "../../contracts/ITicketDependencyGateways";
import type { ITicketReadModel } from "../../contracts/ITicketContracts";

/**
 * Builds FRM authorization context from immutable Ticket-side snapshots only.
 * OutOfScope Tickets intentionally do not have canonical scope snapshots and
 * use FRM's explicitly authorized Default scope.
 * Other Tickets still fail closed when either required scope snapshot is absent.
 */
export const createTicketDynamicFormContext = (
  ticket: ITicketReadModel,
  action: TicketDynamicFormAction,
): ITicketDynamicFormContext | undefined => {
  const isOutOfScope = ticket.scopeResolutionState === "OutOfScope" || ticket.scopeStatus === "OutOfScope";
  const customerKey = ticket.customerSnapshot?.code?.trim();
  const projectKey = ticket.projectSnapshot?.code?.trim();
  if (!isOutOfScope && (!customerKey || !projectKey)) return undefined;
  return {
    ticketId: ticket.id,
    action,
    ...(isOutOfScope
      ? { authorizationScope: { type: "Default" as const } }
      : { customerKey, projectKey }),
    ticketTypeKey: ticket.ticketType,
    severityCode: ticket.severityCode,
    statusKey: ticket.status,
  };
};
