import type { SlaCalendarType } from "./ISlaPolicy";

export const TICKET_SLA_TARGETS = ["response", "onsite", "workaround", "resolution", "update"] as const;
export type TicketSlaTarget = (typeof TICKET_SLA_TARGETS)[number];

export const SLA_PAUSE_REASONS = ["PendingCustomer", "PendingVendor", "PendingChange"] as const;
export type SlaPauseReason = (typeof SLA_PAUSE_REASONS)[number];

export interface ISlaPolicyPin {
  id: number;
  code: string;
  /** Canonical SharePoint revision pinned when SLA starts. */
  revisionLabel?: string;
  /** @deprecated Compatibility projection derived from revisionLabel. */
  version: number;
  warningPercent: number;
  riskPercent: number;
}

export interface ISlaClockSnapshot {
  startedAt: Date;
  pausedAt?: Date;
  pausedMinutes: number;
}

export interface ITicketSlaTargetClock {
  target: TicketSlaTarget;
  targetMinutes: number;
  dueAt: Date;
  clock: ISlaClockSnapshot;
}

export interface ITicketSlaClocks {
  response?: ITicketSlaTargetClock;
  onsite?: ITicketSlaTargetClock;
  workaround?: ITicketSlaTargetClock;
  resolution?: ITicketSlaTargetClock;
  update?: ITicketSlaTargetClock;
}

export interface ITicketSla {
  policy: ISlaPolicyPin;
  calendarType: SlaCalendarType;
  startedAt: Date;
  pauseReason?: SlaPauseReason;
  clocks: ITicketSlaClocks;
}

export interface IAlwaysOnSlaProjectionCalendar {
  kind: "AlwaysOn";
}

export interface IBusinessHoursSlaProjectionCalendar {
  kind: "BusinessHours";
  addWorkingMinutes(startAt: Date, minutes: number): Date;
  getWorkingMinutesBetween(startAt: Date, endAt: Date): number;
}

export type ISlaProjectionCalendar =
  | IAlwaysOnSlaProjectionCalendar
  | IBusinessHoursSlaProjectionCalendar;
