import type { ITicketReadModel } from "../../contracts/ITicketContracts";

export function serializeTicketCreate(ticket: ITicketReadModel): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    TicketCode: ticket.ticketCode,
    Subject: ticket.subject,
    Description: ticket.description || "",
    Channel: ticket.source || "Manual",
    Status: ticket.status,
    RequesterEmail: ticket.requesterEmail || "",
    RequesterName: ticket.requesterName || "",
    Priority: ticket.priority || "",
    TicketType: ticket.ticketType || "",
    SerialNumber: ticket.serialNumber || "",
  };

  if (ticket.assignedTeamId !== undefined && ticket.assignedTeamId > 0) payload.AssignedTeamIdId = ticket.assignedTeamId;
  if (ticket.resolutionSummary) payload.ResolutionSummary = ticket.resolutionSummary;
  if (ticket.firstResponseAt) payload.FirstResponseAt = toIso(ticket.firstResponseAt);
  if (ticket.onsiteAt) payload.OnsiteAt = toIso(ticket.onsiteAt);
  if (ticket.workaroundAt) payload.WorkaroundAt = toIso(ticket.workaroundAt);
  if (ticket.resolvedAt) payload.ResolvedAt = toIso(ticket.resolvedAt);
  if (ticket.closedAt) payload.ClosedAt = toIso(ticket.closedAt);

  if (ticket.customerId !== undefined && ticket.customerId > 0) {
    payload.CustomerIdId = ticket.customerId;
  }
  if (ticket.projectId !== undefined && ticket.projectId > 0) {
    payload.ProjectIdId = ticket.projectId;
  }
  if (ticket.deviceId !== undefined && ticket.deviceId > 0) {
    payload.DeviceIdId = ticket.deviceId;
  }
  if (ticket.severityId !== undefined && ticket.severityId > 0) {
    payload.SeverityIdId = ticket.severityId;
  }

  if (ticket.customerSnapshot) payload.CustomerSnapshotJson = JSON.stringify(ticket.customerSnapshot);
  if (ticket.projectSnapshot) payload.ProjectSnapshotJson = JSON.stringify(ticket.projectSnapshot);
  if (ticket.deviceSnapshot) payload.DeviceSnapshotJson = JSON.stringify(ticket.deviceSnapshot);
  if (ticket.slaSnapshot) payload.SlaSnapshotJson = JSON.stringify(ticket.slaSnapshot);

  return payload;
}

export function serializeTicketUpdate(changes: Partial<ITicketReadModel>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (changes.status) result.Status = changes.status;
  if (changes.waitingReason !== undefined) result.WaitingReason = changes.waitingReason;
  if (changes.subject) result.Subject = changes.subject;
  if (changes.assignedTeamId !== undefined && changes.assignedTeamId > 0) result.AssignedTeamIdId = changes.assignedTeamId;
  if (changes.resolutionSummary !== undefined) result.ResolutionSummary = changes.resolutionSummary;
  if (changes.firstResponseAt !== undefined) result.FirstResponseAt = toIso(changes.firstResponseAt);
  if (changes.onsiteAt !== undefined) result.OnsiteAt = toIso(changes.onsiteAt);
  if (changes.workaroundAt !== undefined) result.WorkaroundAt = toIso(changes.workaroundAt);
  if (changes.resolvedAt !== undefined) result.ResolvedAt = toIso(changes.resolvedAt);
  if (changes.closedAt !== undefined) result.ClosedAt = toIso(changes.closedAt);
  if (changes.customerId !== undefined && changes.customerId > 0) result.CustomerIdId = changes.customerId;
  if (changes.projectId !== undefined && changes.projectId > 0) result.ProjectIdId = changes.projectId;
  if (changes.deviceId !== undefined && changes.deviceId > 0) result.DeviceIdId = changes.deviceId;
  if (changes.severityId !== undefined && changes.severityId > 0) result.SeverityIdId = changes.severityId;
  if (changes.customerSnapshot !== undefined) result.CustomerSnapshotJson = changes.customerSnapshot ? JSON.stringify(changes.customerSnapshot) : null;
  if (changes.projectSnapshot !== undefined) result.ProjectSnapshotJson = changes.projectSnapshot ? JSON.stringify(changes.projectSnapshot) : null;
  if (changes.deviceSnapshot !== undefined) result.DeviceSnapshotJson = changes.deviceSnapshot ? JSON.stringify(changes.deviceSnapshot) : null;
  if (changes.slaSnapshot !== undefined) result.SlaSnapshotJson = changes.slaSnapshot ? JSON.stringify(changes.slaSnapshot) : null;
  return result;
}

function toIso(value: Date | undefined): string | undefined {
  return value ? value.toISOString() : undefined;
}

