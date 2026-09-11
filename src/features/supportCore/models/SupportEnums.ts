export const SUPPORT_REGIONS = ["All", "North", "Central", "South"] as const;
export type SupportRegion = (typeof SUPPORT_REGIONS)[number];

export const REGION_DISPLAY_NAMES: Record<string, string> = {
  North: "Miền Bắc",
  Central: "Miền Trung",
  South: "Miền Nam",
  All: "Toàn quốc",
  "Miền Bắc": "Miền Bắc",
  "Miền Trung": "Miền Trung",
  "Miền Nam": "Miền Nam",
  "Bắc": "Miền Bắc",
  "Trung": "Miền Trung",
  "Nam": "Miền Nam",
  "Toàn quốc": "Toàn quốc",
  "Toàn Quốc": "Toàn quốc",
};

export function formatRegionDisplay(region?: string | null): string {
  if (!region) return "Miền Bắc";
  const trimmed = String(region).trim();
  return REGION_DISPLAY_NAMES[trimmed] || trimmed;
}

export function normalizeRegionCode(region?: string | null): string {
  if (!region) return "";
  const s = String(region).trim().toLowerCase();

  if (!s || s === "all" || s === "tất cả khu vực" || s === "tất cả" || s === "tất cả các khu vực") {
    return "ALL";
  }

  if (s.includes("toàn quốc") || s.includes("toan quoc") || s.includes("nationwide")) {
    return "NATIONWIDE";
  }

  if (s.includes("bắc") || s.includes("bac") || s === "north" || s === "mb") {
    return "NORTH";
  }

  if (s.includes("trung") || s === "central" || s === "mt") {
    return "CENTRAL";
  }

  if (s.includes("nam") || s === "south" || s === "mn") {
    return "SOUTH";
  }

  return s;
}

export function isRegionMatch(dataRegion?: string | null, filterRegion?: string | null): boolean {
  if (!filterRegion || filterRegion.trim() === "" || filterRegion === "all" || filterRegion === "ALL") {
    return true;
  }

  const normFilter = normalizeRegionCode(filterRegion);
  const normData = normalizeRegionCode(dataRegion);

  if (normFilter === "ALL") return true;

  // Items with Nationwide, ALL, or unassigned scope apply to all specific region filters
  if (normData === "NATIONWIDE" || normData === "ALL" || !normData) {
    return true;
  }

  // Filtering by "Toàn quốc" specifically matches items with Nationwide scope or unassigned
  if (normFilter === "NATIONWIDE") {
    return normData === "NATIONWIDE" || !normData || normData === "ALL";
  }

  if (normFilter === normData) {
    return true;
  }

  const cleanFilter = String(filterRegion).trim().toLowerCase();
  const cleanData = String(dataRegion || "").trim().toLowerCase();

  if (cleanData && cleanFilter && (cleanData.includes(cleanFilter) || cleanFilter.includes(cleanData))) {
    return true;
  }

  return false;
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
  "Telegram",
] as const;
export type TicketSource = (typeof TICKET_SOURCES)[number];

export const TICKET_CREATE_SOURCES = [
  "Email",
  "Hotline",
] as const;
export type TicketCreateSource = (typeof TICKET_CREATE_SOURCES)[number];

export const TICKET_SEVERITIES = [
  "Low",
  "Medium",
  "High",
  "Major",
  "Critical",
  "Normal",
  "ASK A QUESTION",
  "Warranty-Critical-A",
  "Warranty-Critical-B-6h",
  "Warranty-Critical-C-24h",
  "Warranty-Critical-D-48h",
  "Warranty-High- A- 4h",
  "Warranty-High-B-24h",
  "Warranty-High-C,D",
  "Warranty-Low-A, B",
  "Warranty-Low-C,D",
  "HTKT",
  "Warranty",
] as const;
export type TicketSeverity = (typeof TICKET_SEVERITIES)[number];

