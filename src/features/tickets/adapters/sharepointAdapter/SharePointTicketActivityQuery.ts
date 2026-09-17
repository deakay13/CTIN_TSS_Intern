import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketActivityPage, ITicketActivityQuery, ITicketActivityRecord } from "../../contracts/ITicketDependencyGateways";
import type { TicketActivityPersistenceState, IWorklogLink } from "../../contracts/ITicketContracts";
import { toPlainActivityText } from "./sharePointActivityText";

interface IActivityAuthor { EMail?: string; Title?: string; }
interface IActivityRow {
  Id?: number;
  ActivityType?: string;
  Content?: string;
  PreviousValueJson?: string;
  NewValueJson?: string;
  DurationMinutes?: number;
  OccurredAt?: string;
  LinksJson?: string;
  PersistenceState?: TicketActivityPersistenceState;
  IdempotencyKey?: string;
  Author?: IActivityAuthor;
  __metadata?: { etag?: string };
  "@odata.etag"?: string;
  OData__UIVersionString?: string;
}

export class SharePointTicketActivityQuery
  extends ListRepository
  implements ITicketActivityQuery
{
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async list(
    ticketId: number,
    page = 1,
    pageSize = 200,
  ): Promise<readonly ITicketActivityRecord[]> {
    if (!ticketId || ticketId <= 0) return [];
    const normalizedPage = Math.max(1, Math.floor(page));
    const normalizedSize = Math.min(Math.max(Math.floor(pageSize), 1), 200);
    let continuationToken: string | undefined;
    let currentPage = 1;
    do {
      const result = await this.listPage(ticketId, normalizedSize, continuationToken);
      if (currentPage === normalizedPage) return result.items;
      continuationToken = result.continuationToken;
      currentPage += 1;
    } while (continuationToken);
    return [];
  }

  public async listPending(ticketId: number): Promise<readonly ITicketActivityRecord[]> {
    if (!Number.isInteger(ticketId) || ticketId <= 0) return [];
    const result = await this.getAllItems<IActivityRow>(this.listTitle(), {
      select: [
        "Id", "ActivityType", "Content", "PreviousValueJson", "NewValueJson",
        "DurationMinutes", "OccurredAt", "LinksJson", "PersistenceState", "IdempotencyKey",
        "Author/EMail", "Author/Title", "TicketId/Id", "Created", "OData__UIVersionString",
      ],
      expand: ["Author", "TicketId"],
      filter: `TicketIdId eq ${ticketId} and PersistenceState eq 'Pending' and (ActivityType eq 'Status' or ActivityType eq 'Approval' or ActivityType eq 'Assign')`,
      orderBy: [{ field: "OccurredAt", ascending: false }],
      top: 200,
    });
    return result.map((item) => this.mapActivity(item));
  }

  public async listPage(ticketId: number, pageSize = 200, continuationToken?: string): Promise<ITicketActivityPage> {
    if (!ticketId || ticketId <= 0) return { items: [] };
    const listTitle = this.listTitle();
    const normalizedSize = Math.min(Math.max(Math.floor(pageSize), 1), 200);
    const result = continuationToken
      ? await this.getItemsByUrl<IActivityRow>(continuationToken)
      : await this.getItems<IActivityRow>(listTitle, {
      select: [
        "Id",
        "ActivityType",
        "Content",
        "PreviousValueJson",
        "NewValueJson",
        "DurationMinutes",
        "OccurredAt",
        "LinksJson",
        "PersistenceState",
        "IdempotencyKey",
        "Author/EMail",
        "Author/Title",
        "TicketId/Id",
        "Created",
        "OData__UIVersionString",
      ],
      expand: ["Author", "TicketId"],
      filter: `TicketIdId eq ${ticketId}`,
      orderBy: [{ field: "OccurredAt", ascending: false }],
      top: normalizedSize,
    });
    if (continuationToken && result.nextLink === continuationToken) {
      throw new Error("Ticket activity continuation repeated.");
    }
    return {
      items: result.items.map((item) => this.mapActivity(item)),
      continuationToken: result.nextLink,
    };
  }

  public async getById(ticketId: number, activityId: number): Promise<ITicketActivityRecord | undefined> {
    if (!Number.isInteger(ticketId) || ticketId <= 0 || !Number.isInteger(activityId) || activityId <= 0) return undefined;
    const result = await this.getItems<IActivityRow>(this.listTitle(), {
      select: [
        "Id", "ActivityType", "Content", "PreviousValueJson", "NewValueJson",
        "DurationMinutes", "OccurredAt", "LinksJson", "PersistenceState", "IdempotencyKey",
        "Author/EMail", "Author/Title", "TicketId/Id", "Created", "OData__UIVersionString",
      ],
      expand: ["Author", "TicketId"],
      filter: `Id eq ${activityId} and TicketIdId eq ${ticketId}`,
      top: 1,
    });
    return result.items[0] ? this.mapActivity(result.items[0]) : undefined;
  }

  private mapActivity(item: IActivityRow): ITicketActivityRecord {
      const rawDate = item.OccurredAt;
      const occurredAt = rawDate ? new Date(rawDate) : undefined;
      if (!occurredAt || Number.isNaN(occurredAt.getTime())) {
        throw new Error(`Ticket activity #${item.Id || "?"} has an invalid OccurredAt.`);
      }
      const actorId = item.Author?.EMail || item.Author?.Title;
      if (!actorId) throw new Error(`Ticket activity #${item.Id || "?"} has no SharePoint Author.`);
      if (!item.ActivityType) throw new Error(`Ticket activity #${item.Id || "?"} has no ActivityType.`);
      const links = parseLinks(item.LinksJson);
      const content = typeof item.Content === "string"
        ? toPlainActivityText(item.Content)
        : undefined;
      return {
        id: item.Id,
        idempotencyKey: item.IdempotencyKey?.trim() || undefined,
        type: item.ActivityType,
        actorId,
        occurredAt,
        // RMA activities are linked to the RMA record. If an older or
        // inconsistent SharePoint response omits Content, keep the timeline
        // actionable instead of rendering an empty detail row.
        content: content || inferRmaActivityContent(item.IdempotencyKey, links),
        durationMinutes: item.DurationMinutes,
        previousValueJson: item.PreviousValueJson,
        newValueJson: item.NewValueJson,
        links,
        persistenceState: item.PersistenceState || "Completed",
        correctionOfActivityId: parseCorrectionActivityId(item.NewValueJson),
        correctionReason: parseCorrectionReason(item.NewValueJson),
        version: item["@odata.etag"] || item.__metadata?.etag || item.OData__UIVersionString,
      };
  }

  private listTitle(): string {
    if (!ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE) {
      throw new Error("TSS_TICKET_ACTIVITIES_LIST_TITLE is not configured.");
    }
    return ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE;
  }
}

