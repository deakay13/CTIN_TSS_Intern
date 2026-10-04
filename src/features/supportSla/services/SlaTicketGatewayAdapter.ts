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
  readonly pauseRequest?: {
    readonly status: "PendingApproval" | "Approved" | "Rejected" | "Resumed";
    readonly waitingReason: "Customer" | "Vendor" | "ApprovedHold" | "InternalBlocker";
    readonly reason: string;
    readonly requestedBy: string;
    readonly requestedAt: Date;
  };
  readonly canApprovePause?: boolean;
  readonly canRejectPause?: boolean;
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
    if (!aggregate) return undefined;
    let authorization: ISlaCommandAuthorizationContext | undefined;
    try {
      authorization = this.actorResolver ? await this.actorResolver("TKT") : undefined;
    } catch {
      authorization = undefined;
    }
    const resource: IDataScopeResourceSnapshot = {
      id: aggregate.snapshot.ticketId,
      projectKey: aggregate.snapshot.projectCode || String(aggregate.snapshot.projectId),
    };
    return {
      ...this.toGatewaySnapshot(aggregate.snapshot),
      canApprovePause: Boolean(authorization?.isResourceAllowed(SLA_PERMISSION_ACTION_CODES.pauseApprove, resource)),
      canRejectPause: Boolean(authorization?.isResourceAllowed(SLA_PERMISSION_ACTION_CODES.pauseReject, resource)),
    };
  }

  public async signalMilestone(
    ticketId: number,
    milestone: string,
    occurredAt: Date,
    operationKey?: string,
    correlationId?: string,
  ): Promise<void> {
    const aggregate = await this.load(ticketId);
    const actor = "TKT";
    const calendar = this.calendar(aggregate);
    if (milestone === "FirstResponse") {
      console.info("[TKT_SLA_FIRST_RESPONSE_SIGNAL]", JSON.stringify({
        ticketId,
        operationKey,
        correlationId,
        occurredAt: occurredAt.toISOString(),
        before: {
          firstResponseAt: aggregate.snapshot.actuals.firstResponseAt?.toISOString(),
          responseMinutesActual: aggregate.snapshot.actuals.responseMinutesActual,
          eventCount: aggregate.events.length,
          firstResponseEventCount: aggregate.events.filter((event) => event.type === "FIRST_RESPONSE_RECORDED").length,
        },
      }));
    }
    let updated: ITicketSlaAggregate;
    try {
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
        case "Cancel":
          updated = await this.integration.recordMilestone(aggregate, milestone, occurredAt, actor, calendar);
          break;
        case "Reopen":
          updated = aggregate.snapshot.ticketStatus === "Cancelled" || aggregate.snapshot.ticketStatus === "Closed" ||
            aggregate.snapshot.actuals.cancelledAt || aggregate.snapshot.actuals.closedAt
            ? await this.integration.restartTerminal(aggregate, occurredAt, actor, calendar)
            : await this.integration.recordMilestone(aggregate, milestone, occurredAt, actor, calendar);
          break;
        default:
          throw new Error(`Unsupported SLA milestone '${milestone}'.`);
      }
    } catch (error) {
      if (milestone === "FirstResponse") {
        console.error("[TKT_SLA_FIRST_RESPONSE_SIGNAL_FAILED]", JSON.stringify({
          ticketId,
          operationKey,
          correlationId,
          occurredAt: occurredAt.toISOString(),
          error: error instanceof Error ? error.message : String(error),
        }));
      }
      throw error;
    }

    // Assignment/status transitions write the Ticket-owned status and actual
    // milestone after this SLA step. Validate the SLA-owned snapshot/event
    // here, without requiring FirstResponseAt to already exist on the Ticket.
    // SharePoint DateTime values are second-precision, so compare persisted
    // timestamps with a one-second tolerance.
    if (milestone === "FirstResponse") {
      if (updated === aggregate) {
        console.info("[TKT_SLA_FIRST_RESPONSE_READBACK]", JSON.stringify({
          ticketId,
          operationKey,
          correlationId,
          outcome: "idempotent",
          ticketActualAt: aggregate.snapshot.actuals.firstResponseAt?.toISOString(),
          responseMinutesActual: aggregate.snapshot.actuals.responseMinutesActual,
          firstResponseEventCount: aggregate.events.filter((event) => event.type === "FIRST_RESPONSE_RECORDED").length,
        }));
        return;
      }

      const persisted = await this.load(ticketId);
      const actual = persisted.snapshot.actuals.firstResponseAt;
      const firstResponseEvent = persisted.events.find((event) => event.type === "FIRST_RESPONSE_RECORDED");
      const eventOccurredAt = firstResponseEvent?.occurredAt;
      const timestampMatches = (value: Date | undefined): boolean =>
        !!value && Math.abs(value.getTime() - occurredAt.getTime()) <= 1000;
      const ticketActualMatches = !actual || timestampMatches(actual);
      const eventMatches = timestampMatches(eventOccurredAt);
      const hasResponseMinutes = typeof persisted.snapshot.actuals.responseMinutesActual === "number";
      const readBack = {
        ticketId,
        operationKey,
        correlationId,
        occurredAt: occurredAt.toISOString(),
        ticketActualAt: actual?.toISOString(),
        eventOccurredAt: eventOccurredAt?.toISOString(),
        responseMinutesActual: persisted.snapshot.actuals.responseMinutesActual,
        eventType: firstResponseEvent?.type,
        ticketActualMatches,
        eventMatches,
        hasResponseMinutes,
      };
      console.info("[TKT_SLA_FIRST_RESPONSE_READBACK]", JSON.stringify(readBack));
      if (!hasResponseMinutes || !firstResponseEvent || !eventMatches || !ticketActualMatches) {
        console.error("[TKT_SLA_FIRST_RESPONSE_READBACK_MISMATCH]", JSON.stringify({
          ...readBack,
          reason: [
            !hasResponseMinutes ? "ResponseMinutesActual_missing" : undefined,
            !firstResponseEvent ? "FIRST_RESPONSE_RECORDED_event_missing" : undefined,
            firstResponseEvent && !eventMatches ? "event_timestamp_mismatch" : undefined,
            actual && !ticketActualMatches ? "Ticket_FirstResponseAt_mismatch" : undefined,
          ].filter(Boolean),
        }));
        throw new Error("SLA FirstResponse read-back chưa khớp; cần đối soát trước khi bắt đầu xử lý Ticket.");
      }
    }
    void updated;
  }

  public async pause(ticketId: number, reason: string, occurredAt: Date, _operationKey?: string, _correlationId?: string, note?: string): Promise<void> {
    const aggregate = await this.load(ticketId);
    const waitingReason = reason.trim();
    const requestReason = note?.trim() || waitingReason;
    if (aggregate.snapshot.activePause?.status === "PendingApproval" &&
      (aggregate.snapshot.activePause.reason === requestReason || aggregate.snapshot.activePause.reason === waitingReason)) return;
    const actor = await this.resolveActor("TKT", aggregate, SLA_PERMISSION_ACTION_CODES.ticketOperate);
    const requested = this.control.requestPause(aggregate, {
      ticketStatus: waitingReason === "ApprovedHold"
        ? "ApprovedHold"
        : waitingReason === "Vendor"
          ? "WaitingVendor"
          : waitingReason === "InternalBlocker"
            ? "InternalBlocker"
            : "WaitingCustomer",
      reason: requestReason,
      actor,
      occurredAt,
    });
    await this.integration.persistAggregate(requested);
  }

  public async approvePause(ticketId: number, occurredAt: Date, note?: string): Promise<string> {
    const aggregate = await this.load(ticketId);
    const pause = aggregate.snapshot.activePause;
    if (!pause) throw new Error("Ticket SLA không có yêu cầu tạm dừng đang chờ duyệt.");
    const actor = await this.resolveActor("TKT", aggregate, SLA_PERMISSION_ACTION_CODES.pauseApprove);
    if (pause.status !== "Approved") {
      const approved = this.control.approvePause(aggregate, {
        actor,
        occurredAt,
        note,
      });
      await this.integration.persistAggregate(approved);
    }
    return this.ticketWaitingReason(pause.ticketStatus);
  }

  public async rejectPause(ticketId: number, occurredAt: Date, note: string): Promise<void> {
    const aggregate = await this.load(ticketId);
    if (!aggregate.snapshot.activePause) return;
    const rejected = this.control.rejectPause(aggregate, {
      actor: await this.resolveActor("TKT", aggregate, SLA_PERMISSION_ACTION_CODES.pauseReject),
      occurredAt,
      note,
    });
    await this.integration.persistAggregate(rejected);
  }

  public async resume(ticketId: number, occurredAt: Date, _operationKey?: string, _correlationId?: string): Promise<void> {
    const aggregate = await this.load(ticketId);
    // TKT can move Waiting -> InProgress even when the waiting reason did
    // not create an approved SLA pause (for example Vendor/InternalBlocker).
    // In that case there is no SLA clock to resume.
    if (!aggregate.snapshot.activePause || aggregate.snapshot.activePause.status !== "Approved") return;
    const resumed = this.control.resume(aggregate, {
      ticketStatus: "InProgress",
      actor: await this.resolveActor("SLA", aggregate, SLA_PERMISSION_ACTION_CODES.resume),
      occurredAt,
      calendar: this.calendar(aggregate),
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
    return /No Published SLA(?: Definition)?(?: maps| mapping)/i.test(message) ||
      /No effective SLA mapping exists/i.test(message) ||
      /Effective SLA mapping .* does not reference a Published SLA Definition/i.test(message) ||
      /No valid SLA mapping is configured/i.test(message) ||
      /no (?:valid )?Published Out of scope SLA/i.test(message) ||
      /no active Out of scope SLA/i.test(message);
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
      pauseRequest: snapshot.activePause ? {
        status: snapshot.activePause.status,
        waitingReason: this.ticketWaitingReason(snapshot.activePause.ticketStatus),
        reason: snapshot.activePause.reason,
        requestedBy: snapshot.activePause.requestedBy.displayName,
        requestedAt: snapshot.activePause.requestedAt,
      } : undefined,
    };
  }

  private ticketWaitingReason(status: NonNullable<ITicketSlaSnapshot["activePause"]>["ticketStatus"]): "Customer" | "Vendor" | "ApprovedHold" | "InternalBlocker" {
    if (status === "WaitingVendor") return "Vendor";
    if (status === "InternalBlocker") return "InternalBlocker";
    return status === "ApprovedHold" ? "ApprovedHold" : "Customer";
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
