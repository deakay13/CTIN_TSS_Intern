import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL, ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE, ENV_TSS_TICKETS_LIST_TITLE } from "@config/EnvConfig";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketQueryInput, ITicketReadModel, TktStatus } from "../../contracts/ITicketContracts";
import type { ITicketCommandStore } from "../../services/TicketCommandService";
import { mapSharePointTicket, mapSharePointTickets, TICKET_SELECT_FIELDS, TICKET_EXPAND_FIELDS, STANDARD_TICKET_SELECT_FIELDS, type TicketListItem } from "./TicketSharePointMapper";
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
    return {
      ...ticket,
      primaryAssigneeId: ticket.primaryAssigneeId || await this.participants.getPrimary(id),
    };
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
    if (!expectedVersion) throw new Error("ConcurrencyConflict: expected SharePoint ETag is required for Ticket updates.");
    const versionToUse = expectedVersion;
    const primaryAssigneeUserId = changes.primaryAssigneeId
      ? await this.ensureUser(changes.primaryAssigneeId)
      : undefined;
    const payload = serializeTicketUpdate(changes, primaryAssigneeUserId);
    await this.updateWithEtag(id, payload, versionToUse);
    const updated = await this.getById(id);
    if (!updated) throw new Error(`Ticket #${id} was not found after update.`);
    return updated;
  }

  public async exists(ticketNumber: string): Promise<boolean> {
    const sanitized = ticketNumber.replace(/'/g, "''");
    const result = await this.getItems<TicketListItem>(this.listTitle(), {
      filter: `TicketCode eq '${sanitized}'`,
      select: ["Id"],
      top: 1,
    });
    return result.items.length > 0;
  }

  public assignPrimaryAssignee(ticketId: number, participantLogin: string): Promise<void> {
    return this.participants.assignPrimary(ticketId, participantLogin);
  }

  public addParticipant(ticketId: number, participantLogin: string, role: "Assignee" | "Collaborator" | "Approver"): Promise<void> {
    return this.participants.add({ ticketId, participantLogin, role });
  }

  public async list(input?: ITicketQueryInput): Promise<readonly ITicketReadModel[]> {
    const items = await this.getAllItems<TicketListItem>(this.listTitle(), {
      select: TICKET_SELECT_FIELDS.slice(),
      expand: TICKET_EXPAND_FIELDS.slice(),
      filter: this.buildListFilter(input),
      top: 200,
      orderBy: [{ field: "Id", ascending: false }],
    });
    return mapSharePointTickets(items);
  }

  private buildListFilter(input?: ITicketQueryInput): string | undefined {
    if (!input) return undefined;
    const filters: string[] = [];
    const quote = (value: string): string => `'${value.replace(/'/g, "''")}'`;
    if (input.status) {
      const statuses = Array.isArray(input.status) ? input.status : [input.status];
      if (statuses.length) filters.push(`(${statuses.map((status: TktStatus) => `Status eq ${quote(status)}`).join(" or ")})`);
    }
    if (input.customerId !== undefined) filters.push(`CustomerIdId eq ${input.customerId}`);
    if (input.projectId !== undefined) filters.push(`ProjectIdId eq ${input.projectId}`);
    if (input.assignedTeamId !== undefined) filters.push(`AssignedTeamIdId eq ${input.assignedTeamId}`);
    if (input.assigneeId) filters.push(`PrimaryAssignee/EMail eq ${quote(input.assigneeId.trim())}`);
    if (input.requesterEmail) {
      const requester = quote(input.requesterEmail.trim());
      filters.push(`(RequesterEmail eq ${requester} or PrimaryAssignee/EMail eq ${requester})`);
    }
    if (input.priority) filters.push(`Priority eq ${quote(input.priority)}`);
    if (input.ticketType) filters.push(`TicketType eq ${quote(input.ticketType)}`);
    if (input.search?.trim()) {
      const search = quote(input.search.trim());
      filters.push(`(substringof(${search},TicketCode) eq true or substringof(${search},Subject) eq true or substringof(${search},RequesterEmail) eq true or substringof(${search},CustomerCode) eq true or substringof(${search},ProjectCode) eq true or substringof(${search},DeviceCode) eq true or substringof(${search},SerialNumber) eq true)`);
    }
    if (input.createdFrom) filters.push(`Created ge datetime'${input.createdFrom.toISOString()}'`);
    if (input.createdTo) filters.push(`Created le datetime'${input.createdTo.toISOString()}'`);
    return filters.length ? filters.join(" and ") : undefined;
  }

  public async appendActivity(activity: { ticketId: number; type: string; actorId: string; occurredAt: Date; content?: string; durationMinutes?: number; previousValueJson?: string; newValueJson?: string }): Promise<void> {
    if (!ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE) {
      throw new Error("TSS_TICKET_ACTIVITIES_LIST_TITLE is not configured.");
    }
    await this.addItem(ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE, {
      TicketIdId: activity.ticketId,
      ActivityType: this.activityType(activity.type),
      OccurredAt: activity.occurredAt.toISOString(),
      Content: activity.content || `${activity.type} by ${activity.actorId}`,
      DurationMinutes: activity.durationMinutes,
      PreviousValueJson: activity.previousValueJson,
      NewValueJson: activity.newValueJson,
    });
  }

  private listTitle(): string {
    if (!ENV_TSS_TICKETS_LIST_TITLE) throw new Error("TSS_TICKETS_LIST_TITLE is not configured.");
    return ENV_TSS_TICKETS_LIST_TITLE;
  }

  private activityType(type: string): "Worklog" | "Assign" | "Status" | "Escalate" | "Approval" {
    if (type === "Worklog") return "Worklog";
    if (type === "Assign") return "Assign";
    if (type === "Escalated" || type === "Escalate") return "Escalate";
    if (type === "Approval" || type === "Approve" || type === "RejectApproval" || type === "Reject") return "Approval";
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
