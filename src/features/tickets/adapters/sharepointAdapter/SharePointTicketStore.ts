import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL, ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE, ENV_TSS_TICKETS_LIST_TITLE } from "@config/EnvConfig";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketQueryInput, ITicketReadModel, TktStatus } from "../../contracts/ITicketContracts";
import type { ITicketActivityWriteResult, TicketActivityPersistenceState } from "../../contracts/ITicketContracts";
import type { ITicketActivityRecord } from "../../contracts/ITicketDependencyGateways";
import type { ITicketCommandStore } from "../../services/TicketCommandService";
import { mapSharePointTicket, mapSharePointTickets, TICKET_SELECT_FIELDS, TICKET_EXPAND_FIELDS, STANDARD_TICKET_SELECT_FIELDS, type TicketListItem } from "./TicketSharePointMapper";
import { serializeTicketCreate, serializeTicketUpdate } from "./TicketSharePointSerializer";
import SharePointTicketParticipantRepository from "./SharePointTicketParticipantRepository";
import { SharePointTicketActivityQuery } from "./SharePointTicketActivityQuery";

export default class SharePointTicketStore extends ListRepository implements ITicketCommandStore {
  private readonly participants: SharePointTicketParticipantRepository;
  private readonly activityQuery: SharePointTicketActivityQuery;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.participants = new SharePointTicketParticipantRepository(context);
    this.activityQuery = new SharePointTicketActivityQuery(context);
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
    let id: number | undefined;
    try {
      const item = await this.addTicketItemWithoutRetry(payload);
      id = this.toNumber(item.Id);
    } catch (error) {
      const reconciled = await this.reconcileByTicketCode(ticket.ticketCode);
      if (reconciled) return reconciled;
      throw error;
    }

    if (!id) {
      const reconciled = await this.reconcileByTicketCode(ticket.ticketCode);
      if (reconciled) return reconciled;
      throw new Error("SharePoint did not return the new Ticket item id.");
    }

    try {
      const created = await this.getById(id);
      if (created) return created;
    } catch (error) {
      const reconciled = await this.reconcileByTicketCode(ticket.ticketCode);
      if (reconciled) return reconciled;
      throw error;
    }

    const reconciled = await this.reconcileByTicketCode(ticket.ticketCode);
    if (reconciled) return reconciled;
    throw new Error(`Ticket #${id} was not found after create.`);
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

  public synchronizeAssignmentParticipants(ticketId: number, primaryAssigneeLogin: string, collaboratorLogins: readonly string[]): Promise<void> {
    return this.participants.synchronizeAssignment({ ticketId, primaryAssigneeLogin, collaboratorLogins });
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

  public async listPage(input?: ITicketQueryInput): Promise<import("../../contracts/ITicketContracts").ITicketQueryPage> {
    const page = Math.max(1, input?.page || 1);
    const pageSize = Math.min(100, Math.max(1, input?.pageSize || 10));
    const result = await this.getItems<TicketListItem>(this.listTitle(), {
      select: TICKET_SELECT_FIELDS.slice(),
      expand: TICKET_EXPAND_FIELDS.slice(),
      filter: this.buildListFilter(input),
      top: pageSize,
      orderBy: [{ field: "Id", ascending: false }],
      params: page > 1 ? { "$skip": String((page - 1) * pageSize) } : undefined,
    });
    return { items: mapSharePointTickets(result.items), page, pageSize, hasNextPage: Boolean(result.nextLink) };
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
      filters.push(`(substringof(${search},TicketCode) or substringof(${search},Subject) or substringof(${search},RequesterEmail) or substringof(${search},CustomerCode) or substringof(${search},ProjectCode) or substringof(${search},DeviceCode) or substringof(${search},SerialNumber))`);
    }
    if (input.createdFrom) filters.push(`Created ge datetime'${input.createdFrom.toISOString()}'`);
    if (input.createdTo) filters.push(`Created le datetime'${input.createdTo.toISOString()}'`);
    return filters.length ? filters.join(" and ") : undefined;
  }

