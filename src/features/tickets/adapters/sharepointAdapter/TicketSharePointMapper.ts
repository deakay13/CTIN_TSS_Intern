import {
  TKT_STATUSES,
  TKT_APPROVAL_STATUSES,
  TKT_CHANNELS,
  TKT_WAITING_REASONS,
  TICKET_SCOPE_RESOLUTION_STATES,
  normalizeTicketScopeResolutionState,
  type ITicketDeviceSnapshot,
  type ITicketReadModel,
  type ITicketSlaSnapshot,
  type TktStatus,
  type TktWaitingReason,
} from "../../contracts/ITicketContracts";
import { TICKET_FIELDS } from "../../config/ticketSharePointSchema";
import { ticketDiagnosticWarn } from "../../services/ticketDiagnostics";
import { resolveTicketRoutingRegion } from "../../services/policies/TicketRoutingContextPolicy";

export type TicketListItem = Record<string, unknown>;

export interface ITicketMappingFailure {
  readonly ticketIdentifier: string;
  readonly message: string;
}

export interface ITicketPartialMappingResult {
  readonly items: readonly ITicketReadModel[];
  readonly failures: readonly ITicketMappingFailure[];
}

const LEGACY_STATUS_READ_ALIASES: Readonly<Record<string, TktStatus>> = {
  "To Do": "New",
  "In Progress": "InProgress",
  Triaged: "Triage",
};

export const TICKET_EXPAND_FIELDS = [
  TICKET_FIELDS.channelLookup,
  TICKET_FIELDS.customerLookup,
  TICKET_FIELDS.projectLookup,
  TICKET_FIELDS.deviceLookup,
  TICKET_FIELDS.severityLookup,
  TICKET_FIELDS.assignedTeamLookup,
  TICKET_FIELDS.primaryAssignee,
  "Author",
  TICKET_FIELDS.closureFormResponseLookup,
] as const;

export const STANDARD_TICKET_SELECT_FIELDS = [
  TICKET_FIELDS.id,
  TICKET_FIELDS.ticketNumber,
  TICKET_FIELDS.subject,
  TICKET_FIELDS.description,
  TICKET_FIELDS.source,
  TICKET_FIELDS.channelLookupId,
  `${TICKET_FIELDS.channelLookup}/Id`,
  `${TICKET_FIELDS.channelLookup}/Title`,
  `${TICKET_FIELDS.channelLookup}/ChannelCode`,
  TICKET_FIELDS.status,
  TICKET_FIELDS.waitingReason,
  TICKET_FIELDS.requesterEmail,
  TICKET_FIELDS.requesterName,
  TICKET_FIELDS.customerCode,
  TICKET_FIELDS.projectCode,
  TICKET_FIELDS.deviceCode,
  TICKET_FIELDS.serialNumber,
  TICKET_FIELDS.scopeResolutionState,
  TICKET_FIELDS.priority,
  TICKET_FIELDS.ticketType,
  TICKET_FIELDS.approvalStatus,
  TICKET_FIELDS.rootCause,
  TICKET_FIELDS.workaround,
  TICKET_FIELDS.resolution,
  TICKET_FIELDS.closureFormResponseLookupId,
  TICKET_FIELDS.firstResponseAt,
  TICKET_FIELDS.onsiteAt,
  TICKET_FIELDS.workaroundAt,
  TICKET_FIELDS.resolvedAt,
  TICKET_FIELDS.closedAt,
  TICKET_FIELDS.customerLookupId,
  TICKET_FIELDS.projectLookupId,
  TICKET_FIELDS.deviceLookupId,
  TICKET_FIELDS.severityLookupId,
  TICKET_FIELDS.assignedTeamLookupId,
  `${TICKET_FIELDS.customerLookup}/Id`,
  `${TICKET_FIELDS.customerLookup}/CustomerCode`,
  `${TICKET_FIELDS.projectLookup}/Id`,
  `${TICKET_FIELDS.projectLookup}/ProjectCode`,
  `${TICKET_FIELDS.deviceLookup}/Id`,
  `${TICKET_FIELDS.deviceLookup}/DeviceCode`,
  `${TICKET_FIELDS.deviceLookup}/DeviceName`,
  `${TICKET_FIELDS.severityLookup}/Id`,
  `${TICKET_FIELDS.severityLookup}/SeverityCode`,
  `${TICKET_FIELDS.severityLookup}/Level`,
  `${TICKET_FIELDS.assignedTeamLookup}/Id`,
  `${TICKET_FIELDS.assignedTeamLookup}/TeamCode`,
  "Author/EMail",
  `${TICKET_FIELDS.closureFormResponseLookup}/Id`,
  `${TICKET_FIELDS.primaryAssignee}/Id`,
  `${TICKET_FIELDS.primaryAssignee}/EMail`,
  `${TICKET_FIELDS.primaryAssignee}/Title`,
  TICKET_FIELDS.createdAt,
  TICKET_FIELDS.modifiedAt,
] as const;

