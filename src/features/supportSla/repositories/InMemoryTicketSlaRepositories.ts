import { TICKET_SLA_TARGETS, type ITicketSlaClocks } from "../models/ITicketSla";
import type {
  ITicketSlaEvent,
  ITicketSlaEventRepository,
  ITicketSlaRepository,
  ITicketSlaSnapshot,
} from "../models/ITicketSlaLifecycle";

/** Complete standalone store used until the live SharePoint snapshot schema is approved. */
export class InMemoryTicketSlaRepository implements ITicketSlaRepository {
  private readonly records = new Map<number, ITicketSlaSnapshot>();
  private nextId = 1;

  public async getAll(): Promise<readonly ITicketSlaSnapshot[]> {
    return Array.from(this.records.values()).map((snapshot) => this.clone(snapshot));
  }

  public async getByTicketId(ticketId: number): Promise<ITicketSlaSnapshot | undefined> {
    const snapshot = this.records.get(ticketId);
    return snapshot ? this.clone(snapshot) : undefined;
  }

  public async save(snapshot: ITicketSlaSnapshot): Promise<ITicketSlaSnapshot> {
    const saved = this.clone({ ...snapshot, id: snapshot.id || this.nextId++ });
    this.records.set(snapshot.ticketId, saved);
    return this.clone(saved);
  }

  private clone(snapshot: ITicketSlaSnapshot): ITicketSlaSnapshot {
    const clocks = snapshot.projection && TICKET_SLA_TARGETS.reduce<ITicketSlaClocks>((result, target) => {
      const clock = snapshot.projection?.clocks[target];
      if (clock) {
        result[target] = {
          ...clock,
          dueAt: new Date(clock.dueAt),
          clock: {
            ...clock.clock,
            startedAt: new Date(clock.clock.startedAt),
            pausedAt: clock.clock.pausedAt ? new Date(clock.clock.pausedAt) : undefined,
          },
        };
      }
      return result;
    }, {});
    return {
      ...snapshot,
      createdAt: new Date(snapshot.createdAt),
      updatedAt: new Date(snapshot.updatedAt),
      nextSlaActionAt: snapshot.nextSlaActionAt ? new Date(snapshot.nextSlaActionAt) : undefined,
      actuals: {
        ...snapshot.actuals,
        firstResponseAt: snapshot.actuals.firstResponseAt ? new Date(snapshot.actuals.firstResponseAt) : undefined,
        resolvedAt: snapshot.actuals.resolvedAt ? new Date(snapshot.actuals.resolvedAt) : undefined,
      },
      persistedDueAt: snapshot.persistedDueAt
        ? Object.keys(snapshot.persistedDueAt).reduce<NonNullable<ITicketSlaSnapshot["persistedDueAt"]>>((result, key) => {
          const target = key as keyof NonNullable<ITicketSlaSnapshot["persistedDueAt"]>;
          const dueAt = snapshot.persistedDueAt?.[target];
          if (dueAt) result[target] = new Date(dueAt);
          return result;
        }, {})
        : undefined,
      activePause: snapshot.activePause ? this.clonePause(snapshot.activePause) : undefined,
      pauseHistory: snapshot.pauseHistory.map((pause) => this.clonePause(pause)),
      lastRecalculation: snapshot.lastRecalculation ? {
        ...snapshot.lastRecalculation,
        actor: { ...snapshot.lastRecalculation.actor },
        occurredAt: new Date(snapshot.lastRecalculation.occurredAt),
      } : undefined,
      projection: snapshot.projection ? {
        ...snapshot.projection,
        policy: { ...snapshot.projection.policy },
        startedAt: new Date(snapshot.projection.startedAt),
        clocks,
      } : undefined,
      calendarSnapshot: snapshot.calendarSnapshot ? {
        ...snapshot.calendarSnapshot,
        workingPeriods: snapshot.calendarSnapshot.workingPeriods.map((period) => ({ ...period })),
        holidays: snapshot.calendarSnapshot.holidays.map((holiday) => ({ ...holiday })),
        specialWorkdays: (snapshot.calendarSnapshot.specialWorkdays || []).map((holiday) => ({ ...holiday })),
      } : undefined,
    };
  }

  private clonePause(pause: NonNullable<ITicketSlaSnapshot["activePause"]>): NonNullable<ITicketSlaSnapshot["activePause"]> {
    return {
      ...pause,
      requestedBy: { ...pause.requestedBy },
      requestedAt: new Date(pause.requestedAt),
      decidedBy: pause.decidedBy ? { ...pause.decidedBy } : undefined,
      decidedAt: pause.decidedAt ? new Date(pause.decidedAt) : undefined,
      pausedAt: pause.pausedAt ? new Date(pause.pausedAt) : undefined,
      resumedBy: pause.resumedBy ? { ...pause.resumedBy } : undefined,
      resumedAt: pause.resumedAt ? new Date(pause.resumedAt) : undefined,
    };
  }
}

export class InMemoryTicketSlaEventRepository implements ITicketSlaEventRepository {
  private readonly records: ITicketSlaEvent[] = [];
  private nextId = 1;

  public async getByTicketSlaId(ticketSlaId: number, ticketId: number): Promise<readonly ITicketSlaEvent[]> {
    return this.records
      .filter((event) => event.ticketSlaId === ticketSlaId && event.ticketId === ticketId)
      .map((event) => this.clone(event))
      .sort((left, right) => right.occurredAt.getTime() - left.occurredAt.getTime());
  }

  public async append(event: ITicketSlaEvent): Promise<ITicketSlaEvent> {
    const existing = this.records.find((item) => item.eventKey === event.eventKey);
    if (existing) return this.clone(existing);
    const saved = this.clone({ ...event, id: event.id || this.nextId++ });
    this.records.push(saved);
    return this.clone(saved);
  }

  private clone(event: ITicketSlaEvent): ITicketSlaEvent {
    return { ...event, occurredAt: new Date(event.occurredAt) };
  }
}
