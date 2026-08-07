import type { ISlaPolicy } from "../models/ISlaPolicy";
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
import { buildSlaCodeVersion } from "./SlaCodeVersionPolicy";

const MINUTE_IN_MILLISECONDS = 60 * 1000;
const STATE_PRIORITY: Readonly<Record<TicketSlaLifecycleState, number>> = {
  NotConfigured: 7,
  Breached: 6,
  AtRisk: 5,
  Warning: 4,
  OnTrack: 3,
  NotStarted: 2,
  Met: 1,
  Paused: 4,
};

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
      input.priority,
      input.ticketType,
      input.projectDefaultPolicyId,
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
        resolved.policy,
        input.warningPercent ?? 70,
        input.riskPercent ?? 90,
      ),
      input.openedAt,
      calendar,
    );
    const snapshot: ITicketSlaSnapshot = {
      ticketId: input.ticketId,
      ticketCode: input.ticketCode,
      policyId: resolved.policy.id,
      policyCode: resolved.policy.code,
      policyVersion: resolved.policy.version,
      slaCodeVersion: buildSlaCodeVersion(resolved.policy.code, resolved.policy.version),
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
    if (!aggregate.snapshot.projection || aggregate.snapshot.actuals.firstResponseAt) return aggregate;
    if (occurredAt < aggregate.snapshot.projection.startedAt) {
      throw new Error("Thời điểm phản hồi đầu tiên không được trước thời điểm SLA bắt đầu.");
    }
    const responseClock = aggregate.snapshot.projection.clocks.response;
    const minutes = responseClock
      ? this.targetElapsedMinutes(aggregate.snapshot, responseClock, occurredAt, calendar)
      : this.elapsedMinutes(aggregate.snapshot, occurredAt, calendar);
    const snapshot = {
      ...aggregate.snapshot,
      actuals: {
        ...aggregate.snapshot.actuals,
        firstResponseAt: occurredAt,
        responseMinutesActual: minutes,
      },
      updatedAt: occurredAt,
    };
    return this.append(aggregate, snapshot, this.event(snapshot, "FIRST_RESPONSE_RECORDED", occurredAt, actor, "response"));
  }

  public recordResolved(
    aggregate: ITicketSlaAggregate,
    occurredAt: Date,
    actor: string,
    calendar?: ISlaProjectionCalendar,
  ): ITicketSlaAggregate {
    if (!aggregate.snapshot.projection || aggregate.snapshot.actuals.resolvedAt) return aggregate;
    if (occurredAt < aggregate.snapshot.projection.startedAt) {
      throw new Error("Thời điểm xử lý không được trước thời điểm SLA bắt đầu.");
    }
    const dueAt = aggregate.snapshot.projection.clocks.resolution?.dueAt;
    const state: TicketSlaLifecycleState = !dueAt || occurredAt <= dueAt ? "Met" : "Breached";
    const snapshot: ITicketSlaSnapshot = {
      ...aggregate.snapshot,
      state,
      actuals: {
        ...aggregate.snapshot.actuals,
        resolvedAt: occurredAt,
        resolutionMinutesActual: aggregate.snapshot.projection.clocks.resolution
          ? this.targetElapsedMinutes(
            aggregate.snapshot,
            aggregate.snapshot.projection.clocks.resolution,
            occurredAt,
            calendar,
          )
          : this.elapsedMinutes(aggregate.snapshot, occurredAt, calendar),
      },
      updatedAt: occurredAt,
    };
    const resolved = this.append(aggregate, snapshot, this.event(snapshot, "TICKET_RESOLVED", occurredAt, actor, "resolution"));
    return this.append(
      resolved,
      snapshot,
      this.event(snapshot, state === "Met" ? "SLA_MET" : "SLA_BREACHED", occurredAt, actor, "resolution"),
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
    if (occurredAt < snapshot.projection.startedAt) {
      throw new Error(`Mốc ${milestone} không được trước thời điểm SLA bắt đầu.`);
    }
    const actuals = { ...snapshot.actuals };
    if (milestone === "Onsite") actuals.onsiteAt = occurredAt;
    if (milestone === "Workaround") actuals.workaroundAt = occurredAt;
    if (milestone === "Closed") actuals.closedAt = occurredAt;
    return this.append(
      aggregate,
      { ...snapshot, actuals, updatedAt: occurredAt },
      this.event({ ...snapshot, actuals, updatedAt: occurredAt }, eventType, occurredAt, actor, target),
    );
  }

  public evaluate(
    aggregate: ITicketSlaAggregate,
    asOf: Date,
    actor = "SLA Monitor",
    calendar?: ISlaProjectionCalendar,
  ): ITicketSlaAggregate {
    if (!aggregate.snapshot.projection || aggregate.snapshot.actuals.resolvedAt) return aggregate;
    const targets = this.targetReadModels(aggregate.snapshot, asOf, calendar);
    const state = targets.reduce<TicketSlaLifecycleState>(
      (worst, target) => STATE_PRIORITY[target.state] > STATE_PRIORITY[worst] ? target.state : worst,
      asOf < aggregate.snapshot.createdAt ? "NotStarted" : "OnTrack",
    );
    const snapshot = { ...aggregate.snapshot, state, updatedAt: asOf };
    if (state !== "Warning" && state !== "AtRisk" && state !== "Breached") {
      return { ...aggregate, snapshot };
    }
    const eventType: TicketSlaEventType =
      state === "Warning" ? "SLA_WARNING" : state === "AtRisk" ? "SLA_AT_RISK" : "SLA_BREACHED";
    const target = targets.find((item) => item.state === state)?.target;
    return this.append(aggregate, snapshot, this.event(snapshot, eventType, asOf, actor, target));
  }

  public toReadModel(
    aggregate: ITicketSlaAggregate,
    asOf: Date,
    calendar?: ISlaProjectionCalendar,
  ): ITicketSlaReadModel {
    const snapshot = aggregate.snapshot;
    return {
      ticketId: snapshot.ticketId,
      ticketCode: snapshot.ticketCode,
      policyCode: snapshot.projection?.policy.code,
      policyVersion: snapshot.projection?.policy.version,
      calendarName: snapshot.calendarSnapshot?.name,
      timeZone: snapshot.calendarSnapshot?.timeZone,
      state: snapshot.state,
      targets: this.targetReadModels(snapshot, asOf, calendar),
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
    if (snapshot.projection?.pauseReason) return "Paused";
    if (actualAt) return actualAt <= clock.dueAt ? "Met" : "Breached";
    if (asOf < clock.clock.startedAt) return "NotStarted";
    const elapsedPercent = this.targetElapsedMinutes(snapshot, clock, asOf, calendar) / clock.targetMinutes * 100;
    if (elapsedPercent >= 100) return "Breached";
    if (elapsedPercent >= snapshot.projection!.policy.riskPercent) return "AtRisk";
    if (elapsedPercent >= snapshot.projection!.policy.warningPercent) return "Warning";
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
        throw new Error("Vòng đời SLA theo giờ làm việc cần có lịch đã được ghim trong snapshot.");
      }
      return Math.max(0, calendar.getWorkingMinutesBetween(startedAt, endAt));
    }
    return Math.max(0, Math.floor((endAt.getTime() - startedAt.getTime()) / MINUTE_IN_MILLISECONDS));
  }

  private actualAt(snapshot: ITicketSlaSnapshot, target: TicketSlaTarget): Date | undefined {
    if (target === "response") return snapshot.actuals.firstResponseAt;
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
      throw new Error("SLA theo giờ làm việc đã phát hành cần có lịch tính SLA.");
    }
    if (!requiredCalendarId || suppliedCalendarId !== requiredCalendarId) {
      throw new Error("Lịch làm việc không khớp với policy SLA đã phân giải.");
    }
    return calendar;
  }

  private toProjectionPolicy(
    projectId: number,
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
      severity: policy.severity,
      calendarType: policy.calendarType,
      businessCalendarId: policy.businessCalendarId,
      responseMinutes: policy.responseMinutes,
      onsiteMinutes: policy.onsiteMinutes,
      workaroundMinutes: policy.workaroundMinutes,
      resolutionMinutes: policy.resolutionMinutes,
      updateMinutes: policy.updateMinutes,
      warningPercent,
      riskPercent,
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
      eventKey: [snapshot.ticketId, type, target || "ticket", snapshot.projection?.policy.version || 0].join(":"),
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
      policyVersion: snapshot.projection?.policy.version,
      pauseReason: snapshot.projection?.pauseReason || null,
      activePause: snapshot.activePause || null,
      pauseHistory: snapshot.pauseHistory,
      actuals: snapshot.actuals,
      dueAt: Object.keys(snapshot.projection?.clocks || {}).reduce<Record<string, string>>((result, key) => {
        const clock = snapshot.projection?.clocks[key as keyof NonNullable<ITicketSlaSnapshot["projection"]>["clocks"]];
        if (clock) result[key] = clock.dueAt.toISOString();
        return result;
      }, {}),
    });
  }
}
