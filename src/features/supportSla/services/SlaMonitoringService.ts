import type { SlaState } from "@features/supportCore";
import type { ITicket } from "@features/tickets";

import type { ISlaAlert } from "../models/ISlaAlert";
import {
  TICKET_SLA_TARGETS,
  type ISlaProjectionCalendar,
  type ITicketSlaTargetClock,
  type TicketSlaTarget,
} from "../models/ITicketSla";

const MINUTE_IN_MILLISECONDS = 60 * 1000;
const TERMINAL_STATUSES = ["Resolved", "Closed", "Cancelled"] as const;

export interface ISlaTargetMonitoringResult {
  target: TicketSlaTarget;
  state: SlaState;
  elapsedMinutes: number;
  elapsedPercent: number;
}

export interface ISlaMonitoringResult {
  targets: readonly ISlaTargetMonitoringResult[];
  alerts: readonly ISlaAlert[];
}

const isAlertState = (
  state: SlaState,
): state is Extract<SlaState, "AtRisk" | "Breached"> =>
  state === "AtRisk" || state === "Breached";

export default class SlaMonitoringService {
  public evaluate(
    ticket: ITicket,
    asOf: Date,
    calendar?: ISlaProjectionCalendar,
  ): ISlaMonitoringResult {
    if (!ticket.sla || TERMINAL_STATUSES.indexOf(ticket.status as typeof TERMINAL_STATUSES[number]) >= 0) {
      return { targets: [], alerts: [] };
    }

    const targets = TICKET_SLA_TARGETS
      .map((target) => ticket.sla?.clocks[target])
      .filter((clock): clock is ITicketSlaTargetClock => !!clock)
      .map((clock) => this.evaluateTarget(ticket.sla!, clock, asOf, calendar));

    return {
      targets,
      alerts: targets.reduce<ISlaAlert[]>((alerts, target) => {
        const persistedClock = ticket.sla!.clocks[target.target];
        const isPaused = Boolean(ticket.sla!.pauseReason || persistedClock?.clock.pausedAt);
        if (isAlertState(target.state) && !isPaused) {
          alerts.push({
            key: [
              ticket.id,
              target.target,
              target.state,
              ticket.sla!.policy.revisionLabel || ticket.sla!.policy.version,
            ].join(":"),
            ticketId: ticket.id,
            target: target.target,
            state: target.state,
            policyRevisionLabel: ticket.sla!.policy.revisionLabel,
            policyVersion: ticket.sla!.policy.version,
            occurredAt: asOf,
          });
        }
        return alerts;
      }, []),
    };
  }

  private evaluateTarget(
    ticketSla: NonNullable<ITicket["sla"]>,
    target: ITicketSlaTargetClock,
    asOf: Date,
    calendar?: ISlaProjectionCalendar,
  ): ISlaTargetMonitoringResult {
    if (target.clock.pausedAt || ticketSla.pauseReason) {
      const elapsedMinutes = this.getElapsedMinutes(ticketSla, target, asOf, calendar);
      return {
        target: target.target,
        state: asOf < target.clock.startedAt
          ? "NotStarted"
          : this.getState((elapsedMinutes / target.targetMinutes) * 100, target, ticketSla),
        elapsedMinutes,
        elapsedPercent: (elapsedMinutes / target.targetMinutes) * 100,
      };
    }

    const elapsedMinutes = this.getElapsedMinutes(ticketSla, target, asOf, calendar);
    const elapsedPercent = (elapsedMinutes / target.targetMinutes) * 100;
    if (asOf < target.clock.startedAt) {
      return { target: target.target, state: "NotStarted", elapsedMinutes, elapsedPercent };
    }
    const state = this.getState(elapsedPercent, target, ticketSla);
    return { target: target.target, state, elapsedMinutes, elapsedPercent };
  }

  private getElapsedMinutes(
    ticketSla: NonNullable<ITicket["sla"]>,
    target: ITicketSlaTargetClock,
    asOf: Date,
    calendar?: ISlaProjectionCalendar,
  ): number {
    if (asOf <= target.clock.startedAt) return 0;
    const clockEndAt = target.clock.pausedAt || asOf;
    const grossElapsedMinutes = ticketSla.calendarType === "BusinessHours"
      ? this.getBusinessElapsedMinutes(target.clock.startedAt, clockEndAt, calendar)
      : Math.floor((clockEndAt.getTime() - target.clock.startedAt.getTime()) / MINUTE_IN_MILLISECONDS);
    return Math.max(
      0,
      grossElapsedMinutes - target.clock.pausedMinutes,
    );
  }

  private getBusinessElapsedMinutes(
    startAt: Date,
    endAt: Date,
    calendar?: ISlaProjectionCalendar,
  ): number {
    if (!calendar || calendar.kind !== "BusinessHours") {
      throw new Error("Business-hours SLA monitoring requires its business calendar.");
    }
    return calendar.getWorkingMinutesBetween(startAt, endAt);
  }

  private getState(
    elapsedPercent: number,
    _target: ITicketSlaTargetClock,
    ticketSla: NonNullable<ITicket["sla"]>,
  ): SlaState {
    if (elapsedPercent >= 100) return "Breached";
    if (elapsedPercent >= this.getRiskPercent(ticketSla)) return "AtRisk";
    return "OnTrack";
  }

  private getRiskPercent(ticketSla: NonNullable<ITicket["sla"]>): number {
    return ticketSla.policy.riskPercent;
  }
}
