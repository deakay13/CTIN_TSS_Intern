import type { TicketSeverity } from "@features/supportCore";

export const SLA_CALENDAR_TYPES = ["AlwaysOn", "BusinessHours"] as const;
export type SlaCalendarType = (typeof SLA_CALENDAR_TYPES)[number];

export interface ISlaPolicy {
  id: number;
  code: string;
  supportProjectId: number;
  severityId?: number;
  severity: TicketSeverity;
  severityLevel?: string;
  calendarType: SlaCalendarType;
  businessCalendarId?: number;
  responseMinutes: number;
  onsiteMinutes?: number;
  workaroundMinutes?: number;
  resolutionMinutes?: number;
  updateMinutes?: number;
  warningPercent: number;
  riskPercent: number;
  /** Canonical SharePoint revision when the policy comes from an item version. */
  revisionLabel?: string;
  /** @deprecated Compatibility projection derived from revisionLabel. */
  version: number;
  isActive: boolean;
  /** Resolution metadata from the Project + Severity mapping. */
  priority?: number;
  effectiveFrom?: string;
  effectiveTo?: string;
}

export type ISlaPolicyDefinition = Omit<ISlaPolicy, "id" | "version" | "isActive">;
