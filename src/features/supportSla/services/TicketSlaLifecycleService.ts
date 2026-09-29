import type { ISlaPolicy } from "../models/ISlaPolicy";
import type { TicketSeverity } from "@features/supportCore";
import {
  TICKET_SLA_TARGETS,
  type ISlaProjectionCalendar,
  type ITicketSlaTargetClock,
  type TicketSlaTarget,
} from "../models/ITicketSla";
import type {
  IStartTicketSlaInput,
  ITicketSlaAggregate,
  ITicketSlaEvent,
  ITicketSlaReadModel,
  ITicketSlaSnapshot,
  ITicketSlaTargetReadModel,
  TicketSlaEventType,
  TicketSlaLifecycleState,
} from "../models/ITicketSlaLifecycle";
import SlaResolverService from "./SlaResolverService";
import TicketSlaProjectionService from "./TicketSlaProjectionService";

const MINUTE_IN_MILLISECONDS = 60 * 1000;

export default class TicketSlaLifecycleService {
  public constructor(
    private readonly resolver = new SlaResolverService(),
    private readonly projector = new TicketSlaProjectionService(),
  ) {}

  public start(input: IStartTicketSlaInput): ITicketSlaAggregate {
    const resolved = this.resolver.resolve(
      input.projectId,
      input.severity,
      input.resolveAt || input.openedAt,
      input.policies,
      input.mappings,
    );
    if (resolved.kind === "NotConfigured") {
      const snapshot: ITicketSlaSnapshot = {
        ticketId: input.ticketId,
        ticketCode: input.ticketCode,
        projectId: input.projectId,
        severity: input.severity,
        state: "NotConfigured",
        actuals: {},
        pauseHistory: [],
        createdAt: input.openedAt,
        updatedAt: input.openedAt,
      };
      return {
        snapshot,
        events: [this.event(snapshot, "SLA_NOT_CONFIGURED", input.openedAt, input.actor)],
      };
    }

    const calendar = this.requireCalendar(
      resolved.policy.calendarType,
      input.projectionCalendar,
      input.businessCalendar?.id,
      resolved.policy.businessCalendarId,
    );
    const projection = this.projector.start(
      this.toProjectionPolicy(
        input.projectId,
        input.severity,
        resolved.policy,
        input.warningPercent ?? 30,
        input.riskPercent ?? 50,
      ),
      input.openedAt,
      calendar,
    );
    const snapshot: ITicketSlaSnapshot = {
      ticketId: input.ticketId,
      ticketCode: input.ticketCode,
      policyId: resolved.policy.id,
      policyCode: resolved.policy.code,
      policyRevisionLabel: resolved.policy.revisionLabel,
      policyVersion: resolved.policy.version,
      projectId: input.projectId,
      severity: input.severity,
      state: "OnTrack",
      projection,
      calendarSnapshot: input.businessCalendar
        ? {
          id: input.businessCalendar.id,
          code: input.businessCalendar.code,
          name: input.businessCalendar.name,
          timeZone: input.businessCalendar.timeZone,
          workingPeriods: input.businessCalendar.workingPeriods.map((period) => ({ ...period })),
          holidays: input.businessCalendar.holidays.map((holiday) => ({ ...holiday })),
          specialWorkdays: (input.businessCalendar.specialWorkdays || []).map((holiday) => ({ ...holiday })),
        }
        : {
          code: "24X7",
          name: "24x7",
          timeZone: "UTC",
          workingPeriods: [],
          holidays: [],
        },
      actuals: {},
      pauseHistory: [],
      createdAt: input.openedAt,
      updatedAt: input.openedAt,
    };
    return {
      snapshot,
      events: [this.event(snapshot, "SLA_STARTED", input.openedAt, input.actor)],
    };
  }

