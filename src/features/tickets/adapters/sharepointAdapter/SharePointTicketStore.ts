import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL, ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE, ENV_TSS_TICKETS_LIST_TITLE } from "@config/EnvConfig";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketReadModel } from "../../contracts/ITicketContracts";
import type { ITicketCommandStore } from "../../services/TicketCommandService";
import { mapSharePointTicket, TICKET_SELECT_FIELDS, TICKET_EXPAND_FIELDS, STANDARD_TICKET_SELECT_FIELDS, type TicketListItem } from "./TicketSharePointMapper";
import { serializeTicketCreate, serializeTicketUpdate } from "./TicketSharePointSerializer";
import SharePointTicketParticipantRepository from "./SharePointTicketParticipantRepository";

export default class SharePointTicketStore extends ListRepository implements ITicketCommandStore {
  private readonly participants: SharePointTicketParticipantRepository;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.participants = new SharePointTicketParticipantRepository(context);
  }

  public async getById(id: number): Promise<ITicketReadModel | undefined> {
    const item = await this.getItemById<TicketListItem>(this.listTitle(), id, {
      select: TICKET_SELECT_FIELDS.slice(),
      expand: TICKET_EXPAND_FIELDS.slice(),
    });
    if (!item) return undefined;
    const ticket = mapSharePointTicket(item);
    return { ...ticket, primaryAssigneeId: await this.participants.getPrimary(id) };
  }

  public async create(ticket: ITicketReadModel): Promise<ITicketReadModel> {
    const payload = serializeTicketCreate(ticket);
    const item = await this.addItem<TicketListItem>(this.listTitle(), payload);
    const id = this.toNumber(item.Id);
    if (!id) throw new Error("SharePoint did not return the new Ticket item id.");
    const created = await this.getById(id);
    if (!created) throw new Error(`Ticket #${id} was not found after create.`);
    return created;
  }

  public async update(id: number, changes: Partial<ITicketReadModel>, expectedVersion?: string): Promise<ITicketReadModel> {
    if (!expectedVersion) throw new Error("Expected ETag is required for SharePoint ticket update.");
    const payload = serializeTicketUpdate(changes);
    await this.updateWithEtag(id, payload, expectedVersion);
    const updated = await this.getById(id);
    if (!updated) throw new Error(`Ticket #${id} was not found after update.`);
    return updated;
  }

  public async exists(ticketNumber: string): Promise<boolean> {
    try {
      const sanitized = ticketNumber.replace(/'/g, "''");
      const result = await this.getItems<TicketListItem>(this.listTitle(), {
        filter: `TicketCode eq '${sanitized}'`,
        select: ["Id"],
        top: 1,
      });
      return result.items.length > 0;
    } catch {
      return false;
    }
  }

  public assignPrimaryAssignee(ticketId: number, participantLogin: string): Promise<void> {
    return this.participants.assignPrimary(ticketId, participantLogin);
  }

  public async list(): Promise<readonly ITicketReadModel[]> {
    const result = await this.getItems<TicketListItem>(this.listTitle(), {
      select: TICKET_SELECT_FIELDS.slice(),
      expand: TICKET_EXPAND_FIELDS.slice(),
      top: 100,
      orderBy: [{ field: "Id", ascending: false }],
    });
    return result.items.map(mapSharePointTicket);
  }

  public async appendActivity(activity: { ticketId: number; type: string; actorId: string; occurredAt: Date; content?: string; durationMinutes?: number; previousValueJson?: string; newValueJson?: string }): Promise<void> {
    if (!ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE) return;
    try {
      await this.addItem(ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE, {
        TicketIdId: activity.ticketId,
        ActivityType: this.activityType(activity.type),
        OccurredAt: activity.occurredAt.toISOString(),
        Content: activity.content || `${activity.type} by ${activity.actorId}`,
        DurationMinutes: activity.durationMinutes,
        PreviousValueJson: activity.previousValueJson,
        NewValueJson: activity.newValueJson,
      });
    } catch {
      try {
        await this.addItem(ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE, {
          TicketId: activity.ticketId,
          ActivityType: this.activityType(activity.type),
          OccurredAt: activity.occurredAt.toISOString(),
          Content: activity.content || `${activity.type} by ${activity.actorId}`,
          DurationMinutes: activity.durationMinutes,
          PreviousValueJson: activity.previousValueJson,
          NewValueJson: activity.newValueJson,
        });
      } catch {
        // Activity log failure must not block primary ticket creation
      }
    }
  }

  private listTitle(): string {
    if (!ENV_TSS_TICKETS_LIST_TITLE) throw new Error("TSS_TICKETS_LIST_TITLE is not configured.");
    return ENV_TSS_TICKETS_LIST_TITLE;
  }

  private activityType(type: string): "Worklog" | "Assign" | "Status" | "Escalate" | "Approval" {
    if (type === "Worklog") return "Worklog";
    if (type === "Assign") return "Assign";
    if (type === "Escalated") return "Escalate";
    if (type === "Approval" || type === "RejectApproval") return "Approval";
    return "Status";
  }

  private async updateWithEtag(id: number, payload: Record<string, unknown>, etag: string): Promise<void> {
    const entityType = await this.ensureListItemEntityType(this.listTitle());
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      this.buildListItemEndpoint(this.listTitle(), id),
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
          "IF-MATCH": etag,
          "X-HTTP-Method": "MERGE",
        },
        body: JSON.stringify({ __metadata: { type: entityType }, ...payload }),
      },
    );
    if (response.status === 412) throw new Error("ConcurrencyConflict: ticket has changed.");
    if (!response.ok) throw new Error(`Ticket update failed with status ${response.status}.`);
  }

}
