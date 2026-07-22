import type { ITicketEvent } from "@features/tickets";
import type { ITicketQueueItem } from "@features/tickets/viewmodels/useTicketListVM";
import {
  TICKET_SLA_TARGETS,
  type ISlaClockSnapshot,
  type ITicketSla,
  type ITicketSlaClocks,
  type ITicketSlaTargetClock,
  type TicketSlaTarget,
} from "@features/supportSla/models/ITicketSla";

interface IStoredSlaClockSnapshot extends Omit<ISlaClockSnapshot, "startedAt" | "pausedAt"> {
  startedAt: string;
  pausedAt?: string;
}

interface IStoredTicketSlaTargetClock extends Omit<ITicketSlaTargetClock, "dueAt" | "clock"> {
  dueAt: string;
  clock: IStoredSlaClockSnapshot;
}

type IStoredTicketSlaClocks = Partial<Record<TicketSlaTarget, IStoredTicketSlaTargetClock>>;

interface IStoredTicketSla extends Omit<ITicketSla, "startedAt" | "clocks"> {
  startedAt: string;
  clocks: IStoredTicketSlaClocks;
}

export interface IStoredMockTicket extends Omit<ITicketQueueItem, "sla"> {
  sla?: IStoredTicketSla;
}

export interface IStoredMockTicketEvent extends Omit<ITicketEvent, "occurredAt"> {
  occurredAt: string;
}

export interface IMockTicketState {
  schemaVersion: 1;
  nextTicketId: number;
  tickets: IStoredMockTicket[];
  events: IStoredMockTicketEvent[];
}

const toStoredClock = (clock: ISlaClockSnapshot): IStoredSlaClockSnapshot => ({
  ...clock,
  startedAt: clock.startedAt.toISOString(),
  pausedAt: clock.pausedAt?.toISOString(),
});

const fromStoredClock = (clock: IStoredSlaClockSnapshot): ISlaClockSnapshot => ({
  ...clock,
  startedAt: new Date(clock.startedAt),
  pausedAt: clock.pausedAt ? new Date(clock.pausedAt) : undefined,
});

const mapClocks = <TSource, TResult>(
  clocks: Partial<Record<TicketSlaTarget, TSource>>,
  map: (clock: TSource) => TResult,
): Partial<Record<TicketSlaTarget, TResult>> =>
  TICKET_SLA_TARGETS.reduce<Partial<Record<TicketSlaTarget, TResult>>>((result, target) => {
    const clock = clocks[target];
    if (clock) result[target] = map(clock);
    return result;
  }, {});

const toStoredTarget = (target: ITicketSlaTargetClock): IStoredTicketSlaTargetClock => ({
  ...target,
  dueAt: target.dueAt.toISOString(),
  clock: toStoredClock(target.clock),
});

const fromStoredTarget = (target: IStoredTicketSlaTargetClock): ITicketSlaTargetClock => ({
  ...target,
  dueAt: new Date(target.dueAt),
  clock: fromStoredClock(target.clock),
});

const toStoredSla = (sla: ITicketSla): IStoredTicketSla => ({
  ...sla,
  policy: { ...sla.policy },
  startedAt: sla.startedAt.toISOString(),
  clocks: mapClocks(sla.clocks, toStoredTarget),
});

const fromStoredSla = (sla: IStoredTicketSla): ITicketSla => ({
  ...sla,
  policy: { ...sla.policy },
  startedAt: new Date(sla.startedAt),
  clocks: mapClocks(sla.clocks, fromStoredTarget) as ITicketSlaClocks,
});

export const toStoredTicket = (ticket: ITicketQueueItem): IStoredMockTicket => ({
  ...ticket,
  sla: ticket.sla ? toStoredSla(ticket.sla) : undefined,
});

export const fromStoredTicket = (ticket: IStoredMockTicket): ITicketQueueItem => ({
  ...ticket,
  sla: ticket.sla ? fromStoredSla(ticket.sla) : undefined,
});

export const toStoredEvent = (event: ITicketEvent): IStoredMockTicketEvent => ({
  ...event,
  actor: { ...event.actor },
  changes: { ...event.changes },
  occurredAt: event.occurredAt.toISOString(),
});

export const fromStoredEvent = (event: IStoredMockTicketEvent): ITicketEvent => ({
  ...event,
  actor: { ...event.actor },
  changes: { ...event.changes },
  occurredAt: new Date(event.occurredAt),
});
