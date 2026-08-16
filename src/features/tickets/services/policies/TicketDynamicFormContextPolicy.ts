import type { ITicketDynamicFormContext, TicketDynamicFormAction } from "../../contracts/ITicketDependencyGateways";
import type { ITicketReadModel } from "../../contracts/ITicketContracts";

/**
 * Builds FRM authorization context from immutable Ticket-side snapshots only.
 * Returning undefined is deliberate: callers must fail closed rather than
 * resolving a template against inferred Customer or Project values.
 */
export const createTicketDynamicFormContext = (
  ticket: ITicketReadModel,
  action: TicketDynamicFormAction,
): ITicketDynamicFormContext | undefined => {
  const customerKey = ticket.customerSnapshot?.code?.trim();
  const projectKey = ticket.projectSnapshot?.code?.trim();
  if (!customerKey || !projectKey) return undefined;
  return {
    ticketId: ticket.id,
    action,
    customerKey,
    projectKey,
    ticketTypeKey: ticket.ticketType,
    severityCode: ticket.severityCode,
    statusKey: ticket.status,
  };
};