export const TICKET_SELECT_FIELDS = [
  ...STANDARD_TICKET_SELECT_FIELDS,
  TICKET_FIELDS.customerSnapshotJson,
  TICKET_FIELDS.projectSnapshotJson,
  TICKET_FIELDS.deviceSnapshotJson,
  TICKET_FIELDS.slaSnapshotJson,
] as const;

export function mapSharePointTicket(item: TicketListItem): ITicketReadModel {
  const id = requiredNumber(item[TICKET_FIELDS.id], "Ticket Id");
  const ticketCode = requiredText(item[TICKET_FIELDS.ticketNumber], "TicketCode");
  const subject = requiredText(item[TICKET_FIELDS.subject], "Subject");
  const status = requiredStatus(item[TICKET_FIELDS.status]);
  const channelLookup = lookupObject(item[TICKET_FIELDS.channelLookup]);
  const channelId = optionalLookupId(channelLookup, item[TICKET_FIELDS.channelLookupId]);
  const lookupChannelCode = optionalText(channelLookup?.ChannelCode);
  const source = lookupChannelCode || requiredChoice(item[TICKET_FIELDS.source], TKT_CHANNELS, "Channel");
  const customerId = optionalLookupId(item[TICKET_FIELDS.customerLookup], item[TICKET_FIELDS.customerLookupId]);
  const projectId = optionalLookupId(item[TICKET_FIELDS.projectLookup], item[TICKET_FIELDS.projectLookupId]);
  const createdAt = requiredDate(item[TICKET_FIELDS.createdAt], "Created");

  const waitingReason = optionalChoice(
    item[TICKET_FIELDS.waitingReason],
    TKT_WAITING_REASONS,
    "WaitingReason",
  );
  const approvalStatus = resolveApprovalStatus(item[TICKET_FIELDS.approvalStatus], status as TktStatus);
  if (status === "Waiting" && !waitingReason) {
    throw new Error(`Ticket #${id} is Waiting but has no WaitingReason.`);
  }

  const deviceId = optionalLookupId(item[TICKET_FIELDS.deviceLookup], item[TICKET_FIELDS.deviceLookupId]);
  const assignedTeamId = optionalLookupId(
    item[TICKET_FIELDS.assignedTeamLookup],
    item[TICKET_FIELDS.assignedTeamLookupId],
  );
  const severityId = optionalLookupId(item[TICKET_FIELDS.severityLookup], item[TICKET_FIELDS.severityLookupId]);
  const severityLookup = lookupObject(item[TICKET_FIELDS.severityLookup]);
  const closureFormResponseId = optionalLookupId(
    item[TICKET_FIELDS.closureFormResponseLookup],
    item[TICKET_FIELDS.closureFormResponseLookupId],
  );
  const customerCode = optionalText(item[TICKET_FIELDS.customerCode]);
  const projectCode = optionalText(item[TICKET_FIELDS.projectCode]);
  const deviceCode = optionalText(item[TICKET_FIELDS.deviceCode]);
  const serialNumber = optionalText(item[TICKET_FIELDS.serialNumber]);
  const rawScopeResolutionState = optionalText(item[TICKET_FIELDS.scopeResolutionState]);
  const scopeResolutionState = rawScopeResolutionState
    ? optionalChoice(rawScopeResolutionState, TICKET_SCOPE_RESOLUTION_STATES, "ScopeResolutionState")
    : undefined;
  // Domain callers still consume scopeStatus while they migrate. It is an
  // in-memory projection only; SharePoint persists ScopeResolutionState.
  const scopeStatus = scopeResolutionState === "Matched" || scopeResolutionState === "Corrected"
    ? "InScope"
    : scopeResolutionState;
  const customerLookup = lookupObject(item[TICKET_FIELDS.customerLookup]);
  const projectLookup = lookupObject(item[TICKET_FIELDS.projectLookup]);
  const deviceLookup = lookupObject(item[TICKET_FIELDS.deviceLookup]);
  const persistedDeviceSnapshot = deviceId
    ? parseSnapshot<ITicketDeviceSnapshot>(item[TICKET_FIELDS.deviceSnapshotJson], TICKET_FIELDS.deviceSnapshotJson)
    : undefined;
  const resolvedDeviceCode = persistedDeviceSnapshot?.code
    || deviceCode
    || optionalText(deviceLookup?.DeviceCode);
  const resolvedDeviceName = persistedDeviceSnapshot?.name
    || optionalText(deviceLookup?.DeviceName)
    || resolvedDeviceCode;
  const assignedTeamLookup = lookupObject(item[TICKET_FIELDS.assignedTeamLookup]);

  return {
    id,
    ticketCode,
    subject: stripHtml(subject),
    description: stripHtml(optionalText(item[TICKET_FIELDS.description])),
    source,
    channelId,
    status: status as TktStatus,
    waitingReason,
    approvalStatus,
    requesterEmail: optionalText(item[TICKET_FIELDS.requesterEmail]),
    requesterName: optionalText(item[TICKET_FIELDS.requesterName]),
    customerId,
    projectId,
    deviceId,
    // Region is not stored on TSS_Tickets; it is resolved live from the
    // linked Project's Region, falling back to the Customer's Region, so it
    // always reflects current master data instead of a frozen snapshot.
    region: resolveTicketRoutingRegion(projectLookup?.Region, customerLookup?.Region),
    severityId,
    severityCode: optionalText(severityLookup?.SeverityCode),
    severityLevel: optionalText(severityLookup?.Level),
    priority: optionalText(item[TICKET_FIELDS.priority]),
    ticketType: optionalText(item[TICKET_FIELDS.ticketType]),
    serialNumber,
    scopeResolutionState,
    scopeStatus,
    assignedTeamId,
    assignedTeamKey: optionalText(assignedTeamLookup?.TeamCode),
    createdByEmail: personEmail(item.Author),
    primaryAssigneeId: personEmail(item[TICKET_FIELDS.primaryAssignee]),
    primaryAssigneeName: personTitle(item[TICKET_FIELDS.primaryAssignee]),
    rootCause: richText(item[TICKET_FIELDS.rootCause]),
    workaround: richText(item[TICKET_FIELDS.workaround]),
    resolution: richText(item[TICKET_FIELDS.resolution]),
    closureFormResponseId,
    customerSnapshot: customerId
      ? parseSnapshot(item[TICKET_FIELDS.customerSnapshotJson], TICKET_FIELDS.customerSnapshotJson) || {
          id: customerId,
          code: customerCode || optionalText(customerLookup?.CustomerCode),
          name: optionalText(customerLookup?.CustomerCode),
        }
      : undefined,
    projectSnapshot: projectId
      ? parseSnapshot(item[TICKET_FIELDS.projectSnapshotJson], TICKET_FIELDS.projectSnapshotJson) || {
          id: projectId,
          code: projectCode || optionalText(projectLookup?.ProjectCode),
          name: optionalText(projectLookup?.ProjectCode),
        }
      : undefined,
    deviceSnapshot: deviceId
      ? {
          ...persistedDeviceSnapshot,
          id: persistedDeviceSnapshot?.id || deviceId,
          code: resolvedDeviceCode,
          name: resolvedDeviceName,
          serialNumber: persistedDeviceSnapshot?.serialNumber || serialNumber,
        }
      : undefined,
    slaSnapshot: parseSlaSnapshot(item[TICKET_FIELDS.slaSnapshotJson]),
    firstResponseAt: optionalDate(item[TICKET_FIELDS.firstResponseAt]),
    onsiteAt: optionalDate(item[TICKET_FIELDS.onsiteAt]),
    workaroundAt: optionalDate(item[TICKET_FIELDS.workaroundAt]),
    resolvedAt: optionalDate(item[TICKET_FIELDS.resolvedAt]),
    closedAt: optionalDate(item[TICKET_FIELDS.closedAt]),
    createdAt,
    version: etag(item),
  };
}

