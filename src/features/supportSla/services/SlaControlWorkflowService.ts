import type {
  IDecideSlaPauseInput,
  IRecalculateTicketSlaInput,
  IRequestSlaPauseInput,
  IResumeSlaInput,
  ISlaCommandActor,
  ISlaPauseRecord,
  ISlaRecalculationAudit,
  SlaTicketWorkflowStatus,
} from "../models/ISlaControlWorkflow";
import type {
  ITicketSlaAggregate,
  ITicketSlaEvent,
  ITicketSlaSnapshot,
  TicketSlaEventType,
} from "../models/ITicketSlaLifecycle";
import type { SlaPauseReason } from "../models/ITicketSla";
import TicketSlaLifecycleService from "./TicketSlaLifecycleService";
import TicketSlaProjectionService from "./TicketSlaProjectionService";

const TERMINAL_STATUSES: readonly SlaTicketWorkflowStatus[] = ["Resolved", "Closed", "Cancelled"];
const PAUSE_STATUSES: readonly SlaTicketWorkflowStatus[] = ["WaitingCustomer", "ApprovedHold"];

export default class SlaControlWorkflowService {
  public constructor(
    private readonly lifecycle = new TicketSlaLifecycleService(),
    private readonly projector = new TicketSlaProjectionService(),
  ) {}

  public requestPause(aggregate: ITicketSlaAggregate, input: IRequestSlaPauseInput): ITicketSlaAggregate {
    this.requireAggregateOpen(aggregate);
    this.requireProjection(aggregate);
    this.requireNotTerminal(input.ticketStatus);
    this.requireRole(input.actor, ["SupportEngineer", "TeamLead", "SlaAdmin"], "request an SLA pause");
    if (PAUSE_STATUSES.indexOf(input.ticketStatus) < 0) {
      throw new Error("Ticket status does not allow an SLA pause request.");
    }
    if (!input.reason.trim()) throw new Error("SLA pause reason is required.");
    if (input.occurredAt < aggregate.snapshot.projection!.startedAt) {
      throw new Error("SLA pause request cannot precede SLA start.");
    }
    if (aggregate.snapshot.activePause) throw new Error("Ticket SLA already has an active pause request.");
    const pause: ISlaPauseRecord = {
      requestKey: [aggregate.snapshot.ticketId, "pause", input.occurredAt.toISOString()].join(":"),
      status: "PendingApproval",
      ticketStatus: input.ticketStatus as ISlaPauseRecord["ticketStatus"],
      reason: input.reason.trim(),
      requestedBy: { ...input.actor },
      requestedAt: input.occurredAt,
    };
    const snapshot: ITicketSlaSnapshot = {
      ...aggregate.snapshot,
      activePause: pause,
      updatedAt: input.occurredAt,
    };
    return this.append(aggregate, snapshot, this.event(snapshot, "SLA_PAUSE_REQUESTED", input.actor, input.occurredAt, pause.reason));
  }

  public approvePause(aggregate: ITicketSlaAggregate, input: IDecideSlaPauseInput): ITicketSlaAggregate {
    this.requireAggregateOpen(aggregate);
    const projection = this.requireProjection(aggregate);
    const pause = this.requirePendingPause(aggregate);
    this.requireRole(input.actor, ["TeamLead", "SlaAdmin"], "approve an SLA pause");
    if (pause.requestedBy.id === input.actor.id) throw new Error("Pause requester cannot approve the same request.");
    if (input.occurredAt < pause.requestedAt) throw new Error("Pause approval cannot precede the request.");
    const approved: ISlaPauseRecord = {
      ...pause,
      status: "Approved",
      decidedBy: { ...input.actor },
      decidedAt: input.occurredAt,
      decisionNote: input.note?.trim(),
      pausedAt: input.occurredAt,
    };
    const snapshot: ITicketSlaSnapshot = {
      ...aggregate.snapshot,
      state: "Paused",
      projection: this.projector.pause(projection, this.pauseReason(pause.ticketStatus), input.occurredAt),
      activePause: approved,
      updatedAt: input.occurredAt,
    };
    const approvedAggregate = this.append(
      aggregate,
      snapshot,
      this.event(snapshot, "SLA_PAUSE_APPROVED", input.actor, input.occurredAt, input.note),
    );
    return this.append(
      approvedAggregate,
      snapshot,
      this.event(snapshot, "SLA_PAUSED", input.actor, input.occurredAt, approved.reason),
    );
  }