  public recordFirstResponse(
    aggregate: ITicketSlaAggregate,
    occurredAt: Date,
    actor: string,
    calendar?: ISlaProjectionCalendar,
  ): ITicketSlaAggregate {
    if (!aggregate.snapshot.projection) return aggregate;
    const responseAt = aggregate.snapshot.actuals.firstResponseAt ||
      this.eventOccurredAt(aggregate, "FIRST_RESPONSE_RECORDED") ||
      occurredAt;
    const hasRecordedResponse = Boolean(
      aggregate.snapshot.actuals.firstResponseAt &&
      typeof aggregate.snapshot.actuals.responseMinutesActual === "number" &&
      this.hasEvent(aggregate, "FIRST_RESPONSE_RECORDED"),
    );
    if (hasRecordedResponse) return aggregate;
    if (responseAt < aggregate.snapshot.projection.startedAt) {
      throw new Error("Thời điểm phản hồi đầu tiên không được trước thời điểm SLA bắt đầu.");
    }
    const responseClock = aggregate.snapshot.projection.clocks.response;
    const minutes = typeof aggregate.snapshot.actuals.responseMinutesActual === "number"
      ? aggregate.snapshot.actuals.responseMinutesActual
      : responseClock
        ? this.targetElapsedMinutes(aggregate.snapshot, responseClock, responseAt, calendar)
        : this.elapsedMinutes(aggregate.snapshot, responseAt, calendar);
    const snapshot = {
      ...aggregate.snapshot,
      actuals: {
        ...aggregate.snapshot.actuals,
        firstResponseAt: responseAt,
        responseMinutesActual: minutes,
      },
      updatedAt: this.latestTimestamp(aggregate.snapshot.updatedAt, responseAt),
    };
    const recorded = this.append(
      aggregate,
      snapshot,
      this.event(snapshot, "FIRST_RESPONSE_RECORDED", responseAt, actor, "response"),
    );
    return this.evaluate(recorded, responseAt, actor, calendar);
  }

  public recordResolved(
    aggregate: ITicketSlaAggregate,
    occurredAt: Date,
    actor: string,
    calendar?: ISlaProjectionCalendar,
  ): ITicketSlaAggregate {
    if (!aggregate.snapshot.projection) return aggregate;
    const resolvedAt = aggregate.snapshot.actuals.resolvedAt ||
      this.eventOccurredAt(aggregate, "TICKET_RESOLVED") ||
      occurredAt;
    const hasResolutionEvent = this.hasEvent(aggregate, "TICKET_RESOLVED");
    const hasResolutionOutcome = this.hasEvent(aggregate, "SLA_MET") ||
      this.hasEvent(aggregate, "SLA_BREACHED");
    const hasRecordedResolution = Boolean(
      aggregate.snapshot.actuals.resolvedAt &&
      typeof aggregate.snapshot.actuals.resolutionMinutesActual === "number" &&
      hasResolutionEvent &&
      hasResolutionOutcome,
    );
    if (hasRecordedResolution) return aggregate;
    if (resolvedAt < aggregate.snapshot.projection.startedAt) {
      throw new Error("Thời điểm xử lý không được trước thời điểm SLA bắt đầu.");
    }
    const resolutionClock = aggregate.snapshot.projection.clocks.resolution;
    const snapshot: ITicketSlaSnapshot = {
      ...aggregate.snapshot,
      actuals: {
        ...aggregate.snapshot.actuals,
        resolvedAt,
        resolutionMinutesActual: typeof aggregate.snapshot.actuals.resolutionMinutesActual === "number"
          ? aggregate.snapshot.actuals.resolutionMinutesActual
          : resolutionClock
            ? this.targetElapsedMinutes(aggregate.snapshot, resolutionClock, resolvedAt, calendar)
            : this.elapsedMinutes(aggregate.snapshot, resolvedAt, calendar),
      },
      updatedAt: this.latestTimestamp(aggregate.snapshot.updatedAt, resolvedAt),
      nextSlaActionAt: undefined,
    };
    const resolved = this.append(
      aggregate,
      snapshot,
      this.event(snapshot, "TICKET_RESOLVED", resolvedAt, actor, "resolution"),
    );
    const evaluated = this.evaluate(resolved, resolvedAt, actor, calendar);
    const state: TicketSlaLifecycleState = evaluated.snapshot.state === "Breached"
      ? "Breached"
      : "Met";
    if (hasResolutionOutcome) return evaluated;
    return this.append(
      evaluated,
      evaluated.snapshot,
      this.event(evaluated.snapshot, state === "Met" ? "SLA_MET" : "SLA_BREACHED", resolvedAt, actor, "resolution"),
    );
  }

