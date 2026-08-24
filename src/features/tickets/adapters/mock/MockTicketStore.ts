import type {
  ITicketActivityWriteResult,
  ITicketReadModel,
  TicketActivityPersistenceState,
} from "../../contracts/ITicketContracts";
import type { ITicketActivityRecord } from "../../contracts/ITicketDependencyGateways";
import type { ITicketCommandStore } from "../../contracts/ITicketCommandStore";

export default class MockTicketStore implements ITicketCommandStore {
  private nextId = 1;
  private nextActivityId = 1;
  private readonly tickets = new Map<number, ITicketReadModel>();
  public readonly activities: Array<ITicketActivityRecord & { ticketId: number; id: number; idempotencyKey: string; persistenceState: TicketActivityPersistenceState; linksJson?: string }> = [];
  public readonly participants: Array<{ ticketId: number; login: string; role: "Assignee" | "Collaborator" | "Approver"; isActive: boolean }> = [];

  public async getById(id: number): Promise<ITicketReadModel | undefined> {
    const ticket = this.tickets.get(id);
    if (!ticket) return undefined;
    return {
      ...ticket,
      participants: this.participants
        .filter((participant) => participant.ticketId === id)
        .map((participant) => ({
          email: participant.login,
          role: participant.role,
          isActive: participant.isActive,
        })),
    };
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

  public async appendActivity(activity: { ticketId: number; type: string; actorId: string; occurredAt: Date; content?: string; durationMinutes?: number; previousValueJson?: string; newValueJson?: string; linksJson?: string; idempotencyKey?: string; persistenceState?: TicketActivityPersistenceState }): Promise<ITicketActivityWriteResult> {
    const idempotencyKey = activity.idempotencyKey || `legacy:${this.nextActivityId}`;
    const existing = this.activities.find((item) => item.idempotencyKey === idempotencyKey);
    if (existing) return { id: existing.id, idempotencyKey, persistenceState: existing.persistenceState };
    const record = {
      ...activity,
      id: this.nextActivityId++,
      idempotencyKey,
      persistenceState: activity.persistenceState || "Completed" as TicketActivityPersistenceState,
    };
    this.activities.push(record);
    return { id: record.id, idempotencyKey, persistenceState: record.persistenceState };
  }

  public async updateActivityPersistenceState(activityId: number, state: TicketActivityPersistenceState, _expectedVersion?: string): Promise<void> {
    const activity = this.activities.find((item) => item.id === activityId);
    if (!activity) throw new Error(`Activity #${activityId} was not found.`);
    activity.persistenceState = state;
  }

  public async getActivity(ticketId: number, activityId: number): Promise<ITicketActivityRecord | undefined> {
    return this.activities.find((item) => item.ticketId === ticketId && item.id === activityId);
  }

  public async listActivities(ticketId: number): Promise<readonly ITicketActivityRecord[]> {
    return this.activities.filter((item) => item.ticketId === ticketId);
  }

  public async listPendingActivities(ticketId: number): Promise<readonly ITicketActivityRecord[]> {
    return (await this.listActivities(ticketId)).filter((item) => item.persistenceState === "Pending");
  }

  public async assignPrimaryAssignee(ticketId: number, participantLogin: string): Promise<void> {
    this.participants.filter((item) => item.ticketId === ticketId && item.role === "Assignee").forEach((item) => { item.isActive = false; });
    if (!this.participants.some((item) => item.ticketId === ticketId && item.role === "Assignee" && item.login === participantLogin && item.isActive)) {
      this.participants.push({ ticketId, login: participantLogin, role: "Assignee", isActive: true });
    }
  }

  public async synchronizeAssignmentParticipants(ticketId: number, primaryAssigneeLogin: string, collaboratorLogins: readonly string[]): Promise<void> {
    const primary = primaryAssigneeLogin.trim().toLowerCase();
    const collaborators = new Set(collaboratorLogins.map((login) => login.trim().toLowerCase()).filter((login) => login && login !== primary));
    this.participants
      .filter((item) => item.ticketId === ticketId && (item.role === "Assignee" || item.role === "Collaborator"))
      .forEach((item) => { item.isActive = item.role === "Assignee" ? item.login.toLowerCase() === primary : collaborators.has(item.login.toLowerCase()); });
    await this.assignPrimaryAssignee(ticketId, primaryAssigneeLogin);
    collaborators.forEach((login) => {
      if (!this.participants.some((item) => item.ticketId === ticketId && item.role === "Collaborator" && item.login.toLowerCase() === login && item.isActive)) {
        this.participants.push({ ticketId, login, role: "Collaborator", isActive: true });
      }
    });
  }
}