  public rejectPause(aggregate: ITicketSlaAggregate, input: IDecideSlaPauseInput): ITicketSlaAggregate {
    this.requireAggregateOpen(aggregate);
    this.requirePendingPause(aggregate);
    this.requireRole(input.actor, ["TeamLead", "SlaAdmin"], "reject an SLA pause");
    if (aggregate.snapshot.activePause!.requestedBy.id === input.actor.id) {
      throw new Error("Pause requester cannot decide the same request.");
    }
    if (input.occurredAt < aggregate.snapshot.activePause!.requestedAt) {
      throw new Error("Pause rejection cannot precede the request.");
    }
    if (!input.note?.trim()) throw new Error("Pause rejection note is required.");
    const rejected: ISlaPauseRecord = {
      ...aggregate.snapshot.activePause!,
      status: "Rejected",
      decidedBy: { ...input.actor },
      decidedAt: input.occurredAt,
      decisionNote: input.note.trim(),
    };
    const snapshot: ITicketSlaSnapshot = {
      ...aggregate.snapshot,
      activePause: undefined,
      pauseHistory: [...aggregate.snapshot.pauseHistory, rejected],
      updatedAt: input.occurredAt,
    };
    return this.append(aggregate, snapshot, this.event(snapshot, "SLA_PAUSE_REJECTED", input.actor, input.occurredAt, rejected.decisionNote, rejected.requestKey));
  }

  public resume(aggregate: ITicketSlaAggregate, input: IResumeSlaInput): ITicketSlaAggregate {
    this.requireAggregateOpen(aggregate);
    const projection = this.requireProjection(aggregate);
    this.requireNotTerminal(input.ticketStatus);
    this.requireRole(input.actor, ["TeamLead", "SlaAdmin"], "resume an SLA");
    if (input.ticketStatus !== "InProgress") {
      throw new Error("Ticket must return to InProgress before SLA resume.");
    }
    const pause = aggregate.snapshot.activePause;
    if (!pause || pause.status !== "Approved" || !pause.pausedAt || !projection.pauseReason) {
      throw new Error("Ticket SLA has no approved active pause.");
    }
    if (input.occurredAt < pause.pausedAt) throw new Error("SLA resume cannot precede its pause.");
    const resumedProjection = this.projector.resume(projection, input.occurredAt, input.calendar);
    const resumed: ISlaPauseRecord = {
      ...pause,
      status: "Resumed",
      resumedBy: { ...input.actor },
      resumedAt: input.occurredAt,
    };
    const detail = this.deadlineChangeDetail(projection, resumedProjection);
    const candidateSnapshot: ITicketSlaSnapshot = {
      ...aggregate.snapshot,
      projection: resumedProjection,
      activePause: undefined,
      pauseHistory: [...aggregate.snapshot.pauseHistory, resumed],
      updatedAt: input.occurredAt,
    };
    const snapshot = this.lifecycle.evaluate(
      { snapshot: candidateSnapshot, events: [] },
      input.occurredAt,
      input.actor.displayName,
      input.calendar,
    ).snapshot;
    return this.append(aggregate, snapshot, this.event(snapshot, "SLA_RESUMED", input.actor, input.occurredAt, detail, resumed.requestKey));
  }