/**
 * Maps every fetched Ticket before failing, so SharePoint legacy-data issues
 * are reported together instead of being exposed one error at a time.
 */
export function mapSharePointTickets(items: readonly TicketListItem[]): readonly ITicketReadModel[] {
  const result = mapSharePointTicketsPartially(items);

  if (result.failures.length) {
    throw new Error(`Ticket mapping audit found ${result.failures.length} invalid record(s): ${result.failures.map((failure) => `${failure.ticketIdentifier}: ${failure.message}`).join(" | ")}`);
  }
  return result.items;
}

/**
 * Maps a queue batch without allowing one malformed SharePoint item to make
 * every valid Ticket in the batch unavailable.
 */
export function mapSharePointTicketsPartially(items: readonly TicketListItem[]): ITicketPartialMappingResult {
  const tickets: ITicketReadModel[] = [];
  const failures: ITicketMappingFailure[] = [];

  items.forEach((item, index) => {
    try {
      tickets.push(mapSharePointTicket(item));
    } catch (error) {
      failures.push({
        ticketIdentifier: optionalText(item[TICKET_FIELDS.ticketNumber]) || optionalText(item[TICKET_FIELDS.id]) || `row ${index + 1}`,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });

  return { items: tickets, failures };
}

function lookupObject(value: unknown): {
  Id?: number;
  Title?: string;
  CustomerCode?: string;
  ProjectCode?: string;
  DeviceCode?: string;
  DeviceName?: string;
  SeverityCode?: string;
  Level?: string;
  TeamCode?: string;
  ChannelCode?: string;
  Region?: string;
} | undefined {
  return value && typeof value === "object" ? value as { Id?: number; Title?: string } : undefined;
}

function optionalLookupId(value: unknown, valueId: unknown): number | undefined {
  const objectValue = lookupObject(value);
  const candidate = objectValue?.Id ?? valueId;
  return typeof candidate === "number" && candidate > 0
    ? candidate
    : typeof candidate === "string" && candidate.trim() && Number(candidate) > 0
      ? Number(candidate)
      : undefined;
}

function personEmail(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const person = value as { EMail?: unknown; Email?: unknown };
  return optionalText(person.EMail) || optionalText(person.Email);
}

function personTitle(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  return optionalText((value as { Title?: unknown }).Title);
}

function parseSnapshot<T>(value: unknown, field: string): T | undefined {
  const text = optionalText(value);
  if (!text) return undefined;
  const serialized = decodeHtmlEntities(
    /<[a-z][\s\S]*>/i.test(text) ? stripHtml(text) || "" : text,
  );
  if (!serialized) return undefined;
  try {
    return JSON.parse(serialized) as T;
  } catch (error) {
    throw new Error(`Invalid persisted Ticket ${field} JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function parseSlaSnapshot(value: unknown): ITicketSlaSnapshot | undefined {
  try {
    const raw = parseSnapshot<Record<string, unknown>>(value, TICKET_FIELDS.slaSnapshotJson);
    if (!raw) return undefined;
    return {
      policyCode: optionalText(raw.policyCode),
      policyRevisionLabel: optionalText(raw.policyRevisionLabel),
      slaCodeVersion: optionalText(raw.slaCodeVersion),
      policyVersion: optionalNumber(raw.policyVersion),
      state: optionalText(raw.state),
      responseDueAt: optionalDate(raw.responseDueAt),
      onsiteDueAt: optionalDate(raw.onsiteDueAt),
      workaroundDueAt: optionalDate(raw.workaroundDueAt),
      resolutionDueAt: optionalDate(raw.resolutionDueAt),
    };
  } catch (error) {
    // SlaSnapshotJson is a historical Note projection. The operational SLA
    // relation is read separately from TSS_TicketSLA, so a corrupt snapshot
    // must not hide an otherwise valid Ticket from queue/detail screens.
    ticketDiagnosticWarn("[TKT_SLA_SNAPSHOT_INVALID]", {
      message: error instanceof Error ? error.message : String(error),
    });
    return undefined;
  }
}

function requiredText(value: unknown, field: string): string {
  const text = optionalText(value);
  if (!text) throw new Error(`Ticket is missing required field ${field}.`);
  return text;
}

function optionalText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function richText(value: unknown): string | undefined {
  const text = optionalText(value);
  if (!text) return undefined;
  return decodeHtmlEntities(stripHtml(text) || "") || undefined;
}

function requiredNumber(value: unknown, field: string): number {
  const number = optionalNumber(value);
  if (!number) throw new Error(`Ticket is missing required numeric field ${field}.`);
  return number;
}

function optionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

function requiredDate(value: unknown, field: string): Date {
  const date = optionalDate(value);
  if (!date) throw new Error(`Ticket is missing required date field ${field}.`);
  return date;
}

function optionalDate(value: unknown): Date | undefined {
  const text = optionalText(value);
  if (!text) return undefined;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) throw new Error(`Ticket contains an invalid date '${text}'.`);
  return date;
}

function requiredChoice<T extends readonly string[]>(value: unknown, choices: T, field: string): T[number] {
  const text = requiredText(value, field);
  if (choices.indexOf(text as T[number]) < 0) throw new Error(`Ticket has invalid ${field} '${text}'.`);
  return text as T[number];
}

function requiredStatus(value: unknown): TktStatus {
  const rawStatus = requiredText(value, "Status");
  const status = LEGACY_STATUS_READ_ALIASES[rawStatus] || rawStatus;
  if (TKT_STATUSES.indexOf(status as typeof TKT_STATUSES[number]) < 0) {
    throw new Error(`Ticket has invalid Status '${rawStatus}'.`);
  }
  return status as TktStatus;
}

function resolveApprovalStatus(value: unknown, status: TktStatus): typeof TKT_APPROVAL_STATUSES[number] {
  const approvalStatus = optionalText(value);
  if (!approvalStatus) {
    if (status === "PendingApproval") {
      throw new Error("Ticket is PendingApproval but is missing required ApprovalStatus.");
    }
    return "NotRequired";
  }
  if (TKT_APPROVAL_STATUSES.indexOf(approvalStatus as typeof TKT_APPROVAL_STATUSES[number]) < 0) {
    throw new Error(`Ticket has invalid ApprovalStatus '${approvalStatus}'.`);
  }
  return approvalStatus as typeof TKT_APPROVAL_STATUSES[number];
}

function optionalChoice<T extends readonly string[]>(value: unknown, choices: T, field: string): T[number] | undefined {
  const text = optionalText(value);
  if (!text) return undefined;
  if (choices.indexOf(text as T[number]) < 0) throw new Error(`Ticket has invalid ${field} '${text}'.`);
  return text as T[number];
}

function etag(item: TicketListItem): string | undefined {
  const direct = optionalText(item["@odata.etag"]);
  if (direct) return direct;
  const metadata = item.__metadata;
  if (metadata && typeof metadata === "object") return optionalText((metadata as { etag?: unknown }).etag);
  return optionalText(item.OData__UIVersionString);
}

function stripHtml(value?: string): string | undefined {
  if (!value) return undefined;
  if (!/<[a-z][\s\S]*>/i.test(value)) return value;
  return value
    .replace(/<br\s*\/?>(\r?\n)?/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .trim();
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) => String.fromCharCode(parseInt(code, 16)))
    .trim();
}
