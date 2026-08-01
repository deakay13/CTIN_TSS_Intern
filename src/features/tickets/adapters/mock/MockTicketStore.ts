import type { ITicketReadModel } from "../../contracts/ITicketContracts";
import type { ITicketCommandStore } from "../../services/TicketCommandService";

export default class MockTicketStore implements ITicketCommandStore {
  private nextId = 1;
  private readonly tickets = new Map<number, ITicketReadModel>();
  public readonly activities: Array<{ ticketId: number; type: string; actorId: string; occurredAt: Date; content?: string; durationMinutes?: number }> = [];

  public async getById(id: number): Promise<ITicketReadModel | undefined> {
    return this.tickets.get(id);
  }

  public async create(ticket: ITicketReadModel): Promise<ITicketReadModel> {
    const created = { ...ticket, id: this.nextId++ };
    this.tickets.set(created.id, created);
    return created;
  }

  public async update(id: number, changes: Partial<ITicketReadModel>): Promise<ITicketReadModel> {
    const current = this.tickets.get(id);
    if (!current) throw new Error(`Ticket #${id} was not found.`);
    const updated = { ...current, ...changes, id };
    this.tickets.set(id, updated);
    return updated;
  }

  public async list(): Promise<readonly ITicketReadModel[]> {
    return Array.from(this.tickets.values());
  }

  public async appendActivity(activity: { ticketId: number; type: string; actorId: string; occurredAt: Date; content?: string; durationMinutes?: number }): Promise<void> {
    this.activities.push(activity);
  }
}