  public recordMilestone(
    aggregate: ITicketSlaAggregate,
    milestone: "Onsite" | "Workaround" | "Closed" | "Reopen" | "Cancel",
    occurredAt: Date,
    actor: string,
    calendar?: ISlaProjectionCalendar,
  ): ITicketSlaAggregate {
    const snapshot = aggregate.snapshot;
    const eventType = {
      Onsite: "ONSITE_RECORDED",
      Workaround: "WORKAROUND_RECORDED",
      Closed: "TICKET_CLOSED",
      Reopen: "TICKET_REOPENED",
      Cancel: "TICKET_CANCELLED",
    }[milestone] as TicketSlaEventType;
    const target = milestone === "Onsite" ? "onsite" : milestone === "Workaround" ? "workaround" : undefined;
    if (!snapshot.projection) {
      return this.append(aggregate, { ...snapshot, updatedAt: occurredAt }, this.event(snapshot, eventType, occurredAt, actor, target));
    }
    const actualAt = milestone === "Onsite"
      ? snapshot.actuals.onsiteAt
      : milestone === "Workaround"
        ? snapshot.actuals.workaroundAt
        : milestone === "Closed"
          ? snapshot.actuals.closedAt
          : undefined;
    const milestoneAt = actualAt || this.eventOccurredAt(aggregate, eventType) || occurredAt;
    if (this.hasEvent(aggregate, eventType) && actualAt) return aggregate;
    if (milestoneAt < snapshot.projection.startedAt) {
      throw new Error(`Mốc ${milestone} không được trước thời điểm SLA bắt đầu.`);
    }
    const actuals = { ...snapshot.actuals };
    if (milestone === "Onsite") actuals.onsiteAt = milestoneAt;
    if (milestone === "Workaround") actuals.workaroundAt = milestoneAt;
    if (milestone === "Closed") actuals.closedAt = milestoneAt;
    if (milestone === "Cancel" && !snapshot.actuals.cancelledAt) {
      actuals.cancelledAt = milestoneAt;
      if (!snapshot.actuals.resolvedAt && actuals.resolutionMinutesActual === undefined) {
        const resolutionClock = snapshot.projection.clocks.resolution;
        actuals.resolutionMinutesActual = resolutionClock
          ? this.targetElapsedMinutes(snapshot, resolutionClock, milestoneAt, calendar)
          : this.elapsedMinutes(snapshot, milestoneAt, calendar);
      }
    }
    const recorded = this.append(
      aggregate,
      { ...snapshot, actuals, updatedAt: this.latestTimestamp(snapshot.updatedAt, milestoneAt) },
      this.event({ ...snapshot, actuals, updatedAt: this.latestTimestamp(snapshot.updatedAt, milestoneAt) }, eventType, milestoneAt, actor, target),
    );
    const evaluated = this.evaluate(recorded, milestoneAt, actor, calendar);
    return milestone === "Cancel" || milestone === "Closed"
      ? { ...evaluated, snapshot: { ...evaluated.snapshot, nextSlaActionAt: undefined } }
      : evaluated;
  }

