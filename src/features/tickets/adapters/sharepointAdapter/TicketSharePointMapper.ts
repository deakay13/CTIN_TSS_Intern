import type { ITicketReadModel, TktStatus, TktWaitingReason } from "../../contracts/ITicketContracts";

export type TicketListItem = Record<string, unknown>;

export const TICKET_EXPAND_FIELDS = [
  "CustomerId",
  "ProjectId",
  "DeviceId",
  "SeverityId",
  "AssignedTeamId",
] as const;

export const STANDARD_TICKET_SELECT_FIELDS = [
  "Id", "TicketCode", "Subject", "Description", "Channel", "Status", "WaitingReason",
  "RequesterEmail", "CustomerIdId", "ProjectIdId", "DeviceIdId", "SeverityIdId", "AssignedTeamIdId",
  "CustomerId/Id", "CustomerId/Title", "ProjectId/Id", "ProjectId/Title", "DeviceId/Id", "DeviceId/Title", "SeverityId/Id", "SeverityId/Title", "AssignedTeamId/Id", "AssignedTeamId/Title",
  "RequesterName", "Priority", "TicketType", "SerialNumber", "ResolutionSummary",
  "FirstResponseAt", "OnsiteAt", "WorkaroundAt", "ResolvedAt", "ClosedAt",
  "Created", "Modified",
] as const;

export const TICKET_SELECT_FIELDS = [
  "Id", "TicketCode", "Subject", "Description", "Channel", "Status", "WaitingReason",
  "RequesterEmail", "CustomerIdId", "ProjectIdId", "DeviceIdId", "SeverityIdId", "AssignedTeamIdId",
  "CustomerId/Id", "CustomerId/Title", "ProjectId/Id", "ProjectId/Title", "DeviceId/Id", "DeviceId/Title", "SeverityId/Id", "SeverityId/Title", "AssignedTeamId/Id", "AssignedTeamId/Title",
  "RequesterName", "Priority", "TicketType", "SerialNumber", "ResolutionSummary",
  "FirstResponseAt", "OnsiteAt", "WorkaroundAt", "ResolvedAt", "ClosedAt",
  "CustomerSnapshotJson", "ProjectSnapshotJson", "DeviceSnapshotJson", "SlaSnapshotJson",
  "Created", "Modified",
] as const;

export function mapSharePointTicket(item: TicketListItem): ITicketReadModel {
  const id = toNumber(item.Id);
  const ticketCode = requiredText(item.TicketCode) || (id ? `TKT-${id}` : undefined);
  const subject = requiredText(item.Subject);
  const status = requiredText(item.Status) as TktStatus;
  const requester = optionalText(item.RequesterEmail);
  const customer = toNumber(item.CustomerId) ?? toNumber(item.CustomerIdId) ?? 0;
  const project = toNumber(item.ProjectId) ?? toNumber(item.ProjectIdId) ?? toNumber(item.SupportProjectId) ?? 0;
  if (!id || !ticketCode || !subject || !status) {
    throw new Error("Ticket item is missing a required canonical field.");
  }
  return {
    id,
    ticketCode,
    subject,
    description: optionalText(item.Description),
    source: optionalText(item.Channel) || optionalText(item.Source),
    status,
    waitingReason: optionalText(item.WaitingReason) as TktWaitingReason | undefined,
    requesterEmail: requester || "",
    requesterName: optionalText(item.RequesterName),
    customerId: customer,
    projectId: project,
    deviceId: toNumber(item.DeviceId) ?? toNumber(item.DeviceIdId) ?? toNumber(item.AssetId),
    severityId: toNumber(item.SeverityId) ?? toNumber(item.SeverityIdId),
    priority: optionalText(item.Priority),
    ticketType: optionalText(item.TicketType),
    serialNumber: optionalText(item.SerialNumber),
    assignedTeamId: toNumber(item.AssignedTeamId),
    resolutionSummary: optionalText(item.ResolutionSummary),
    firstResponseAt: toDate(item.FirstResponseAt),
    onsiteAt: toDate(item.OnsiteAt),
    workaroundAt: toDate(item.WorkaroundAt),
    resolvedAt: toDate(item.ResolvedAt),
    closedAt: toDate(item.ClosedAt),
    customerSnapshot: parseJson(item.CustomerSnapshotJson),
    projectSnapshot: parseJson(item.ProjectSnapshotJson),
    deviceSnapshot: parseJson(item.DeviceSnapshotJson),
    slaSnapshot: parseJson(item.SlaSnapshotJson),
    createdAt: new Date(requiredText(item.Created) || new Date().toISOString()),
    version: optionalText(item["@odata.etag"]) || metadataEtag(item),
  };
}

function parseJson<T>(value: unknown): T | undefined {
  const text = optionalText(value);
  if (!text) return undefined;
  try {
    return JSON.parse(text) as T;
  } catch {
    return undefined;
  }
}

function metadataEtag(item: TicketListItem): string | undefined {
  const metadata = item.__metadata;
  return metadata && typeof metadata === "object" ? optionalText((metadata as { etag?: unknown }).etag) : undefined;
}

function requiredText(value: unknown): string | undefined { return typeof value === "string" && value.trim() ? value : undefined; }
function optionalText(value: unknown): string | undefined { return requiredText(value); }
function toNumber(value: unknown): number | undefined {
  if (typeof value === "number") return value;
  if (value && typeof value === "object" && "Id" in (value as object)) {
    const id = (value as { Id?: unknown }).Id;
    if (typeof id === "number") return id;
  }
  if (typeof value === "string" && value.trim() && !isNaN(Number(value))) {
    return Number(value);
  }
  return undefined;
}
function toDate(value: unknown): Date | undefined {
  const text = optionalText(value);
  if (!text) return undefined;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

