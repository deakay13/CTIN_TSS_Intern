import type { SlaState } from "@features/supportCore";

import type {
  ISlaClock,
  ISlaDeadlineInput,
  ISlaStateInput,
} from "../models/ISlaClock";

const MINUTE_IN_MILLISECONDS = 60 * 1000;

export default class SlaClockService {
  public calculateDeadline(input: ISlaDeadlineInput): Date {
    this.ensurePositiveMinutes(input.targetMinutes, "SLA target");
    if (input.calendar.kind === "BusinessHours") {
      return input.calendar.addWorkingMinutes(input.openedAt, input.targetMinutes);
    }

    return new Date(
      input.openedAt.getTime() + input.targetMinutes * MINUTE_IN_MILLISECONDS,
    );
  }

  public pause(clock: ISlaClock, pausedAt: Date): ISlaClock {
    if (clock.pausedAt) throw new Error("SLA clock is already paused.");
    if (pausedAt < clock.startedAt) throw new Error("SLA clock cannot pause before it starts.");

    return { ...clock, pausedAt };
  }

  public resume(clock: ISlaClock, resumedAt: Date): ISlaClock {
    if (!clock.pausedAt) throw new Error("SLA clock is not paused.");
    if (resumedAt < clock.pausedAt) throw new Error("SLA clock cannot resume before it pauses.");

    return {
      startedAt: clock.startedAt,
      pausedMinutes:
        clock.pausedMinutes +
        this.getMinutesBetween(clock.pausedAt, resumedAt),
    };
  }

  public getElapsedMinutes(clock: ISlaClock, asOf: Date): number {
    if (asOf < clock.startedAt) return 0;
    const ongoingPauseMinutes = clock.pausedAt
      ? this.getMinutesBetween(clock.pausedAt, asOf)
      : 0;

    return Math.max(
      0,
      this.getMinutesBetween(clock.startedAt, asOf) -
        clock.pausedMinutes -
        ongoingPauseMinutes,
    );
  }

  public getState(input: ISlaStateInput): SlaState {
    this.ensurePositiveMinutes(input.targetMinutes, "SLA target");
    this.ensureThresholds(input.warningPercent, input.riskPercent);
    const consumedPercent = (input.elapsedMinutes / input.targetMinutes) * 100;
    if (consumedPercent >= 100) return "Breached";
    if (consumedPercent >= input.riskPercent) return "AtRisk";
    if (consumedPercent >= input.warningPercent) return "Warning";
    return "OnTrack";
  }

  private getMinutesBetween(startAt: Date, endAt: Date): number {
    return Math.floor((endAt.getTime() - startAt.getTime()) / MINUTE_IN_MILLISECONDS);
  }

  private ensurePositiveMinutes(value: number, label: string): void {
    if (value <= 0) throw new Error(`${label} must be greater than zero.`);
  }

  private ensureThresholds(warningPercent: number, riskPercent: number): void {
    if (
      warningPercent < 0 ||
      riskPercent < warningPercent ||
      riskPercent >= 100
    ) {
      throw new Error("SLA warning and risk thresholds are invalid.");
    }
  }
}