  public restartTerminal(
    aggregate: ITicketSlaAggregate,
    occurredAt: Date,
    actor: string,
    calendar?: ISlaProjectionCalendar,
  ): ITicketSlaAggregate {
    const latestTerminalEventAt = aggregate.events
      .filter((event) => event.type === "TICKET_CANCELLED" || event.type === "TICKET_CLOSED")
      .reduce<Date | undefined>((latest, event) =>
        !latest || event.occurredAt > latest ? event.occurredAt : latest, undefined);
    const latestReopenEventAt = aggregate.events
      .filter((event) => event.type === "TICKET_REOPENED")
      .reduce<Date | undefined>((latest, event) =>
        !latest || event.occurredAt > latest ? event.occurredAt : latest, undefined);
    if (latestTerminalEventAt && latestReopenEventAt && latestReopenEventAt >= latestTerminalEventAt &&
      aggregate.snapshot.projection && aggregate.snapshot.projection.startedAt >= latestReopenEventAt) return aggregate;
    const terminalAt = aggregate.snapshot.actuals.cancelledAt || aggregate.snapshot.actuals.closedAt ||
      latestTerminalEventAt;
    const previous = terminalAt && aggregate.snapshot.ticketStatus === "Cancelled"
      ? { ...aggregate.snapshot, actuals: { ...aggregate.snapshot.actuals, cancelledAt: terminalAt } }
      : aggregate.snapshot;
    if (!previous.projection || !terminalAt) return aggregate;
    if (occurredAt < terminalAt) {
      throw new Error("Thời điểm mở lại không được trước thời điểm đóng hoặc hủy Ticket.");
    }
    const old = previous.projection;
    const projection = this.projector.start({
      id: old.policy.id,
      code: old.policy.code,
      supportProjectId: previous.projectId,
      severity: previous.severity,
      calendarType: old.calendarType,
      responseMinutes: old.clocks.response?.targetMinutes || 0,
      onsiteMinutes: old.clocks.onsite?.targetMinutes,
      workaroundMinutes: old.clocks.workaround?.targetMinutes,
      resolutionMinutes: old.clocks.resolution?.targetMinutes,
      warningPercent: old.policy.warningPercent,
      riskPercent: old.policy.riskPercent,
      revisionLabel: old.policy.revisionLabel,
      version: old.policy.version,
      isActive: true,
    }, occurredAt, old.calendarType === "AlwaysOn" ? { kind: "AlwaysOn" } : this.requireCalendar("BusinessHours", calendar, previous.calendarSnapshot?.id, previous.calendarSnapshot?.id));
    const snapshot: ITicketSlaSnapshot = {
      ...previous,
      state: "OnTrack",
      projection,
      persistedDueAt: undefined,
      actuals: {},
      activePause: undefined,
      pauseHistory: [],
      nextSlaActionAt: undefined,
      updatedAt: occurredAt,
    };
    return this.append(aggregate, snapshot, this.event(snapshot, "TICKET_REOPENED", occurredAt, actor));
  }

  public evaluate(
    aggregate: ITicketSlaAggregate,
    asOf: Date,
    actor = "SLA Monitor",
    calendar?: ISlaProjectionCalendar,
  ): ITicketSlaAggregate {
    if (!aggregate.snapshot.projection) return aggregate;
    const effectiveAt = aggregate.snapshot.actuals.cancelledAt || aggregate.snapshot.actuals.closedAt || asOf;
    const targets = this.targetReadModels(aggregate.snapshot, effectiveAt, calendar);
    const state = this.overallState(aggregate.snapshot, targets, effectiveAt);
    const snapshot = { ...aggregate.snapshot, state, updatedAt: asOf };
    if (state !== "AtRisk" && state !== "Breached") {
      return { ...aggregate, snapshot };
    }
    const eventType: TicketSlaEventType = state === "AtRisk" ? "SLA_AT_RISK" : "SLA_BREACHED";
    const target = targets.find((item) => item.state === state)?.target;
    return this.append(aggregate, snapshot, this.event(snapshot, eventType, asOf, actor, target));
  }

