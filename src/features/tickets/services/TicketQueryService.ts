import type { ITicketQueryInput, ITicketQueryPage, ITicketQueryService, ITicketActor, ITicketReadModel } from "../contracts/ITicketContracts";
import type { ITicketCommandStore } from "./TicketCommandService";

export class TicketQueryService implements ITicketQueryService {
  public constructor(private readonly store: ITicketCommandStore) {}

  public getDetail(ticketId: number): Promise<ITicketReadModel | undefined> {
    return this.store.getById(ticketId);
  }

  public async getMyTickets(actor: ITicketActor, input?: ITicketQueryInput): Promise<ITicketQueryPage> {
    return this.page((await this.store.list?.() || []).filter((item) => item.requesterEmail?.toLowerCase() === actor.email.toLowerCase()), input);
  }

  public async getTeamQueue(_actor: ITicketActor, teamId?: number, input?: ITicketQueryInput): Promise<ITicketQueryPage> {
    const items = await this.store.list?.() || [];
    return this.page(teamId ? items.filter((item) => item.assignedTeamId === teamId) : items, input);
  }

  private page(items: readonly ITicketReadModel[], input?: ITicketQueryInput): ITicketQueryPage {
    const page = Math.max(1, input?.page || 1);
    const pageSize = Math.min(100, Math.max(1, input?.pageSize || 20));
    const filtered = items.filter((item) =>
      (!input?.status || item.status === input.status) &&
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
