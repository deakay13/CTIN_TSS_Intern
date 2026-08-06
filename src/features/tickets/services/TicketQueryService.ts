import type { ITicketQueryInput, ITicketQueryPage, ITicketQueryService, ITicketActor, ITicketReadModel } from "../contracts/ITicketContracts";
import type { ITicketCommandStore } from "./TicketCommandService";
import type { ITicketAccessGateway } from "../contracts/ITicketDependencyGateways";

export class TicketQueryService implements ITicketQueryService {
  public constructor(
    private readonly store: ITicketCommandStore,
    private readonly access?: ITicketAccessGateway,
  ) {}

  public async getDetail(ticketId: number, actor?: ITicketActor): Promise<ITicketReadModel | undefined> {
    const ticket = await this.store.getById(ticketId);
    if (!ticket || !actor || !this.access?.canRead) return ticket;
    return await this.access.canRead(actor, ticket) ? ticket : undefined;
  }

  public async getMyTickets(actor: ITicketActor, input?: ITicketQueryInput): Promise<ITicketQueryPage> {
    const items = await this.readable(actor, await this.store.list?.({ ...input, requesterEmail: actor.email }) || []);
    return this.page(items, input);
  }

  public async getTeamQueue(actor: ITicketActor, teamId?: number, input?: ITicketQueryInput): Promise<ITicketQueryPage> {
    const items = await this.readable(actor, await this.store.list?.({ ...input, assignedTeamId: teamId }) || []);
    return this.page(items, input);
  }

  private async readable(actor: ITicketActor, items: readonly ITicketReadModel[]): Promise<readonly ITicketReadModel[]> {
    if (!this.access?.canRead) return items;
    const decisions = await Promise.all(items.map((item) => this.access!.canRead!(actor, item)));
    return items.filter((_item, index) => decisions[index]);
  }

  private page(items: readonly ITicketReadModel[], input?: ITicketQueryInput): ITicketQueryPage {
    const page = Math.max(1, input?.page || 1);
    const pageSize = Math.min(100, Math.max(1, input?.pageSize || 20));
    const filtered = items.filter((item) =>
      (!input?.status || (Array.isArray(input.status) ? input.status.includes(item.status) : item.status === input.status)) &&
      (input?.customerId === undefined || item.customerId === input.customerId) &&
      (input?.projectId === undefined || item.projectId === input.projectId) &&
      (input?.assignedTeamId === undefined || item.assignedTeamId === input.assignedTeamId) &&
      (input?.assigneeId === undefined || item.primaryAssigneeId === input.assigneeId) &&
      (input?.priority === undefined || item.priority === input.priority) &&
      (input?.ticketType === undefined || item.ticketType === input.ticketType) &&
      (input?.search === undefined || `${item.ticketCode} ${item.subject} ${item.description || ""}`.toLowerCase().includes(input.search.toLowerCase())) &&
      (input?.createdFrom === undefined || item.createdAt >= input.createdFrom) &&
      (input?.createdTo === undefined || item.createdAt <= input.createdTo),
    );
    const start = (page - 1) * pageSize;
    return { items: filtered.slice(start, start + pageSize), page, pageSize, hasNextPage: start + pageSize < filtered.length };
  }
}