  public toReadModel(
    aggregate: ITicketSlaAggregate,
    asOf: Date,
    calendar?: ISlaProjectionCalendar,
  ): ITicketSlaReadModel {
    const snapshot = aggregate.snapshot;
    const missingBusinessCalendar = this.isMissingBusinessCalendar(snapshot, calendar);
    const effectiveAt = snapshot.actuals.cancelledAt || snapshot.actuals.closedAt || asOf;
    const targets = missingBusinessCalendar
      ? this.unconfiguredTargetReadModels(snapshot)
      : this.targetReadModels(snapshot, effectiveAt, calendar);
    return {
      ticketId: snapshot.ticketId,
      ticketCode: snapshot.ticketCode,
      policyCode: snapshot.projection?.policy.code,
      policyRevisionLabel: snapshot.projection?.policy.revisionLabel,
      policyVersion: snapshot.projection?.policy.version,
      calendarName: snapshot.calendarSnapshot?.name,
      timeZone: snapshot.calendarSnapshot?.timeZone,
      state: missingBusinessCalendar
        ? "NotConfigured"
        : snapshot.projection
        ? this.overallState(snapshot, targets, effectiveAt)
        : snapshot.state,
      targets,
      events: aggregate.events.slice().sort((left, right) => right.occurredAt.getTime() - left.occurredAt.getTime()),
    };
  }

  private targetReadModels(
    snapshot: ITicketSlaSnapshot,
    asOf: Date,
    calendar?: ISlaProjectionCalendar,
  ): readonly ITicketSlaTargetReadModel[] {
    if (!snapshot.projection) return [];
    return TICKET_SLA_TARGETS.reduce<ITicketSlaTargetReadModel[]>((items, target) => {
      const clock = snapshot.projection?.clocks[target];
      if (!clock) return items;
      const actualAt = this.actualAt(snapshot, target);
      const state = this.targetState(snapshot, clock, asOf, actualAt, calendar);
      items.push({
        target,
        targetMinutes: clock.targetMinutes,
        dueAt: clock.dueAt,
        remainingMinutes: Math.max(0, this.remainingMinutes(snapshot, clock, asOf, actualAt, calendar)),
        state,
        actualAt,
      });
      return items;
    }, []);
  }

  private targetState(
    snapshot: ITicketSlaSnapshot,
    clock: ITicketSlaTargetClock,
    asOf: Date,
    actualAt: Date | undefined,
    calendar?: ISlaProjectionCalendar,
  ): TicketSlaLifecycleState {
    if (actualAt) return actualAt <= clock.dueAt ? "Met" : "Breached";
    if (asOf < clock.clock.startedAt) return "NotStarted";
    const elapsedPercent = this.targetElapsedMinutes(snapshot, clock, asOf, calendar) / clock.targetMinutes * 100;
    if (elapsedPercent >= 100) return "Breached";
    if (elapsedPercent >= snapshot.projection!.policy.riskPercent) return "AtRisk";
    return "OnTrack";
  }

  private unconfiguredTargetReadModels(
    snapshot: ITicketSlaSnapshot,
  ): readonly ITicketSlaTargetReadModel[] {
    if (!snapshot.projection) return [];
    return TICKET_SLA_TARGETS.reduce<ITicketSlaTargetReadModel[]>((items, target) => {
      const clock = snapshot.projection?.clocks[target];
      if (!clock) return items;
      items.push({
        target,
        targetMinutes: clock.targetMinutes,
        dueAt: clock.dueAt,
        remainingMinutes: clock.targetMinutes,
        state: "NotConfigured",
        actualAt: this.actualAt(snapshot, target),
      });
      return items;
    }, []);
  }

  private isMissingBusinessCalendar(
    snapshot: ITicketSlaSnapshot,
    calendar: ISlaProjectionCalendar | undefined,
  ): boolean {
    return snapshot.projection?.calendarType === "BusinessHours" &&
      (!calendar || calendar.kind !== "BusinessHours");
  }

