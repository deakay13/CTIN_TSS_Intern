import type { ITicketReadModel } from "../../contracts/ITicketContracts";
import type { ITicketCommandStore } from "../../services/TicketCommandService";

export default class MockTicketStore implements ITicketCommandStore {
  private nextId = 1;
  private readonly tickets = new Map<number, ITicketReadModel>();
  public readonly activities: Array<{ ticketId: number; type: string; actorId: string; occurredAt: Date; content?: string; durationMinutes?: number; previousValueJson?: string; newValueJson?: string }> = [];
  public readonly participants: Array<{ ticketId: number; login: string; role: "Assignee" | "Collaborator" | "Approver"; isActive: boolean }> = [];

  public async getById(id: number): Promise<ITicketReadModel | undefined> {
    return this.tickets.get(id);
  }

  public async create(ticket: ITicketReadModel): Promise<ITicketReadModel> {
    const created = { ...ticket, id: this.nextId++ };
    this.tickets.set(created.id, created);
    return created;
  }

  public async exists(ticketNumber: string): Promise<boolean> {
    return Array.from(this.tickets.values()).some((ticket) => ticket.ticketCode === ticketNumber);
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

  public async appendActivity(activity: { ticketId: number; type: string; actorId: string; occurredAt: Date; content?: string; durationMinutes?: number; previousValueJson?: string; newValueJson?: string }): Promise<void> {
    this.activities.push(activity);
  }

  public async assignPrimaryAssignee(ticketId: number, participantLogin: string): Promise<void> {
    this.participants.filter((item) => item.ticketId === ticketId && item.role === "Assignee").forEach((item) => { item.isActive = false; });
    if (!this.participants.some((item) => item.ticketId === ticketId && item.role === "Assignee" && item.login === participantLogin && item.isActive)) {
      this.participants.push({ ticketId, login: participantLogin, role: "Assignee", isActive: true });
    }
  }
}