  public async appendActivity(activity: { ticketId: number; type: string; actorId: string; occurredAt: Date; content?: string; durationMinutes?: number; previousValueJson?: string; newValueJson?: string; linksJson?: string; idempotencyKey?: string; persistenceState?: TicketActivityPersistenceState }): Promise<ITicketActivityWriteResult> {
    const listTitle = this.activityListTitle();
    const idempotencyKey = activity.idempotencyKey || `legacy:${activity.ticketId}:${activity.type}:${activity.occurredAt.getTime()}`;
    const existing = await this.findActivityByIdempotencyKey(idempotencyKey);
    if (existing) return existing;
    const payload = {
      TicketIdId: activity.ticketId,
      ActivityType: this.activityType(activity.type),
      OccurredAt: activity.occurredAt.toISOString(),
      Content: activity.content || `${activity.type} by ${activity.actorId}`,
      DurationMinutes: activity.durationMinutes,
      PreviousValueJson: activity.previousValueJson,
      NewValueJson: activity.newValueJson,
      IdempotencyKey: idempotencyKey,
      LinksJson: activity.linksJson,
      PersistenceState: activity.persistenceState || "Completed",
    };
    let item: { Id?: unknown };
    try {
      item = await this.addActivityItemWithoutRetry(listTitle, payload);
    } catch (error) {
      const reconciled = await this.findActivityByIdempotencyKey(idempotencyKey);
      if (reconciled) return reconciled;
      throw error;
    }
    const id = this.toNumber(item.Id);
    if (!id) {
      const reconciled = await this.findActivityByIdempotencyKey(idempotencyKey);
      if (reconciled) return reconciled;
      throw new Error("SharePoint did not return the new Ticket Activity item id.");
    }
    return {
      id,
      idempotencyKey,
      persistenceState: activity.persistenceState || "Completed",
      version: this.itemEtag(item),
    };
  }

  public async updateActivityPersistenceState(activityId: number, state: TicketActivityPersistenceState, expectedVersion?: string): Promise<void> {
    const current = await this.getItemById<Record<string, unknown>>(this.activityListTitle(), activityId, {
      select: ["Id", "PersistenceState", "OData__UIVersionString"],
    });
    if (!current) throw new Error(`Ticket Activity #${activityId} was not found.`);
    if (current.PersistenceState === state) return;
    // Native attachment changes can advance the item ETag after Activity create,
    // therefore the freshly read ETag is authoritative for this state transition.
    const version = this.itemEtag(current) || expectedVersion;
    if (!version) throw new Error(`ConcurrencyConflict: Activity #${activityId} has no SharePoint ETag.`);
    try {
      await this.updateActivityWithEtag(activityId, { PersistenceState: state }, version);
    } catch (error) {
      if (!(error instanceof Error) || !error.message.includes("ConcurrencyConflict")) throw error;
      const reloaded = await this.getItemById<Record<string, unknown>>(this.activityListTitle(), activityId, {
        select: ["Id", "PersistenceState"],
      });
      if (reloaded?.PersistenceState === state) return;
      throw error;
    }
  }

  public async getActivity(ticketId: number, activityId: number): Promise<ITicketActivityRecord | undefined> {
    if (this.activityQuery.getById) return this.activityQuery.getById(ticketId, activityId);
    const records = await this.activityQuery.list(ticketId);
    return records.find((record) => record.id === activityId);
  }

  public async listActivities(ticketId: number): Promise<readonly ITicketActivityRecord[]> {
    return this.activityQuery.list(ticketId, 1, 200);
  }

  private listTitle(): string {
    if (!ENV_TSS_TICKETS_LIST_TITLE) throw new Error("TSS_TICKETS_LIST_TITLE is not configured.");
    return ENV_TSS_TICKETS_LIST_TITLE;
  }