  private overallState(
    snapshot: ITicketSlaSnapshot,
    targets: readonly ITicketSlaTargetReadModel[],
    asOf: Date,
  ): TicketSlaLifecycleState {
    if (!snapshot.projection) return "NotConfigured";
    if (snapshot.actuals.resolvedAt || snapshot.actuals.cancelledAt || snapshot.actuals.closedAt) {
      const resolution = targets.find((target) => target.target === "resolution");
      return resolution?.state === "Breached" ? "Breached" : "Met";
    }
    // The ticket-level SLA status follows the final resolution deadline.
    // Response/onsite/workaround are milestone clocks used by warning and
    // escalation events; a breached milestone must not make the ticket's
    // overall status look expired while ResolutionDueAt is still valid.
    const resolution = targets.find((target) => target.target === "resolution");
    if (resolution) return resolution.state;
    if (asOf < snapshot.projection.startedAt) return "NotStarted";
    return "OnTrack";
  }

  private remainingMinutes(
    snapshot: ITicketSlaSnapshot,
    clock: ITicketSlaTargetClock,
    asOf: Date,
    actualAt: Date | undefined,
    calendar?: ISlaProjectionCalendar,
  ): number {
    const elapsed = this.targetElapsedMinutes(snapshot, clock, actualAt || asOf, calendar);
    return clock.targetMinutes - elapsed;
  }

  private targetElapsedMinutes(
    snapshot: ITicketSlaSnapshot,
    clock: ITicketSlaTargetClock,
    endAt: Date,
    calendar?: ISlaProjectionCalendar,
  ): number {
    const effectiveEndAt = clock.clock.pausedAt && clock.clock.pausedAt < endAt
      ? clock.clock.pausedAt
      : endAt;
    const grossMinutes = this.elapsedMinutes(snapshot, effectiveEndAt, calendar, clock.clock.startedAt);
    return Math.max(0, grossMinutes - clock.clock.pausedMinutes);
  }

  private elapsedMinutes(
    snapshot: ITicketSlaSnapshot,
    endAt: Date,
    calendar?: ISlaProjectionCalendar,
    startedAt = snapshot.projection?.startedAt || snapshot.createdAt,
  ): number {
    if (endAt <= startedAt) return 0;
    if (snapshot.projection?.calendarType === "BusinessHours") {
      if (!calendar || calendar.kind !== "BusinessHours") {
        throw new Error("Vòng đời SLA theo lịch tính SLA cần có lịch đã được lưu trong bản chụp.");
      }
      return Math.max(0, calendar.getWorkingMinutesBetween(startedAt, endAt));
    }
    return Math.max(0, Math.floor((endAt.getTime() - startedAt.getTime()) / MINUTE_IN_MILLISECONDS));
  }

  private actualAt(snapshot: ITicketSlaSnapshot, target: TicketSlaTarget): Date | undefined {
    if (target === "response") return snapshot.actuals.firstResponseAt;
    if (target === "onsite") return snapshot.actuals.onsiteAt;
    if (target === "workaround") return snapshot.actuals.workaroundAt;
    if (target === "resolution") return snapshot.actuals.resolvedAt;
    return undefined;
  }

  private requireCalendar(
    type: ISlaPolicy["calendarType"],
    calendar: ISlaProjectionCalendar | undefined,
    suppliedCalendarId: number | undefined,
    requiredCalendarId: number | undefined,
  ): ISlaProjectionCalendar {
    if (type === "AlwaysOn") return { kind: "AlwaysOn" };
    if (!calendar || calendar.kind !== "BusinessHours") {
      throw new Error("SLA đã phát hành theo lịch tính SLA cần có lịch tính SLA.");
    }
    if (!requiredCalendarId || suppliedCalendarId !== requiredCalendarId) {
      throw new Error("Lịch tính SLA không khớp với chính sách SLA đã được xác định.");
    }
    return calendar;
  }

