export const SUPPORT_REGIONS = ["North", "Central", "South"] as const;
export type SupportRegion = (typeof SUPPORT_REGIONS)[number];

export const REGION_DISPLAY_NAMES: Record<string, string> = {
  North: "Miền Bắc",
  Central: "Miền Trung",
  South: "Miền Nam",
  "Miền Bắc": "Miền Bắc",
  "Miền Trung": "Miền Trung",
  "Miền Nam": "Miền Nam",
  "Toàn quốc": "Toàn quốc",
};

export function formatRegionDisplay(region?: string | null): string {
  if (!region) return "Miền Bắc";
  const trimmed = String(region).trim();
  return REGION_DISPLAY_NAMES[trimmed] || trimmed;
}

export const SUPPORT_LEVELS = ["L1", "L2", "L3"] as const;
export type SupportLevel = (typeof SUPPORT_LEVELS)[number];

export const SUPPORT_ROLES = [
  "Dispatcher",
  "L1",
  "L2",
  "L3",
  "RegionalLead",
  "OperationsManager",
  "ExecutiveReader",
] as const;
export type SupportRole = (typeof SUPPORT_ROLES)[number];

export const TICKET_SOURCES = [
  "Portal",
  "Email",
  "Hotline",
  "Phone",
  "Teams",
  "Zalo",
  "Chat",
] as const;
export type TicketSource = (typeof TICKET_SOURCES)[number];

export const TICKET_SEVERITIES = ["Low", "Medium", "High", "Major", "Critical"] as const;
export type TicketSeverity = (typeof TICKET_SEVERITIES)[number];

export const TICKET_STATUSES = [
  "New",
  "Triaged",
  "Assigned",
  "InProgress",
  "PendingCustomer",
  "PendingVendor",
  "PendingChange",
  "Resolved",
  "Closed",
  "Cancelled",
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const SLA_STATES = ["OnTrack", "Warning", "AtRisk", "Breached", "Paused"] as const;
export type SlaState = (typeof SLA_STATES)[number];

export const TICKET_EVENT_TYPES = [
  "Created",
  "Triaged",
  "Assigned",
  "StatusChanged",
  "SlaUpdated",
  "Escalated",
  "CustomerUpdated",
  "VendorUpdated",
  "RmaUpdated",
  "Resolved",
  "Closed",
  "Cancelled",
] as const;
export type TicketEventType = (typeof TICKET_EVENT_TYPES)[number];

export function isTicketStatus(value: unknown): value is TicketStatus {
  return typeof value === "string" && TICKET_STATUSES.indexOf(value as TicketStatus) !== -1;
}
