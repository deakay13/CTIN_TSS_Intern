import type { ITicketReadModel, TktStatus, TktWaitingReason } from "../../contracts/ITicketContracts";

export type TicketListItem = Record<string, unknown>;

export const TICKET_SELECT_FIELDS = [
  "Id", "TicketCode", "Subject", "Description", "Channel", "Status", "WaitingReason",
  "RequesterEmail", "CustomerId", "ProjectId", "DeviceId", "SeverityId", "AssignedTeamId",
  "RequesterName", "Priority", "TicketType", "SerialNumber", "ResolutionSummary", "FirstResponseAt", "OnsiteAt", "WorkaroundAt", "ResolvedAt", "ClosedAt",
  "Created", "Modified",
] as const;

export function mapSharePointTicket(item: TicketListItem): ITicketReadModel {
  const id = toNumber(item.Id);
  const ticketCode = requiredText(item.TicketCode);
  const subject = requiredText(item.Subject);
  const status = requiredText(item.Status) as TktStatus;
  const requester = optionalText(item.RequesterEmail);
  const customer = toNumber(item.CustomerId);
  const project = toNumber(item.ProjectId);
  if (!id || !ticketCode || !subject || !status || !requester || !customer || !project) {
    throw new Error("Ticket item is missing a required canonical field.");
  }
  return {
    id,
    ticketCode,
    subject,
    description: optionalText(item.Description),
    source: optionalText(item.Channel),
    status,
    waitingReason: optionalText(item.WaitingReason) as TktWaitingReason | undefined,
    requesterId: requester,
    requesterEmail: requester,
    requesterName: optionalText(item.RequesterName),
    customerId: customer,
    projectId: project,
    deviceId: toNumber(item.DeviceId),
    severityId: toNumber(item.SeverityId),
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
    createdAt: new Date(requiredText(item.Created) || new Date().toISOString()),
    version: optionalText(item["@odata.etag"]) || metadataEtag(item),
  };
}

function metadataEtag(item: TicketListItem): string | undefined {
  const metadata = item.__metadata;
  return metadata && typeof metadata === "object" ? optionalText((metadata as { etag?: unknown }).etag) : undefined;
}

function requiredText(value: unknown): string | undefined { return typeof value === "string" && value.trim() ? value : undefined; }
function optionalText(value: unknown): string | undefined { return requiredText(value); }
function toNumber(value: unknown): number | undefined { return typeof value === "number" ? value : undefined; }
function toDate(value: unknown): Date | undefined {
  const text = optionalText(value);
  if (!text) return undefined;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

