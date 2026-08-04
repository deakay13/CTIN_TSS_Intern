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
  if (!id) {
    throw new Error("Ticket item is missing a required ID.");
  }
  const ticketCode = requiredText(item.TicketCode) || `TKT-${id}`;
  const rawSubject = requiredText(item.Subject) || requiredText(item.Title) || `Phiếu #${id}`;
  const status = (requiredText(item.Status) || "New") as TktStatus;
  const requester = optionalText(item.RequesterEmail);
  const customerIdVal = toNumber(item.CustomerId) ?? toNumber(item.CustomerIdId) ?? 0;
  const projectIdVal = toNumber(item.ProjectId) ?? toNumber(item.ProjectIdId) ?? toNumber(item.SupportProjectId) ?? 0;
  const deviceIdVal = toNumber(item.DeviceId) ?? toNumber(item.DeviceIdId) ?? toNumber(item.AssetId);

  const customerObj = getLookupObj(item.CustomerId);
  const projectObj = getLookupObj(item.ProjectId);
  const deviceObj = getLookupObj(item.DeviceId);
  return {
    id,
    ticketCode,
    subject: cleanHtmlText(rawSubject) || rawSubject,
    description: cleanHtmlText(optionalText(item.Description)),
    source: optionalText(item.Channel) || optionalText(item.Source),
    status,
    waitingReason: optionalText(item.WaitingReason) as TktWaitingReason | undefined,
    requesterEmail: requester || "",
    requesterName: optionalText(item.RequesterName),
    customerId: customerIdVal,
    projectId: projectIdVal,
    deviceId: deviceIdVal,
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
    customerSnapshot: parseJson(item.CustomerSnapshotJson) || (customerIdVal ? { id: customerIdVal, name: customerObj?.Title || `Khách hàng #${customerIdVal}` } : undefined),
    projectSnapshot: parseJson(item.ProjectSnapshotJson) || (projectIdVal ? { id: projectIdVal, name: projectObj?.Title || `Dự án #${projectIdVal}` } : undefined),
    deviceSnapshot: parseJson(item.DeviceSnapshotJson) || (deviceIdVal ? { id: deviceIdVal, name: deviceObj?.Title || `Thiết bị #${deviceIdVal}`, serialNumber: optionalText(item.SerialNumber) } : undefined),
    slaSnapshot: parseJson(item.SlaSnapshotJson),
    createdAt: new Date(requiredText(item.Created) || new Date().toISOString()),
    version: optionalText(item["@odata.etag"]) || metadataEtag(item),
  };
}

function cleanHtmlText(html?: string): string | undefined {
  if (!html || typeof html !== "string") return undefined;
  if (!/<[a-z][\s\S]*>/i.test(html)) {
    const trimmed = html.trim();
    return trimmed || undefined;
  }
  const withNewlines = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/li>/gi, "\n");
  const stripped = withNewlines.replace(/<[^>]+>/g, "");
  const decoded = stripped
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
  const result = decoded.replace(/\n\s*\n/g, "\n").trim();
  return result || undefined;
}

function getLookupObj(value: unknown): { Id?: number; Title?: string } | undefined {
  if (value && typeof value === "object") {
    return value as { Id?: number; Title?: string };
  }
  return undefined;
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