  /**
   * Ticket creation is intentionally not sent through ListRepository.addItem because
   * the generic repository retries POST requests. A timed-out SharePoint create is
   * ambiguous; retrying it blindly can create another Ticket item.
   */
  private async addTicketItemWithoutRetry(payload: Record<string, unknown>): Promise<TicketListItem> {
    const entityTypeName = await this.ensureListItemEntityType(this.listTitle());
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      this.buildListItemsEndpoint(this.listTitle()),
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
        },
        body: JSON.stringify({ __metadata: { type: entityTypeName }, ...payload }),
      },
      { maxRetries: 0 },
    );

    const responseText = await response.text();
    if (!response.ok) {
      throw new Error(`Không thể tạo Ticket trong danh sách ${this.listTitle()}. Mã lỗi ${response.status}. ${responseText}`);
    }
    if (!responseText.trim()) return {};

    try {
      const parsed = JSON.parse(responseText);
      return (parsed?.d ?? parsed) as TicketListItem;
    } catch (error) {
      throw new Error(`SharePoint trả về response không phải JSON khi tạo Ticket: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async reconcileByTicketCode(ticketCode: string): Promise<ITicketReadModel | undefined> {
    try {
      const escaped = ticketCode.replace(/'/g, "''");
      const result = await this.getItems<TicketListItem>(this.listTitle(), {
        filter: `TicketCode eq '${escaped}'`,
        select: ["Id"],
        top: 2,
      });
      if (result.items.length > 1) {
        throw new Error(`More than one Ticket exists with TicketCode '${ticketCode}'.`);
      }
      const id = this.toNumber(result.items[0]?.Id);
      if (!id) return undefined;
      return this.getById(id);
    } catch (error) {
      console.error("[TKT] Ticket create reconciliation failed.", { ticketCode, error });
      return undefined;
    }
  }

  private activityType(type: string): "Worklog" | "WorklogCorrection" | "Assign" | "Status" | "Escalate" | "Approval" {
    if (type === "Worklog") return "Worklog";
    if (type === "WorklogCorrection") return "WorklogCorrection";
    if (type === "Assign") return "Assign";
    if (type === "Escalated" || type === "Escalate") return "Escalate";
    if (type === "Approval" || type === "Approve" || type === "RejectApproval" || type === "Reject") return "Approval";
    return "Status";
  }

  private activityListTitle(): string {
    if (!ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE) {
      throw new Error("TSS_TICKET_ACTIVITIES_LIST_TITLE is not configured.");
    }
    return ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE;
  }

  private async findActivityByIdempotencyKey(idempotencyKey: string): Promise<ITicketActivityWriteResult | undefined> {
    const result = await this.getItems<{ Id?: unknown; PersistenceState?: TicketActivityPersistenceState; __metadata?: { etag?: string }; OData__UIVersionString?: string }>(this.activityListTitle(), {
      filter: `IdempotencyKey eq '${idempotencyKey.replace(/'/g, "''")}'`,
      select: ["Id", "PersistenceState", "IdempotencyKey", "OData__UIVersionString"],
      top: 2,
    });
    if (result.items.length > 1) throw new Error(`More than one Ticket Activity exists with IdempotencyKey '${idempotencyKey}'.`);
    const id = this.toNumber(result.items[0]?.Id);
    return id
      ? { id, idempotencyKey, persistenceState: result.items[0]?.PersistenceState || "Completed", version: this.itemEtag(result.items[0]) }
      : undefined;
  }

  private async addActivityItemWithoutRetry(listTitle: string, payload: Record<string, unknown>): Promise<{ Id?: unknown }> {
    const entityTypeName = await this.ensureListItemEntityType(listTitle);
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      this.buildListItemsEndpoint(listTitle),
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
        },
        body: JSON.stringify({ __metadata: { type: entityTypeName }, ...payload }),
      },
      { maxRetries: 0 },
    );
    const responseText = await response.text();
    if (!response.ok) throw new Error(`Không thể tạo Ticket Activity. Mã lỗi ${response.status}. ${responseText}`);
    if (!responseText.trim()) return {};
    const parsed = JSON.parse(responseText);
    return (parsed?.d ?? parsed) as { Id?: unknown };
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

  private async updateActivityWithEtag(id: number, payload: Record<string, unknown>, etag: string): Promise<void> {
    const entityType = await this.ensureListItemEntityType(this.activityListTitle());
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      this.buildListItemEndpoint(this.activityListTitle(), id),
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
      { maxRetries: 0 },
    );
    if (response.status === 412) throw new Error("ConcurrencyConflict: Ticket Activity has changed.");
    if (!response.ok) throw new Error(`Ticket Activity update failed with status ${response.status}.`);
  }

  private itemEtag(item: Record<string, unknown> | undefined): string | undefined {
    if (!item) return undefined;
    const direct = item["@odata.etag"];
    if (typeof direct === "string" && direct.trim()) return direct;
    const metadata = item.__metadata as { etag?: unknown } | undefined;
    if (typeof metadata?.etag === "string" && metadata.etag.trim()) return metadata.etag;
    const version = item.OData__UIVersionString;
    return typeof version === "string" && version.trim() ? version : undefined;
  }

}
