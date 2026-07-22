import type { TicketSeverity } from "@features/supportCore";

export const SLA_CALENDAR_TYPES = ["AlwaysOn", "BusinessHours"] as const;
export type SlaCalendarType = (typeof SLA_CALENDAR_TYPES)[number];

export interface ISlaPolicy {
  id: number;
  code: string;
  supportProjectId: number;
  severity: TicketSeverity;
  calendarType: SlaCalendarType;
  businessCalendarId?: number;
  responseMinutes: number;
  onsiteMinutes?: number;
  workaroundMinutes?: number;
  resolutionMinutes?: number;
  updateMinutes?: number;
  warningPercent: number;
  riskPercent: number;
  version: number;
  isActive: boolean;
}

export type ISlaPolicyDefinition = Omit<ISlaPolicy, "id" | "version" | "isActive">;
