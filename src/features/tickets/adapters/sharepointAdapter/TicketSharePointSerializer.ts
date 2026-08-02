import type { ITicketReadModel } from "../../contracts/ITicketContracts";

export function serializeTicketCreate(ticket: ITicketReadModel, requesterId: number): Record<string, unknown> {
  return {
    TicketCode: ticket.ticketCode,
    Subject: ticket.subject,
    Description: ticket.description || "",
    Channel: ticket.source || "Manual",
    Status: ticket.status,
    RequesterId: requesterId,
    RequesterEmail: ticket.requesterId,
    CustomerId: ticket.customerId,
    ProjectId: ticket.projectId,
    DeviceId: ticket.deviceId,
    SeverityId: ticket.severityId,
  };
}

export function serializeTicketUpdate(changes: Partial<ITicketReadModel>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (changes.status) result.Status = changes.status;
  if (changes.waitingReason !== undefined) result.WaitingReason = changes.waitingReason;
  if (changes.subject) result.Subject = changes.subject;
  return result;
}

