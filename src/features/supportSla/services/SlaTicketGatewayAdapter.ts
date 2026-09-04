import type {
  IStartTicketSlaInput,
  ITicketSlaAggregate,
  ITicketSlaSnapshot,
} from "../models/ITicketSlaLifecycle";
import type { ISlaCommandActor } from "../models/ISlaControlWorkflow";
import type { IDataScopeResourceSnapshot } from "@features/supportAccess/domain/models";
import { SLA_PERMISSION_ACTION_CODES } from "../constants";
import SlaControlWorkflowService from "./SlaControlWorkflowService";
import SlaTicketIntegrationService from "./SlaTicketIntegrationService";
import SlaTicketResolutionFacade, {
  type IResolveAndStartTicketSlaInput,
  type ISlaProjectServiceResolution,
} from "./SlaTicketResolutionFacade";
import TicketSlaLifecycleService from "./TicketSlaLifecycleService";
import createSlaProjectionCalendar from "./SlaProjectionCalendarFactory";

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
  /** Numeric TSS_ProjectSLAMappings.Priority; lower values win across severities. */
  readonly projectSlaMappingPriority?: number;
  readonly responseDueAt?: Date;
  readonly onsiteDueAt?: Date;
  readonly workaroundDueAt?: Date;
  readonly resolutionDueAt?: Date;
}

export interface ISlaTicketAggregateLoader {
  loadByTicketId(ticketId: number): Promise<ITicketSlaAggregate | undefined>;
}

export interface ISlaCommandAuthorizationContext {
  readonly actor: ISlaCommandActor;
  readonly isResourceAllowed: (
    actionCode: string,
    resource: IDataScopeResourceSnapshot,
  ) => boolean;
}

export type ISlaCommandActorResolver = (
  displayName: string,
) => Promise<ISlaCommandAuthorizationContext>;

/** Adapter for the TKT gateway contract; policy/mapping loading remains inside SLA. */
export default class SlaTicketGatewayAdapter {
  private readonly control = new SlaControlWorkflowService();

  public constructor(
    private readonly facade: SlaTicketResolutionFacade,
    private readonly integration: SlaTicketIntegrationService,
    private readonly aggregates: ISlaTicketAggregateLoader,
    private readonly actorResolver?: ISlaCommandActorResolver,
  ) {}

  public async validateConfiguration(ticket: ISlaGatewayTicket): Promise<ISlaGatewaySnapshot> {
    if (!ticket.severityId) throw new Error("SLA validation requires ticket severityId.");
    const input = this.input(ticket);
    let prepared;
    try {
      prepared = await this.facade.validateConfiguration(input);
    } catch (error) {
      if (this.isMissingConfiguration(error)) return { state: "NotConfigured" };
      throw error;
    }
    const snapshot = new TicketSlaLifecycleService().start(prepared).snapshot;
    if (snapshot.state !== "NotConfigured" && !snapshot.policyCode) {
      throw new Error("SLA validation did not resolve a Published SLA Definition.");
    }
    const projectSlaMappingPriority = this.projectSlaMappingPriority(
      prepared,
      ticket.severityId,
      snapshot,
    );
    return {
      ...this.toGatewaySnapshot(snapshot),
      ...(projectSlaMappingPriority !== undefined ? { projectSlaMappingPriority } : {}),
    };
  }

  public async start(ticket: ISlaGatewayTicket): Promise<ISlaGatewaySnapshot> {
    if (!ticket.severityId) throw new Error("SLA start requires ticket severityId.");
    const aggregate = await this.facade.resolveAndStart(this.input(ticket));
    return this.toGatewaySnapshot(aggregate.snapshot);
  }

  /** Contract status used by the Ticket form before it lists severities. */
  public async getProjectServiceResolution(input: {
    projectId: number;
    occurredAt?: Date;
  }): Promise<ISlaProjectServiceResolution> {
    return this.facade.resolveProjectServiceResolution(
      input.projectId,
      input.occurredAt || new Date(),
    );
  }

  public async get(ticketId: number): Promise<ISlaGatewaySnapshot | undefined> {
    const aggregate = await this.aggregates.loadByTicketId(ticketId);
    return aggregate ? this.toGatewaySnapshot(aggregate.snapshot) : undefined;
  }