  public recalculate(aggregate: ITicketSlaAggregate, input: IRecalculateTicketSlaInput): ITicketSlaAggregate {
    this.requireAggregateOpen(aggregate);
    const before = this.requireProjection(aggregate);
    this.requireNotTerminal(input.ticketStatus);
    this.requireRole(input.actor, ["TeamLead", "SlaAdmin"], "recalculate an SLA");
    if (input.occurredAt < before.startedAt) {
      throw new Error("SLA recalculation cannot precede SLA start.");
    }
    if (!input.reason.trim()) throw new Error("SLA recalculation reason is required.");
    if (aggregate.snapshot.activePause || before.pauseReason) {
      throw new Error("Paused SLA cannot be recalculated.");
    }
    const recalculated = this.lifecycle.start({
      ticketId: aggregate.snapshot.ticketId,
      ticketCode: aggregate.snapshot.ticketCode,
      projectId: aggregate.snapshot.projectId,
      severity: aggregate.snapshot.severity,
      openedAt: before.startedAt,
      resolveAt: input.occurredAt,
      actor: input.actor.displayName,
      policies: input.policies,
      mappings: input.mappings,
      projectionCalendar: input.projectionCalendar,
      businessCalendar: input.businessCalendar,
      warningPercent: input.warningPercent,
      riskPercent: input.riskPercent,
    });
    const candidateSnapshot: ITicketSlaSnapshot = {
      ...recalculated.snapshot,
      id: aggregate.snapshot.id,
      actuals: { ...aggregate.snapshot.actuals },
      pauseHistory: aggregate.snapshot.pauseHistory.slice(),
      createdAt: aggregate.snapshot.createdAt,
    };
    const evaluated = this.lifecycle.evaluate(
      { snapshot: candidateSnapshot, events: [] },
      input.occurredAt,
      input.actor.displayName,
      input.projectionCalendar,
    );
    const after = evaluated.snapshot.projection;
    if (!after) throw new Error("SLA recalculation could not resolve a published policy.");
    if (before.policy.id === after.policy.id && before.policy.version === after.policy.version) {
      throw new Error("SLA recalculation must select a different policy version.");
    }
    const audit: ISlaRecalculationAudit = {
      reason: input.reason.trim(),
      actor: { ...input.actor },
      occurredAt: input.occurredAt,
      beforePolicyId: before.policy.id,
      beforePolicyCode: before.policy.code,
      beforePolicyVersion: before.policy.version,
      afterPolicyId: after.policy.id,
      afterPolicyCode: after.policy.code,
      afterPolicyVersion: after.policy.version,
    };
    const snapshot: ITicketSlaSnapshot = {
      ...evaluated.snapshot,
      updatedAt: input.occurredAt,
      lastRecalculation: audit,
    };
    return this.append(
      aggregate,
      snapshot,
      this.event(
        snapshot,
        "SLA_RECALCULATED",
        input.actor,
        input.occurredAt,
        JSON.stringify({
          reason: audit.reason,
          before: { id: audit.beforePolicyId, code: audit.beforePolicyCode, version: audit.beforePolicyVersion },
          after: { id: audit.afterPolicyId, code: audit.afterPolicyCode, version: audit.afterPolicyVersion },
        }),
      ),
    );
  }

  private requireProjection(aggregate: ITicketSlaAggregate): NonNullable<ITicketSlaSnapshot["projection"]> {
    if (!aggregate.snapshot.projection) throw new Error("Ticket SLA is not configured.");
    return aggregate.snapshot.projection;
  }

  private requirePendingPause(aggregate: ITicketSlaAggregate): ISlaPauseRecord {
    const pause = aggregate.snapshot.activePause;
    if (!pause || pause.status !== "PendingApproval") throw new Error("Ticket SLA has no pending pause request.");
    return pause;
  }

  private requireNotTerminal(status: SlaTicketWorkflowStatus): void {
    if (TERMINAL_STATUSES.indexOf(status) >= 0) throw new Error("Terminal ticket cannot change SLA control state.");
  }

