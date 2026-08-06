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
  readonly slaCodeVersion?: string;
  readonly policyVersion?: number;
  readonly state: string;
  readonly responseDueAt?: Date;
  readonly onsiteDueAt?: Date;
  readonly workaroundDueAt?: Date;
  readonly resolutionDueAt?: Date;
}

/** Adapter for the TKT gateway contract; policy/mapping loading remains inside SLA. */
export default class SlaTicketGatewayAdapter {
  private readonly control = new SlaControlWorkflowService();

  public constructor(
    private readonly facade: SlaTicketResolutionFacade,
    private readonly integration: SlaTicketIntegrationService,
    private readonly snapshots: { getByTicketId(ticketId: number): Promise<ITicketSlaSnapshot | undefined> },
    private readonly events: { getByTicketSlaId(ticketSlaId: number, ticketId: number): Promise<readonly import("../models/ITicketSlaLifecycle").ITicketSlaEvent[]> },
  ) {}

  public async validateConfiguration(ticket: ISlaGatewayTicket): Promise<ISlaGatewaySnapshot> {
    if (!ticket.severityId) throw new Error("SLA validation requires ticket severityId.");
    const input = this.input(ticket);
    const prepared = await this.facade.validateConfiguration(input);
    return this.toGatewaySnapshot(new TicketSlaLifecycleService().start(prepared).snapshot);
  }

  public async start(ticket: ISlaGatewayTicket): Promise<ISlaGatewaySnapshot> {
    if (!ticket.severityId) throw new Error("SLA start requires ticket severityId.");
    const aggregate = await this.facade.resolveAndStart(this.input(ticket));
    return this.toGatewaySnapshot(aggregate.snapshot);
  }

  public async signalMilestone(ticketId: number, milestone: string, occurredAt: Date): Promise<void> {
    const aggregate = await this.load(ticketId);
    const normalized = milestone === "FirstResponse" ? "FirstResponse" : milestone as "Onsite" | "Workaround" | "Closed" | "Reopen" | "Cancel";
    const actor = "TKT";
    const updated = normalized === "FirstResponse"
      ? await this.integration.recordFirstResponse(aggregate, occurredAt, actor)
      : await this.integration.recordMilestone(aggregate, normalized, occurredAt, actor);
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
    const approved = this.control.approvePause(requested, {
      actor: this.gatewayActor("SLA"),
      occurredAt,
    });
    await this.integration.persistAggregate(approved);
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
    const snapshot = await this.snapshots.getByTicketId(ticketId);
    if (!snapshot) throw new Error(`Ticket #${ticketId} has no persisted SLA.`);
    const events = snapshot.id ? await this.events.getByTicketSlaId(snapshot.id, ticketId) : [];
    return { snapshot, events };
  }

  private input(ticket: ISlaGatewayTicket): IResolveAndStartTicketSlaInput {
    const priority = typeof ticket.priority === "number" ? ticket.priority : Number(ticket.priority);
    return {
      ticketId: ticket.id,
      ticketCode: ticket.ticketCode,
      projectId: ticket.projectId,
      severityId: ticket.severityId as number,
      priority: Number.isFinite(priority) ? priority : undefined,
      ticketType: ticket.ticketType,
      openedAt: ticket.createdAt,
      actor: ticket.actorEmail || "TKT",
    };
  }

  private toGatewaySnapshot(snapshot: ITicketSlaSnapshot): ISlaGatewaySnapshot {
    const due = snapshot.projection?.clocks;
    return {
      policyCode: snapshot.policyCode || snapshot.projection?.policy.code,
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
