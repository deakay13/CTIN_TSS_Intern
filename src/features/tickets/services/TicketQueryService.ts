import type { ITicketQueryInput, ITicketQueryPage, ITicketQueryService, ITicketActor, ITicketReadModel, ITicketQueueCountResult } from "../contracts/ITicketContracts";
import type { ITicketCommandStore } from "../contracts/ITicketCommandStore";
import type { IAuthorizedTicketQueryGateway, ITicketAccessGateway } from "../contracts/ITicketDependencyGateways";
import { TICKET_PERMISSION_ACTION_CODES } from "../contracts/TicketAuthorization";
import { ticketDiagnosticInfo } from "./ticketDiagnostics";
import { createTicketQueryFallbackPage } from "./policies/TicketQueryFallbackPolicy";

export class TicketQueryService implements ITicketQueryService {
  public constructor(
    private readonly store: ITicketCommandStore,
    private readonly access?: ITicketAccessGateway,
    private readonly authorizedQueries?: IAuthorizedTicketQueryGateway,
  ) {}

  public async getDetail(ticketId: number, actor?: ITicketActor): Promise<ITicketReadModel | undefined> {
    if (actor && this.authorizedQueries) return this.authorizedQueries.getReadableById(actor, ticketId);
    if (actor && this.access?.canPerform && !await this.access.canPerform(actor, undefined, TICKET_PERMISSION_ACTION_CODES.read)) return undefined;
    const ticket = await this.store.getById(ticketId);
    if (!ticket || !actor || !this.access?.canRead) return ticket;
    return await this.access.canRead(actor, ticket) ? ticket : undefined;
  }

  public async getMyTickets(actor: ITicketActor, input?: ITicketQueryInput): Promise<ITicketQueryPage> {
    return this.load(actor, { ...input, participantEmail: actor.email }, "my_tickets");
  }

  public async getTeamQueue(actor: ITicketActor, teamId?: number, input?: ITicketQueryInput): Promise<ITicketQueryPage> {
    return this.load(actor, { ...input, assignedTeamId: teamId }, "team_queue");
  }

  public async getQueueCounts(actor: ITicketActor, input?: ITicketQueryInput, forceRefresh?: boolean): Promise<ITicketQueueCountResult> {
    const empty: ITicketQueueCountResult = {
      myTickets: 0, teamQueue: 0, slaRisk: 0, pendingApproval: 0, all: 0,
      total: 0, newItems: 0, inProgress: 0, waiting: 0, resolved: 0, cancelled: 0, closed: 0,
      atRisk: 0, breached: 0,
    };
    if (this.access?.canPerform && !await this.access.canPerform(actor, undefined, TICKET_PERMISSION_ACTION_CODES.read)) return empty;
    if (this.authorizedQueries?.getReadableQueueCounts) {
      return this.authorizedQueries.getReadableQueueCounts(actor, input, forceRefresh);
    }
    const page = await this.load(actor, { ...input, pageSize: 100 }, "team_queue");
    const userEmail = actor.email.trim().toLowerCase();
    const active = page.items.filter((item) => item.status !== "Closed" && item.status !== "Cancelled");
    return {
      myTickets: page.items.filter((item) => item.requesterEmail?.toLowerCase() === userEmail || item.primaryAssigneeId?.toLowerCase() === userEmail).length,
      teamQueue: active.length,
      slaRisk: page.items.filter((item) => item.slaSnapshot?.state === "AtRisk" || item.slaSnapshot?.state === "Breached").length,
      pendingApproval: page.items.filter((item) => item.status === "PendingApproval").length,
      all: page.items.length,
      total: page.items.length,
      newItems: page.items.filter((item) => item.status === "New" || item.status === "Triage").length,
      inProgress: page.items.filter((item) => item.status === "Assigned" || item.status === "InProgress").length,
      waiting: page.items.filter((item) => item.status === "Waiting").length,
      resolved: page.items.filter((item) => item.status === "Resolved").length,
      cancelled: page.items.filter((item) => item.status === "Cancelled").length,
      closed: page.items.filter((item) => item.status === "Closed").length,
      atRisk: page.items.filter((item) => item.slaSnapshot?.state === "AtRisk").length,
      breached: page.items.filter((item) => item.slaSnapshot?.state === "Breached").length,
    };
  }

  private async load(actor: ITicketActor, input: ITicketQueryInput | undefined, queue: "my_tickets" | "team_queue"): Promise<ITicketQueryPage> {
    // Do not query the ticket list when the actor has no read grant at all.
    if (this.access?.canPerform && !await this.access.canPerform(actor, undefined, TICKET_PERMISSION_ACTION_CODES.read)) {
      const page = Math.max(1, input?.page || 1);
      const pageSize = Math.min(100, Math.max(1, input?.pageSize || 10));
      return { items: [], page, pageSize, hasNextPage: false };
    }
    // The SharePoint runtime must query through this boundary: it combines
    // business filters and ticket.read scope before $top/nextLink are applied.
    if (this.authorizedQueries) return this.authorizedQueries.listReadablePage(actor, input);

    // Compatibility for isolated unit-test stores only. Production composition
    // always injects IAuthorizedTicketQueryGateway above.
    if (this.store.listPage) {
      const sourcePage = await this.store.listPage(input);
      const items = await this.readable(actor, sourcePage.items, queue);
      return { ...sourcePage, items };
    }
    const sourceItems = await this.store.list?.(input) || [];
    return createTicketQueryFallbackPage(await this.readable(actor, sourceItems, queue), input);
  }

  private async readable(
    actor: ITicketActor,
    items: readonly ITicketReadModel[],
    queue: "my_tickets" | "team_queue",
  ): Promise<readonly ITicketReadModel[]> {
    if (!this.access?.canRead) return items;
    const decisions = this.access.canReadMany
      ? await this.access.canReadMany(actor, items)
      : await Promise.all(items.map((item) => this.access!.canRead!(actor, item)));
    const readableItems = items.filter((_item, index) => decisions[index]);
    ticketDiagnosticInfo("[TKT_QUERY_TRACE]", JSON.stringify({
      queue,
      actorEmail: actor.email,
      sharePointItemCount: items.length,
      allowedItemCount: readableItems.length,
      deniedTickets: items.filter((_item, index) => !decisions[index]).map((item) => ({ id: item.id, code: item.ticketCode })),
    }));
    return readableItems;
  }

}