  public async signalMilestone(ticketId: number, milestone: string, occurredAt: Date): Promise<void> {
    const aggregate = await this.load(ticketId);
    const actor = "TKT";
    const calendar = this.calendar(aggregate);
    let updated: ITicketSlaAggregate;
    switch (milestone) {
      case "FirstResponse":
        updated = await this.integration.recordFirstResponse(aggregate, occurredAt, actor, calendar);
        break;
      case "Resolved":
        updated = await this.integration.recordResolved(aggregate, occurredAt, actor, calendar);
        break;
      case "Onsite":
      case "Workaround":
      case "Closed":
      case "Reopen":
      case "Cancel":
        updated = await this.integration.recordMilestone(aggregate, milestone, occurredAt, actor, calendar);
        break;
      default:
        throw new Error(`Unsupported SLA milestone '${milestone}'.`);
    }
    void updated;
  }

  public async pause(ticketId: number, reason: string, occurredAt: Date): Promise<void> {
    const aggregate = await this.load(ticketId);
    const waitingReason = reason.trim();
    // TKT waiting reasons Vendor/InternalBlocker do not pause the SLA timer.
    // Customer and ApprovedHold are the two pause-capable reasons in the SLA BA.
    if (waitingReason === "Vendor" || waitingReason === "InternalBlocker") return;
    const actor = await this.resolveActor("TKT", aggregate, SLA_PERMISSION_ACTION_CODES.ticketOperate);
    const requested = this.control.requestPause(aggregate, {
      ticketStatus: waitingReason === "ApprovedHold" ? "ApprovedHold" : "WaitingCustomer",
      reason,
      actor,
      occurredAt,
    });
    await this.integration.persistAggregate(requested);
  }

  public async resume(ticketId: number, occurredAt: Date): Promise<void> {
    const aggregate = await this.load(ticketId);
    // TKT can move Waiting -> InProgress even when the waiting reason did
    // not create an approved SLA pause (for example Vendor/InternalBlocker).
    // In that case there is no SLA clock to resume.
    if (!aggregate.snapshot.activePause || aggregate.snapshot.activePause.status !== "Approved") return;
    const resumed = this.control.resume(aggregate, {
      ticketStatus: "InProgress",
      actor: await this.resolveActor("SLA", aggregate, SLA_PERMISSION_ACTION_CODES.resume),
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

  private isMissingConfiguration(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    // These messages mean that the configuration is absent or unusable for
    // this Project + Severity. They are deliberately kept separate from
    // transport, permission, duplicate-priority and malformed-payload errors:
    // only the former may create a Ticket with a NotConfigured snapshot.
    return /No Published SLA(?: Definition)?(?: maps| mapping)/i.test(message) ||
      /No effective SLA mapping exists/i.test(message) ||
      /Effective SLA mapping .* does not reference a Published SLA Definition/i.test(message) ||
      /No valid SLA mapping is configured/i.test(message);
  }

  private calendar(aggregate: ITicketSlaAggregate) {
    return createSlaProjectionCalendar(aggregate.snapshot.calendarSnapshot);
  }

  private projectSlaMappingPriority(
    prepared: IStartTicketSlaInput,
    severityId: number | undefined,
    snapshot: ITicketSlaSnapshot,
  ): number | undefined {
    const policyId = snapshot.projection?.policy.id;
    if (!policyId || severityId === undefined) return undefined;
    const effectiveDate = prepared.openedAt.toISOString().slice(0, 10);
    const priorities = prepared.mappings
      .filter((mapping) =>
        mapping.projectId === prepared.projectId &&
        mapping.severityId === severityId &&
        mapping.slaDefinitionId === policyId &&
        mapping.effectiveFrom <= effectiveDate &&
        (!mapping.effectiveTo || effectiveDate < mapping.effectiveTo),
      )
      .map((mapping) => Number(mapping.priority))
      .filter((priority) => Number.isFinite(priority));
    return priorities.length ? Math.min(...priorities) : undefined;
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

  private async resolveActor(
    displayName: string,
    aggregate: ITicketSlaAggregate,
    actionCode: string,
  ): Promise<ISlaCommandActor> {
    if (!this.actorResolver) {
      throw new Error("SLA command actor context is not configured; refusing a privileged gateway command.");
    }
    const authorization = await this.actorResolver(displayName);
    const resource: IDataScopeResourceSnapshot = {
      id: aggregate.snapshot.ticketId,
      projectKey: aggregate.snapshot.projectCode || String(aggregate.snapshot.projectId),
    };
    if (!authorization.isResourceAllowed(actionCode, resource)) {
      throw new Error("SLA_PERMISSION_DENIED");
    }
    return authorization.actor;
  }
}