  private requireAggregateOpen(aggregate: ITicketSlaAggregate): void {
    if (aggregate.snapshot.actuals.resolvedAt) throw new Error("Resolved Ticket SLA cannot be changed.");
  }

  private requireRole(actor: ISlaCommandActor, allowed: readonly ISlaCommandActor["role"][], action: string): void {
    if (allowed.indexOf(actor.role) < 0) throw new Error(`Actor is not authorized to ${action}.`);
  }

  private pauseReason(status: ISlaPauseRecord["ticketStatus"]): SlaPauseReason {
    return status === "WaitingCustomer" ? "PendingCustomer" : "PendingChange";
  }

  private deadlineChangeDetail(
    before: NonNullable<ITicketSlaSnapshot["projection"]>,
    after: NonNullable<ITicketSlaSnapshot["projection"]>,
  ): string {
    const targetNames = ["response", "onsite", "workaround", "resolution", "update"] as const;
    return JSON.stringify(targetNames.reduce<Record<string, { before: string; after: string }>>((result, target) => {
      const oldClock = before.clocks[target];
      const newClock = after.clocks[target];
      if (oldClock && newClock) {
        result[target] = { before: oldClock.dueAt.toISOString(), after: newClock.dueAt.toISOString() };
      }
      return result;
    }, {}));
  }

  private event(
    snapshot: ITicketSlaSnapshot,
    type: TicketSlaEventType,
    actor: ISlaCommandActor,
    occurredAt: Date,
    detail?: string,
    correlationKey?: string,
  ): ITicketSlaEvent {
    return {
      eventKey: [snapshot.ticketId, type, correlationKey || snapshot.activePause?.requestKey || snapshot.projection?.policy.version || 0].join(":"),
      ticketSlaId: snapshot.id,
      ticketId: snapshot.ticketId,
      ticketCode: snapshot.ticketCode,
      projectId: snapshot.projectId,
      type,
      occurredAt,
      actor: actor.displayName,
      state: snapshot.state,
      detail,
    };
  }

  private append(
    aggregate: ITicketSlaAggregate,
    snapshot: ITicketSlaSnapshot,
    event: ITicketSlaEvent,
  ): ITicketSlaAggregate {
    if (aggregate.events.some((current) => current.eventKey === event.eventKey)) {
      return { snapshot, events: aggregate.events };
    }
    return {
      snapshot,
      events: [...aggregate.events, {
        ...event,
        previousValueJson: event.previousValueJson || this.auditSnapshot(aggregate.snapshot),
        newValueJson: event.newValueJson || this.auditEvent(event, snapshot),
      }],
    };
  }

  private auditEvent(event: ITicketSlaEvent, snapshot: ITicketSlaSnapshot): string {
    return JSON.stringify({
      event: {
        type: event.type,
        actor: event.actor,
        state: event.state,
        target: event.target,
        detail: event.detail,
      },
      snapshot: JSON.parse(this.auditSnapshot(snapshot)),
    });
  }

  private auditSnapshot(snapshot: ITicketSlaSnapshot): string {
    return JSON.stringify({
      state: snapshot.state,
      policyId: snapshot.projection?.policy.id,
      policyVersion: snapshot.projection?.policy.version,
      pauseReason: snapshot.projection?.pauseReason || null,
      activePause: snapshot.activePause || null,
      pauseHistory: snapshot.pauseHistory,
      actuals: snapshot.actuals,
      lastRecalculation: snapshot.lastRecalculation,
      dueAt: Object.keys(snapshot.projection?.clocks || {}).reduce<Record<string, string>>((result, key) => {
        const clock = snapshot.projection?.clocks[key as keyof NonNullable<ITicketSlaSnapshot["projection"]>["clocks"]];
        if (clock) result[key] = clock.dueAt.toISOString();
        return result;
      }, {}),
    });
  }
}