  private toProjectionPolicy(
    projectId: number,
    severity: TicketSeverity,
    policy: IStartTicketSlaInput["policies"][number],
    warningPercent: number,
    riskPercent: number,
  ): ISlaPolicy {
    if (warningPercent <= 0 || warningPercent >= riskPercent || riskPercent >= 100) {
      throw new Error("Ngưỡng SLA phải thỏa điều kiện 0 < cảnh báo < rủi ro < 100.");
    }
    return {
      id: policy.id,
      code: policy.code,
      supportProjectId: projectId,
      severity,
      calendarType: policy.calendarType,
      businessCalendarId: policy.businessCalendarId,
      responseMinutes: policy.responseMinutes,
      onsiteMinutes: policy.onsiteMinutes,
      workaroundMinutes: policy.workaroundMinutes,
      resolutionMinutes: policy.resolutionMinutes,
      warningPercent,
      riskPercent,
      revisionLabel: policy.revisionLabel,
      version: policy.version,
      isActive: true,
    };
  }

  private event(
    snapshot: ITicketSlaSnapshot,
    type: TicketSlaEventType,
    occurredAt: Date,
    actor: string,
    target?: TicketSlaTarget,
  ): ITicketSlaEvent {
    return {
      eventKey: [
        snapshot.ticketId,
        type,
        target || "ticket",
        snapshot.projection?.policy.revisionLabel ||
          snapshot.projection?.policy.version ||
          0,
        ...(snapshot.projection && snapshot.projection.startedAt.getTime() !== snapshot.createdAt.getTime()
          ? [snapshot.projection.startedAt.toISOString()] : []),
      ].join(":"),
      ticketSlaId: snapshot.id,
      ticketId: snapshot.ticketId,
      ticketCode: snapshot.ticketCode,
      projectId: snapshot.projectId,
      type,
      occurredAt,
      actor,
      target,
      state: snapshot.state,
    };
  }

  private hasEvent(
    aggregate: ITicketSlaAggregate,
    type: TicketSlaEventType,
  ): boolean {
    return aggregate.events.some((event) => event.type === type &&
      (!aggregate.snapshot.projection || event.occurredAt >= aggregate.snapshot.projection.startedAt));
  }

  private eventOccurredAt(
    aggregate: ITicketSlaAggregate,
    type: TicketSlaEventType,
  ): Date | undefined {
    return aggregate.events.find((event) => event.type === type &&
      (!aggregate.snapshot.projection || event.occurredAt >= aggregate.snapshot.projection.startedAt))?.occurredAt;
  }

  private latestTimestamp(left: Date, right: Date): Date {
    return left.getTime() >= right.getTime() ? left : right;
  }

  private append(
    aggregate: ITicketSlaAggregate,
    snapshot: ITicketSlaSnapshot,
    event: ITicketSlaEvent,
  ): ITicketSlaAggregate {
    if (aggregate.events.some((item) => item.eventKey === event.eventKey)) {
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
      policyRevisionLabel: snapshot.projection?.policy.revisionLabel,
      policyVersion: snapshot.projection?.policy.version,
      pauseReason: snapshot.projection?.pauseReason || null,
      activePause: snapshot.activePause || null,
      pauseHistory: snapshot.pauseHistory,
      actuals: snapshot.actuals,
      startedAt: snapshot.projection?.startedAt.toISOString(),
      dueAt: Object.keys(snapshot.projection?.clocks || {}).reduce<Record<string, string>>((result, key) => {
        const clock = snapshot.projection?.clocks[key as keyof NonNullable<ITicketSlaSnapshot["projection"]>["clocks"]];
        if (clock) result[key] = clock.dueAt.toISOString();
        return result;
      }, {}),
    });
  }
}
