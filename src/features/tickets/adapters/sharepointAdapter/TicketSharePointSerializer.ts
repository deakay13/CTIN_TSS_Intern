import type { ITicketReadModel } from "../../contracts/ITicketContracts";
import { TICKET_FIELDS } from "../../config/ticketSharePointSchema";
import { normalizeRegionCode } from "@features/supportCore";

export function serializeTicketCreate(ticket: ITicketReadModel): Record<string, unknown> {
  const customerId = optionalLookupId(ticket.customerId);
  if (customerId !== undefined && ticket.customerSnapshot && ticket.customerSnapshot.id !== customerId) {
    throw new Error("Ticket CustomerCode snapshot does not belong to the selected CustomerId.");
  }
  const payload: Record<string, unknown> = {
    [TICKET_FIELDS.ticketNumber]: ticket.ticketCode,
    // TestSite's built-in Title column is required even though TKT renders
    // Subject as the user-facing title.
    [TICKET_FIELDS.title]: ticket.subject,
    [TICKET_FIELDS.subject]: ticket.subject,
    [TICKET_FIELDS.description]: ticket.description || "",
    [TICKET_FIELDS.source]: ticket.source || "Manual",
    [TICKET_FIELDS.status]: ticket.status,
    [TICKET_FIELDS.approvalStatus]: "NotRequired",
    [TICKET_FIELDS.requesterEmail]: ticket.requesterEmail || "",
    [TICKET_FIELDS.requesterName]: ticket.requesterName || "",
    [TICKET_FIELDS.priority]: ticket.priority || "",
    [TICKET_FIELDS.ticketType]: ticket.ticketType || "",
    [TICKET_FIELDS.serialNumber]: ticket.serialNumber || "",
  };
  if (ticket.channelId !== undefined && ticket.channelId > 0) {
    payload[TICKET_FIELDS.channelLookupId] = ticket.channelId;
  }

  // SharePoint lookup writes use the numeric target item Id. Scope lookups
  // are optional for OutOfScope tickets and must be omitted rather than sent
  // as 0 or a fabricated placeholder.
  if (customerId !== undefined) payload[TICKET_FIELDS.customerLookupId] = customerId;
  const scopeResolutionState = ticket.scopeResolutionState || (ticket.scopeStatus === "InScope"
    ? "Matched"
    : ticket.scopeStatus);
  if (scopeResolutionState) {
    payload[TICKET_FIELDS.scopeResolutionState] = scopeResolutionState;
  }

  if (customerId !== undefined && ticket.customerSnapshot?.code) payload[TICKET_FIELDS.customerCode] = ticket.customerSnapshot.code;
  if (ticket.projectId !== undefined && ticket.projectId > 0 && ticket.projectSnapshot?.code) payload[TICKET_FIELDS.projectCode] = ticket.projectSnapshot.code;
  if (ticket.deviceSnapshot?.code) payload[TICKET_FIELDS.deviceCode] = ticket.deviceSnapshot.code;
  const assigneeRegion = toAssigneeRegionChoice(ticket.region);
  if (assigneeRegion) payload[TICKET_FIELDS.region] = assigneeRegion;

  if (ticket.rootCause) payload[TICKET_FIELDS.rootCause] = ticket.rootCause;
  if (ticket.workaround) payload[TICKET_FIELDS.workaround] = ticket.workaround;
  if (ticket.resolution) payload[TICKET_FIELDS.resolution] = ticket.resolution;
  if (ticket.closureFormResponseId !== undefined) {
    payload[TICKET_FIELDS.closureFormResponseLookupId] = ticket.closureFormResponseId > 0
      ? ticket.closureFormResponseId
      : null;
  }
  if (ticket.firstResponseAt) payload[TICKET_FIELDS.firstResponseAt] = toIso(ticket.firstResponseAt);
  if (ticket.onsiteAt) payload[TICKET_FIELDS.onsiteAt] = toIso(ticket.onsiteAt);
  if (ticket.workaroundAt) payload[TICKET_FIELDS.workaroundAt] = toIso(ticket.workaroundAt);
  if (ticket.resolvedAt) payload[TICKET_FIELDS.resolvedAt] = toIso(ticket.resolvedAt);
  if (ticket.closedAt) payload[TICKET_FIELDS.closedAt] = toIso(ticket.closedAt);

  if (ticket.projectId !== undefined && ticket.projectId > 0) {
    payload[TICKET_FIELDS.projectLookupId] = ticket.projectId;
  }
  if (ticket.deviceId !== undefined && ticket.deviceId > 0) {
    payload[TICKET_FIELDS.deviceLookupId] = ticket.deviceId;
  }
  if (ticket.severityId !== undefined && ticket.severityId > 0) {
    payload[TICKET_FIELDS.severityLookupId] = ticket.severityId;
  }

  if (customerId !== undefined && ticket.customerSnapshot) payload[TICKET_FIELDS.customerSnapshotJson] = JSON.stringify(ticket.customerSnapshot);
  if (ticket.projectId !== undefined && ticket.projectId > 0 && ticket.projectSnapshot) payload[TICKET_FIELDS.projectSnapshotJson] = JSON.stringify(ticket.projectSnapshot);
  if (ticket.deviceSnapshot) payload[TICKET_FIELDS.deviceSnapshotJson] = JSON.stringify(ticket.deviceSnapshot);
  if (ticket.slaSnapshot) payload[TICKET_FIELDS.slaSnapshotJson] = JSON.stringify(ticket.slaSnapshot);
  if (ticket.assignedTeamId !== undefined && ticket.assignedTeamId > 0) {
    payload[TICKET_FIELDS.assignedTeamLookupId] = ticket.assignedTeamId;
  }

  return payload;
}

