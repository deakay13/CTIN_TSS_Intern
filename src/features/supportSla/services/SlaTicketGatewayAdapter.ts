import type { ITicketSlaAggregate, ITicketSlaSnapshot } from "../models/ITicketSlaLifecycle";
import type { ISlaCommandActor } from "../models/ISlaControlWorkflow";
import SlaControlWorkflowService from "./SlaControlWorkflowService";
import SlaTicketIntegrationService from "./SlaTicketIntegrationService";
import SlaTicketResolutionFacade, { type IResolveAndStartTicketSlaInput } from "./SlaTicketResolutionFacade";
import TicketSlaLifecycleService from "./TicketSlaLifecycleService";

/** Structural contract consumed by TKT without importing SLA internals. */
export interface ISlaGatewayTicket {
  readonly id: number;
  readonly ticketCode: string;
  readonly projectId: number;
  readonly severityId?: number;
  readonly priority?: string | number;
  readonly ticketType?: string;
  readonly createdAt: Date;
  readonly actorEmail?: string;
}

export interface ISlaGatewaySnapshot {
  readonly policyCode?: string;
  readonly policyRevisionLabel?: string;
  /** @deprecated Legacy composite key retained for old persisted tickets. */
  readonly slaCodeVersion?: string;
  readonly policyVersion?: number;
  readonly state: string;
  readonly responseDueAt?: Date;
  readonly onsiteDueAt?: Date;
  readonly workaroundDueAt?: Date;
  readonly resolutionDueAt?: Date;
}

export interface ISlaTicketAggregateLoader {
  loadByTicketId(ticketId: number): Promise<ITicketSlaAggregate | undefined>;
}

/** Adapter for the TKT gateway contract; policy/mapping loading remains inside SLA. */
export default class SlaTicketGatewayAdapter {
  private readonly control = new SlaControlWorkflowService();

  public constructor(
    private readonly facade: SlaTicketResolutionFacade,
    private readonly integration: SlaTicketIntegrationService,
    private readonly aggregates: ISlaTicketAggregateLoader,
  ) {}

  public async validateConfiguration(ticket: ISlaGatewayTicket): Promise<ISlaGatewaySnapshot> {
    if (!ticket.severityId) throw new Error("SLA validation requires ticket severityId.");
    const input = this.input(ticket);
    const prepared = await this.facade.validateConfiguration(input);
    const snapshot = new TicketSlaLifecycleService().start(prepared).snapshot;
    if (snapshot.state === "NotConfigured" || !snapshot.policyCode) {
      throw new Error(
        `No Published SLA Definition maps Project #${ticket.projectId} and Severity #${ticket.severityId}, including the Project default SLA.`,
      );
    }
    return this.toGatewaySnapshot(snapshot);
  }

  public async start(ticket: ISlaGatewayTicket): Promise<ISlaGatewaySnapshot> {
    if (!ticket.severityId) throw new Error("SLA start requires ticket severityId.");
    const aggregate = await this.facade.resolveAndStart(this.input(ticket));
    return this.toGatewaySnapshot(aggregate.snapshot);
  }

  public async get(ticketId: number): Promise<ISlaGatewaySnapshot | undefined> {
    const aggregate = await this.aggregates.loadByTicketId(ticketId);
    return aggregate ? this.toGatewaySnapshot(aggregate.snapshot) : undefined;
  }

  public async signalMilestone(ticketId: number, milestone: string, occurredAt: Date): Promise<void> {
    const aggregate = await this.load(ticketId);
    const actor = "TKT";
    let updated: ITicketSlaAggregate;
    switch (milestone) {
      case "FirstResponse":
        updated = await this.integration.recordFirstResponse(aggregate, occurredAt, actor);
        break;
      case "Resolved":
        updated = await this.integration.recordResolved(aggregate, occurredAt, actor);
        break;
      case "Onsite":
      case "Workaround":
      case "Closed":
      case "Reopen":
      case "Cancel":
        updated = await this.integration.recordMilestone(aggregate, milestone, occurredAt, actor);
        break;
      default:
        throw new Error(`Unsupported SLA milestone '${milestone}'.`);
    }
    void updated;
  }

  public async pause(ticketId: number, reason: string, occurredAt: Date): Promise<void> {
    const aggregate = await this.load(ticketId);
    const actor = this.gatewayActor("TKT");
    const requested = this.control.requestPause(aggregate, {
      ticketStatus: "WaitingCustomer",
      reason,
      actor,
      occurredAt,
    });
    await this.integration.persistAggregate(requested);
  }

  public async resume(ticketId: number, occurredAt: Date): Promise<void> {
    const aggregate = await this.load(ticketId);
    const resumed = this.control.resume(aggregate, {
      ticketStatus: "InProgress",
      actor: this.gatewayActor("SLA"),
      occurredAt,
    });
    await this.integration.persistAggregate(resumed);
  }

  private async load(ticketId: number): Promise<ITicketSlaAggregate> {
    const aggregate = await this.aggregates.loadByTicketId(ticketId);
    if (!aggregate) throw new Error(`Ticket #${ticketId} has no persisted SLA.`);
    return aggregate;
  }

  private input(ticket: ISlaGatewayTicket): IResolveAndStartTicketSlaInput {
    return {
      ticketId: ticket.id,
      ticketCode: ticket.ticketCode,
      projectId: ticket.projectId,
      severityId: ticket.severityId as number,
      priority: this.priority(ticket.priority),
      ticketType: ticket.ticketType,
      openedAt: ticket.createdAt,
      actor: ticket.actorEmail || "TKT",
    };
  }

  private priority(value: ISlaGatewayTicket["priority"]): number | undefined {
    if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
    if (typeof value !== "string") return undefined;
    const normalized = value.trim();
    const parsed = /^P(\d+)$/i.exec(normalized)?.[1] || normalized;
    const priority = Number(parsed);
    return Number.isFinite(priority) ? priority : undefined;
  }

  private toGatewaySnapshot(snapshot: ITicketSlaSnapshot): ISlaGatewaySnapshot {
    const due = snapshot.projection?.clocks;
    return {
      policyCode: snapshot.policyCode || snapshot.projection?.policy.code,
      policyRevisionLabel: snapshot.policyRevisionLabel ||
        snapshot.projection?.policy.revisionLabel,
      slaCodeVersion: snapshot.slaCodeVersion,
      policyVersion: snapshot.policyVersion || snapshot.projection?.policy.version,
      state: snapshot.state,
      responseDueAt: due?.response?.dueAt || snapshot.persistedDueAt?.response,
      onsiteDueAt: due?.onsite?.dueAt || snapshot.persistedDueAt?.onsite,
      workaroundDueAt: due?.workaround?.dueAt || snapshot.persistedDueAt?.workaround,
      resolutionDueAt: due?.resolution?.dueAt || snapshot.persistedDueAt?.resolution,
    };
  }

  private gatewayActor(displayName: string): ISlaCommandActor {
    return { id: `tkt-gateway-${displayName.toLowerCase()}`, displayName, role: "SlaAdmin" };
  }
}
