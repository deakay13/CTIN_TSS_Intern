import type { ITicketQueryInput, ITicketQueryPage, ITicketQueryService, ITicketActor, ITicketReadModel } from "../contracts/ITicketContracts";
import type { ITicketCommandStore } from "./TicketCommandService";

export class TicketQueryService implements ITicketQueryService {
  public constructor(private readonly store: ITicketCommandStore) {}

  public getDetail(ticketId: number): Promise<ITicketReadModel | undefined> {
    return this.store.getById(ticketId);
  }

  public async getMyTickets(_actor: ITicketActor, input?: ITicketQueryInput): Promise<ITicketQueryPage> {
    return this.page(await this.store.list?.() || [], input);
  }

  public async getTeamQueue(_actor: ITicketActor, _teamId?: number, input?: ITicketQueryInput): Promise<ITicketQueryPage> {
    return this.page(await this.store.list?.() || [], input);
  }

  private page(items: readonly ITicketReadModel[], input?: ITicketQueryInput): ITicketQueryPage {
    const page = Math.max(1, input?.page || 1);
    const pageSize = Math.min(100, Math.max(1, input?.pageSize || 20));
    const filtered = input?.status ? items.filter((item) => item.status === input.status) : items;
    const start = (page - 1) * pageSize;
    return { items: filtered.slice(start, start + pageSize), page, pageSize, hasNextPage: start + pageSize < filtered.length };
  }
}
