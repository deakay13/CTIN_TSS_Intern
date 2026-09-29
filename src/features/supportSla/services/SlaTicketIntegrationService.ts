import type {
  IStartTicketSlaInput,
  ITicketSlaAggregate,
  ITicketSlaEvent,
  ITicketSlaEventRepository,
  ITicketSlaRepository,
} from "../models/ITicketSlaLifecycle";
import type { ISlaProjectionCalendar } from "../models/ITicketSla";
import TicketSlaLifecycleService from "./TicketSlaLifecycleService";

/**
 * Public command boundary for TKT/INT/FRM integration. The caller owns the
 * Ticket transition; SLA owns calculation, immutable snapshot and SLA events.
 */
export default class SlaTicketIntegrationService {
  public constructor(
    private readonly snapshots: ITicketSlaRepository,
    private readonly events: ITicketSlaEventRepository,
    private readonly lifecycle = new TicketSlaLifecycleService(),
  ) {}

  public async start(input: IStartTicketSlaInput): Promise<ITicketSlaAggregate> {
    const aggregate = this.lifecycle.start(input);
    if (aggregate.snapshot.state === "NotConfigured" || !aggregate.snapshot.policyCode) {
      throw new Error(
        `No Published SLA Definition maps Project #${input.projectId} and Severity ${input.severity}.`,
      );
    }
    return this.persist(aggregate);
  }

  public async recordFirstResponse(
    aggregate: ITicketSlaAggregate,
    occurredAt: Date,
    actor: string,
    calendar?: ISlaProjectionCalendar,
  ): Promise<ITicketSlaAggregate> {
    return this.persist(
      this.lifecycle.recordFirstResponse(aggregate, occurredAt, actor, calendar),
    );
  }

  public async recordResolved(
    aggregate: ITicketSlaAggregate,
    occurredAt: Date,
    actor: string,
    calendar?: ISlaProjectionCalendar,
  ): Promise<ITicketSlaAggregate> {
    return this.persist(
      this.lifecycle.recordResolved(aggregate, occurredAt, actor, calendar),
    );
  }

  public async recordMilestone(
    aggregate: ITicketSlaAggregate,
    milestone: Parameters<TicketSlaLifecycleService["recordMilestone"]>[1],
    occurredAt: Date,
    actor: string,
    calendar?: Parameters<TicketSlaLifecycleService["recordMilestone"]>[4],
  ): Promise<ITicketSlaAggregate> {
    return this.persist(this.lifecycle.recordMilestone(aggregate, milestone, occurredAt, actor, calendar));
  }

  public async restartTerminal(
    aggregate: ITicketSlaAggregate,
    occurredAt: Date,
    actor: string,
    calendar?: ISlaProjectionCalendar,
  ): Promise<ITicketSlaAggregate> {
    return this.persist(this.lifecycle.restartTerminal(aggregate, occurredAt, actor, calendar));
  }

  public async evaluate(
    aggregate: ITicketSlaAggregate,
    asOf: Date,
    actor: string,
    calendar?: Parameters<TicketSlaLifecycleService["evaluate"]>[3],
  ): Promise<ITicketSlaAggregate> {
    return this.persist(this.lifecycle.evaluate(aggregate, asOf, actor, calendar));
  }

  public async persistAggregate(
    aggregate: ITicketSlaAggregate,
  ): Promise<ITicketSlaAggregate> {
    return this.persist(aggregate);
  }

  private async persist(
    aggregate: ITicketSlaAggregate,
  ): Promise<ITicketSlaAggregate> {
    const snapshot = await this.snapshots.save(aggregate.snapshot);
    const persistedEvents: ITicketSlaEvent[] = [];
    for (const event of aggregate.events) {
      persistedEvents.push(await this.events.append({
        ...event,
        ticketSlaId: snapshot.id,
      }));
    }
    return { snapshot, events: persistedEvents };
  }
}
