export interface ISlaClock {
  startedAt: Date;
  pausedAt?: Date;
  pausedMinutes: number;
}

export interface IAlwaysOnSlaCalendar {
  kind: "AlwaysOn";
}

export interface IBusinessHoursSlaCalendar {
  kind: "BusinessHours";
  addWorkingMinutes(startAt: Date, minutes: number): Date;
}

export type ISlaCalendar = IAlwaysOnSlaCalendar | IBusinessHoursSlaCalendar;

export interface ISlaDeadlineInput {
  openedAt: Date;
  targetMinutes: number;
  calendar: ISlaCalendar;
}

export interface ISlaStateInput {
  elapsedMinutes: number;
  targetMinutes: number;
  warningPercent: number;
  riskPercent: number;
}