export const TICKET_SEVERITY_DISPLAY_NAMES: Record<string, string> = {
  Low: "Thấp",
  Medium: "Trung bình",
  High: "Cao",
  Major: "Cao",
  Critical: "Nghiêm trọng",
  Normal: "Trung bình",
  "SVRT-01": "Thấp",
  "SVRT-02": "Trung bình",
  "SVRT-03": "Cao",
  "SVRT-04": "Nghiêm trọng",
  "ASK A QUESTION": "Đặt câu hỏi",
  "Warranty-Critical-A": "Bảo hành - Nghiêm trọng A",
  "Warranty-Critical-B-6h": "Bảo hành - Nghiêm trọng B (6h)",
  "Warranty-Critical-C-24h": "Bảo hành - Nghiêm trọng C (24h)",
  "Warranty-Critical-D-48h": "Bảo hành - Nghiêm trọng D (48h)",
  "Warranty-High- A- 4h": "Bảo hành - Cao A (4h)",
  "Warranty-High-B-24h": "Bảo hành - Cao B (24h)",
  "Warranty-High-C,D": "Bảo hành - Cao C, D",
  "Warranty-Low-A, B": "Bảo hành - Thấp A, B",
  "Warranty-Low-C,D": "Bảo hành - Thấp C, D",
  Warranty: "Bảo hành",
};

export function formatTicketSeverityDisplay(severity?: string | null): string {
  if (!severity) return "";
  const trimmed = String(severity).trim();
  return TICKET_SEVERITY_DISPLAY_NAMES[trimmed] || trimmed;
}

export const TICKET_TYPE_KEYS = {
  incident: "Incident",
  software: "Software",
  serviceRequest: "Service Request",
} as const;

const SERIAL_OPTIONAL_TICKET_TYPES = [
  TICKET_TYPE_KEYS.software,
  TICKET_TYPE_KEYS.serviceRequest,
] as const;

const INVALID_SERIAL_PLACEHOLDERS = ["N/A", "NA", "UNKNOWN", "TEST"] as const;

export const TICKET_TYPE_DISPLAY_NAMES: Record<string, string> = {
  [TICKET_TYPE_KEYS.incident]: "Sự cố",
  [TICKET_TYPE_KEYS.software]: "Phần mềm",
  [TICKET_TYPE_KEYS.serviceRequest]: "Dịch vụ",
  // Historical display alias only. New TicketType values must use the
  // canonical SharePoint choice "Service Request".
  ServiceRequest: "Dịch vụ",
};

export function formatTicketTypeDisplay(ticketType?: string | null): string {
  if (!ticketType) return "";
  const trimmed = String(ticketType).trim();
  return TICKET_TYPE_DISPLAY_NAMES[trimmed] || trimmed;
}

export function ticketTypeAllowsMissingSerial(ticketType?: string | null): boolean {
  const normalized = String(ticketType || "").trim();
  return SERIAL_OPTIONAL_TICKET_TYPES.indexOf(normalized as (typeof SERIAL_OPTIONAL_TICKET_TYPES)[number]) !== -1;
}

/** RMA is supported only for canonical Incident tickets; missing or unknown values fail closed. */
export function ticketTypeAllowsRma(ticketType?: string | null): boolean {
  return String(ticketType || "").trim() === TICKET_TYPE_KEYS.incident;
}

export function isInvalidTicketSerial(serialNumber?: string | null): boolean {
  const normalized = String(serialNumber || "").trim().toUpperCase();
  return INVALID_SERIAL_PLACEHOLDERS.indexOf(normalized as (typeof INVALID_SERIAL_PLACEHOLDERS)[number]) !== -1;
}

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

export const SLA_STATES = ["NotStarted", "OnTrack", "AtRisk", "Breached", "Met"] as const;
export type SlaState = (typeof SLA_STATES)[number];

const SLA_STATE_DISPLAY_NAMES: Readonly<Record<string, string>> = {
  NotStarted: "Chưa bắt đầu",
  "Not Started": "Chưa bắt đầu",
  OnTrack: "Đang đúng hạn",
  "On Track": "Đang đúng hạn",
  AtRisk: "Có nguy cơ quá hạn",
  "At Risk": "Có nguy cơ quá hạn",
  Breached: "Đã quá hạn",
  Met: "Đạt SLA",
  NotConfigured: "Chưa cấu hình",
  "Not Configured": "Chưa cấu hình",
};

/** Converts internal and SharePoint SLA state codes into the standard Vietnamese UI label. */
export function formatSlaStateDisplay(state?: string | null): string {
  if (!state) return "";
  const trimmed = String(state).trim();
  return SLA_STATE_DISPLAY_NAMES[trimmed] || trimmed;
}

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