export function serializeTicketUpdate(
  changes: Partial<ITicketReadModel>,
  primaryAssigneeId?: number,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (changes.status) {
    result[TICKET_FIELDS.status] = changes.status;
    if (changes.status === "PendingApproval" && changes.approvalStatus === undefined) {
      result[TICKET_FIELDS.approvalStatus] = "Pending";
    }
    if (changes.status !== "Waiting" && changes.waitingReason === undefined) {
      result[TICKET_FIELDS.waitingReason] = null;
    }
  }
  if (changes.waitingReason !== undefined) result[TICKET_FIELDS.waitingReason] = changes.waitingReason || null;
  if (changes.approvalStatus !== undefined) result[TICKET_FIELDS.approvalStatus] = changes.approvalStatus;
  if (changes.subject !== undefined) {
    result[TICKET_FIELDS.title] = changes.subject;
    result[TICKET_FIELDS.subject] = changes.subject;
  }
  if (changes.description !== undefined) result[TICKET_FIELDS.description] = changes.description;
  if (changes.priority !== undefined) result[TICKET_FIELDS.priority] = changes.priority;
  if (changes.ticketType !== undefined) result[TICKET_FIELDS.ticketType] = changes.ticketType;
  if (changes.assignedTeamId !== undefined) {
    result[TICKET_FIELDS.assignedTeamLookupId] = changes.assignedTeamId > 0 ? changes.assignedTeamId : null;
  }
  if (primaryAssigneeId !== undefined) result[TICKET_FIELDS.primaryAssigneeId] = primaryAssigneeId;
  if (changes.rootCause !== undefined) result[TICKET_FIELDS.rootCause] = changes.rootCause || null;
  if (changes.workaround !== undefined) result[TICKET_FIELDS.workaround] = changes.workaround || null;
  if (changes.resolution !== undefined) result[TICKET_FIELDS.resolution] = changes.resolution || null;
  if (changes.closureFormResponseId !== undefined) {
    result[TICKET_FIELDS.closureFormResponseLookupId] = changes.closureFormResponseId > 0
      ? changes.closureFormResponseId
      : null;
  }
  if (changes.firstResponseAt !== undefined) result[TICKET_FIELDS.firstResponseAt] = toIso(changes.firstResponseAt) || null;
  if (changes.onsiteAt !== undefined) result[TICKET_FIELDS.onsiteAt] = toIso(changes.onsiteAt) || null;
  if (changes.workaroundAt !== undefined) result[TICKET_FIELDS.workaroundAt] = toIso(changes.workaroundAt) || null;
  if (changes.resolvedAt !== undefined) result[TICKET_FIELDS.resolvedAt] = toIso(changes.resolvedAt) || null;
  if (changes.closedAt !== undefined) result[TICKET_FIELDS.closedAt] = toIso(changes.closedAt) || null;
  if (changes.customerId !== undefined) result[TICKET_FIELDS.customerLookupId] = changes.customerId > 0 ? changes.customerId : null;
  if (changes.projectId !== undefined) result[TICKET_FIELDS.projectLookupId] = changes.projectId > 0 ? changes.projectId : null;
  if (changes.deviceId !== undefined) result[TICKET_FIELDS.deviceLookupId] = changes.deviceId && changes.deviceId > 0 ? changes.deviceId : null;
  if (changes.severityId !== undefined) result[TICKET_FIELDS.severityLookupId] = changes.severityId && changes.severityId > 0 ? changes.severityId : null;
  if (changes.customerSnapshot !== undefined) {
    result[TICKET_FIELDS.customerSnapshotJson] = changes.customerSnapshot ? JSON.stringify(changes.customerSnapshot) : null;
    if (changes.customerSnapshot?.code) result[TICKET_FIELDS.customerCode] = changes.customerSnapshot.code;
  }
  if (changes.projectSnapshot !== undefined) {
    result[TICKET_FIELDS.projectSnapshotJson] = changes.projectSnapshot ? JSON.stringify(changes.projectSnapshot) : null;
    if (changes.projectSnapshot?.code) result[TICKET_FIELDS.projectCode] = changes.projectSnapshot.code;
  }
  if (changes.deviceSnapshot !== undefined) {
    result[TICKET_FIELDS.deviceSnapshotJson] = changes.deviceSnapshot ? JSON.stringify(changes.deviceSnapshot) : null;
    if (changes.deviceSnapshot?.code) result[TICKET_FIELDS.deviceCode] = changes.deviceSnapshot.code;
  }
  if (changes.slaSnapshot !== undefined) result[TICKET_FIELDS.slaSnapshotJson] = changes.slaSnapshot ? JSON.stringify(changes.slaSnapshot) : null;
  if (changes.serialNumber !== undefined) result[TICKET_FIELDS.serialNumber] = changes.serialNumber || null;
  if (changes.region !== undefined) {
    const assigneeRegion = toAssigneeRegionChoice(changes.region);
    if (assigneeRegion) result[TICKET_FIELDS.region] = assigneeRegion;
    else if (!changes.region.trim()) result[TICKET_FIELDS.region] = null;
  }
  if (changes.scopeResolutionState !== undefined || changes.scopeStatus !== undefined) {
    const nextState = changes.scopeResolutionState || (changes.scopeStatus === "InScope" ? "Matched" : changes.scopeStatus);
    result[TICKET_FIELDS.scopeResolutionState] = nextState || null;
  }
  return result;
}

function toIso(value: Date | undefined): string | undefined {
  return value ? value.toISOString() : undefined;
}

function optionalLookupId(value: number | undefined): number | undefined {
  return Number.isInteger(value) && (value as number) > 0 ? value : undefined;
}

function toAssigneeRegionChoice(value?: string): "Miền Bắc" | "Miền Trung" | "Miền Nam" | undefined {
  switch (normalizeRegionCode(value)) {
    case "NORTH":
      return "Miền Bắc";
    case "CENTRAL":
      return "Miền Trung";
    case "SOUTH":
      return "Miền Nam";
    default:
      return undefined;
  }
}

