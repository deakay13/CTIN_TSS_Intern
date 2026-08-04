import type { ITicketReadModel } from "../../contracts/ITicketContracts";

export function serializeTicketCreate(ticket: ITicketReadModel): Record<string, unknown> {
  return {
    TicketCode: ticket.ticketCode,
    Subject: ticket.subject,
    Description: ticket.description || "",
    Channel: ticket.source || "Manual",
    Status: ticket.status,
    RequesterEmail: ticket.requesterEmail,
    RequesterName: ticket.requesterName,
    CustomerId: ticket.customerId,
    ProjectId: ticket.projectId,
    DeviceId: ticket.deviceId,
    SeverityId: ticket.severityId,
    Priority: ticket.priority,
    TicketType: ticket.ticketType,
    SerialNumber: ticket.serialNumber,
    AssignedTeamId: ticket.assignedTeamId,
    ResolutionSummary: ticket.resolutionSummary,
    FirstResponseAt: toIso(ticket.firstResponseAt),
    OnsiteAt: toIso(ticket.onsiteAt),
    WorkaroundAt: toIso(ticket.workaroundAt),
    ResolvedAt: toIso(ticket.resolvedAt),
    ClosedAt: toIso(ticket.closedAt),
  };
}

export function serializeTicketUpdate(changes: Partial<ITicketReadModel>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (changes.status) result.Status = changes.status;
  if (changes.waitingReason !== undefined) result.WaitingReason = changes.waitingReason;
  if (changes.subject) result.Subject = changes.subject;
  if (changes.assignedTeamId !== undefined) result.AssignedTeamId = changes.assignedTeamId;
  if (changes.resolutionSummary !== undefined) result.ResolutionSummary = changes.resolutionSummary;
  if (changes.firstResponseAt !== undefined) result.FirstResponseAt = toIso(changes.firstResponseAt);
  if (changes.onsiteAt !== undefined) result.OnsiteAt = toIso(changes.onsiteAt);
  if (changes.workaroundAt !== undefined) result.WorkaroundAt = toIso(changes.workaroundAt);
  if (changes.resolvedAt !== undefined) result.ResolvedAt = toIso(changes.resolvedAt);
  if (changes.closedAt !== undefined) result.ClosedAt = toIso(changes.closedAt);
  return result;
}

function toIso(value: Date | undefined): string | undefined {
  return value ? value.toISOString() : undefined;
}

