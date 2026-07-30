import type { ISlaPolicy } from "../models/ISlaPolicy";

import {
  SLA_PAUSE_REASONS,
  TICKET_SLA_TARGETS,
  type ISlaClockSnapshot,
  type ISlaProjectionCalendar,
  type ITicketSla,
  type ITicketSlaClocks,
  type ITicketSlaTargetClock,
  type SlaPauseReason,
  type TicketSlaTarget,
} from "../models/ITicketSla";

const MINUTE_IN_MILLISECONDS = 60 * 1000;

const POLICY_TARGET_FIELDS: Readonly<Record<TicketSlaTarget, keyof ISlaPolicy>> = {
  response: "responseMinutes",
  onsite: "onsiteMinutes",
  workaround: "workaroundMinutes",
  resolution: "resolutionMinutes",
  update: "updateMinutes",
};

export default class TicketSlaProjectionService {
  public start(
    policy: ISlaPolicy,
    openedAt: Date,
    calendar: ISlaProjectionCalendar,
  ): ITicketSla {
    if (!policy.isActive) throw new Error("An active SLA policy is required.");
    if (policy.calendarType !== calendar.kind) throw new Error("SLA policy and calendar types must match.");

    return {
      policy: {
        id: policy.id,
        code: policy.code,
        version: policy.version,
        warningPercent: policy.warningPercent,
        riskPercent: policy.riskPercent,
      },
      calendarType: policy.calendarType,
      startedAt: openedAt,
      clocks: this.createClocks(policy, openedAt, calendar),
    };
  }

  public pause(projection: ITicketSla, reason: SlaPauseReason, pausedAt: Date): ITicketSla {
    if (SLA_PAUSE_REASONS.indexOf(reason) < 0) throw new Error("Ticket status cannot pause SLA clocks.");
    if (projection.pauseReason) throw new Error("Ticket SLA is already paused.");

    return {
      ...projection,
      pauseReason: reason,
      clocks: this.mapClocks(projection.clocks, (target) => ({
        ...target,
        clock: this.pauseClock(target.clock, pausedAt),
      })),
    };
  }

  public resume(
    projection: ITicketSla,
    resumedAt: Date,
    calendar?: ISlaProjectionCalendar,
  ): ITicketSla {
    if (!projection.pauseReason) throw new Error("Ticket SLA is not paused.");

    return {
      ...projection,
      pauseReason: undefined,
      clocks: this.mapClocks(projection.clocks, (target) => {
        const pausedAt = target.clock.pausedAt;
        if (!pausedAt) throw new Error("Ticket SLA target is not paused.");
        const pausedMinutes = this.getPausedMinutes(projection.calendarType, pausedAt, resumedAt, calendar);
        if (pausedMinutes < 0) throw new Error("Ticket SLA cannot resume before it pauses.");
        return {
          ...target,
          dueAt: this.compensateDeadline(target.dueAt, pausedMinutes, projection.calendarType, calendar),
          clock: {
            startedAt: target.clock.startedAt,
            pausedMinutes: target.clock.pausedMinutes + pausedMinutes,
          },
        };
      }),
    };
  }

  private createClocks(
    policy: ISlaPolicy,
    openedAt: Date,
    calendar: ISlaProjectionCalendar,
  ): ITicketSlaClocks {
    return TICKET_SLA_TARGETS.reduce<ITicketSlaClocks>((clocks, target) => {
      const targetMinutes = policy[POLICY_TARGET_FIELDS[target]];
      if (typeof targetMinutes === "number" && targetMinutes > 0) {
        clocks[target] = this.createTarget(target, targetMinutes, openedAt, calendar);
      }
      return clocks;
    }, {});
  }

  private createTarget(
    target: TicketSlaTarget,
    targetMinutes: number,
    openedAt: Date,
    calendar: ISlaProjectionCalendar,
  ): ITicketSlaTargetClock {
    return {
      target,
      targetMinutes,
      dueAt: this.calculateDeadline(openedAt, targetMinutes, calendar),
      clock: { startedAt: openedAt, pausedMinutes: 0 },
    };
  }

  private calculateDeadline(
    openedAt: Date,
    targetMinutes: number,
    calendar: ISlaProjectionCalendar,
  ): Date {
    if (calendar.kind === "BusinessHours") return calendar.addWorkingMinutes(openedAt, targetMinutes);
    return new Date(openedAt.getTime() + targetMinutes * MINUTE_IN_MILLISECONDS);
  }

  private pauseClock(clock: ISlaClockSnapshot, pausedAt: Date): ISlaClockSnapshot {
    if (clock.pausedAt) throw new Error("Ticket SLA target is already paused.");
    if (pausedAt < clock.startedAt) throw new Error("Ticket SLA cannot pause before it starts.");
    return { ...clock, pausedAt };
  }

  private mapClocks(
    clocks: ITicketSlaClocks,
    map: (target: ITicketSlaTargetClock) => ITicketSlaTargetClock,
  ): ITicketSlaClocks {
    return TICKET_SLA_TARGETS.reduce<ITicketSlaClocks>((result, target) => {
      const current = clocks[target];
      if (current) result[target] = map(current);
      return result;
    }, {});
  }

  private getPausedMinutes(
    calendarType: ITicketSla["calendarType"],
    startAt: Date,
    endAt: Date,
    calendar?: ISlaProjectionCalendar,
  ): number {
    if (calendarType === "BusinessHours") {
      if (!calendar || calendar.kind !== "BusinessHours") {
        throw new Error("Business-hours SLA resume requires its business calendar.");
      }
      return calendar.getWorkingMinutesBetween(startAt, endAt);
    }
    return Math.floor((endAt.getTime() - startAt.getTime()) / MINUTE_IN_MILLISECONDS);
  }

  private compensateDeadline(
    dueAt: Date,
    pausedMinutes: number,
    calendarType: ITicketSla["calendarType"],
    calendar?: ISlaProjectionCalendar,
  ): Date {
    if (calendarType === "BusinessHours") {
      if (!calendar || calendar.kind !== "BusinessHours") {
        throw new Error("Business-hours SLA compensation requires its business calendar.");
      }
      return calendar.addWorkingMinutes(dueAt, pausedMinutes);
    }
    return new Date(dueAt.getTime() + pausedMinutes * MINUTE_IN_MILLISECONDS);
  }
}