function parseLinks(value?: string): readonly IWorklogLink[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is { url: string; label?: string } => Boolean(item && typeof item.url === "string"))
      .map((item) => ({ url: item.url.trim(), label: typeof item.label === "string" ? item.label.trim() || undefined : undefined }))
      .filter((item) => isAllowedWorklogUrl(item.url));
  } catch {
    return [];
  }
}

const KNOWN_RMA_EVENT_TYPES: ReadonlySet<string> = new Set([
  "Created", "Updated", "OwnerChanged", "SubmittedToVendor", "VendorProcessingStarted",
  "GoodDeviceReceived", "ReplacementFinalized", "InstallationVerified", "DefectiveDeviceReceived",
  "DefectiveDeviceReturned", "Closed", "VendorRejected", "Cancelled", "Reopened",
  "Correction", "OperationFailed",
]);

const isRmaLink = (link: IWorklogLink): boolean => {
  try {
    const parsed = new URL(link.url);
    return /(?:^|[?#/&])assets(?:[/?&#]|$)/i.test(parsed.hash || parsed.pathname)
      && /(?:^|[?&])section=rma(?:&|$)/i.test(parsed.hash || parsed.search);
  } catch {
    return false;
  }
};

const inferRmaEventType = (idempotencyKey?: string): string | undefined => {
  if (!idempotencyKey) return undefined;
  return idempotencyKey
    .split(":")
    .reverse()
    .find((part) => KNOWN_RMA_EVENT_TYPES.has(part));
};

const inferRmaActivityContent = (
  idempotencyKey: string | undefined,
  links: readonly IWorklogLink[],
): string | undefined => {
  const rmaLink = links.find(isRmaLink);
  if (!rmaLink) return undefined;
  const label = rmaLink.label || "RMA";
  const eventType = inferRmaEventType(idempotencyKey);
  return eventType ? `[RMA] ${label} - ${eventType}` : `[RMA] ${label}`;
};

function isAllowedWorklogUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function parseCorrectionActivityId(value?: string): number | undefined {
  if (!value) return undefined;
  try {
    const parsed = JSON.parse(value) as { correctionOfActivityId?: unknown };
    return typeof parsed.correctionOfActivityId === "number" && parsed.correctionOfActivityId > 0
      ? parsed.correctionOfActivityId
      : undefined;
  } catch {
    return undefined;
  }
}

function parseCorrectionReason(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const parsed = JSON.parse(value) as { correctionReason?: unknown };
    return typeof parsed.correctionReason === "string" ? parsed.correctionReason : undefined;
  } catch {
    return undefined;
  }
}
