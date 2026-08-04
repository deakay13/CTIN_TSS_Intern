import type { ReportTicketStatus } from "../domain/models/ReportFacts";

const SHAREPOINT_TO_DOMAIN_STATUS: Readonly<Record<string, ReportTicketStatus>> = {
  New: "New",
  "To Do": "New",
  ToDo: "New",
  Open: "New",
  Triage: "Triage",
  Assigned: "Assigned",
  InProgress: "In Progress",
  "In Progress": "In Progress",
  "In-Progress": "In Progress",
  Doing: "In Progress",
  Waiting: "Waiting",
  Pending: "Waiting",
  "On Hold": "Waiting",
  OnHold: "Waiting",
  PendingCustomer: "Waiting",
  PendingVendor: "Waiting",
  PendingChange: "Waiting",
  Resolved: "Resolved",
  PendingApproval: "Pending Approval",
  "Pending Approval": "Pending Approval",
  Closed: "Closed",
  Done: "Closed",
  Completed: "Closed",
  Cancelled: "Cancelled",
  Canceled: "Cancelled",
  "Soft Deleted": "Soft Deleted",
  SoftDeleted: "Soft Deleted",
};

const VALID_DOMAIN_STATUSES: readonly ReportTicketStatus[] = [
  "New",
  "Triage",
  "Assigned",
  "In Progress",
  "Waiting",
  "Resolved",
  "Pending Approval",
  "Closed",
  "Cancelled",
  "Soft Deleted",
];

const DOMAIN_TO_SHAREPOINT_STATUS: Readonly<Partial<Record<ReportTicketStatus, string>>> = {
  New: "New",
  Triage: "Triage",
  Assigned: "Assigned",
  "In Progress": "InProgress",
  Waiting: "Waiting",
  Resolved: "Resolved",
  "Pending Approval": "PendingApproval",
  Closed: "Closed",
  Cancelled: "Cancelled",
  "Soft Deleted": "SoftDeleted",
};

export const mapSharePointTicketStatus = (value: unknown): ReportTicketStatus | undefined => {
  let raw: string | undefined;
  if (typeof value === "string") {
    raw = value.trim();
  } else if (typeof value === "object" && value !== null) {
    const rec = value as Record<string, unknown>;
    if (typeof rec.Value === "string") raw = rec.Value.trim();
    else if (typeof rec.Title === "string") raw = rec.Title.trim();
    else if (typeof rec.Label === "string") raw = rec.Label.trim();
  }

  if (!raw) return "New";

  if (SHAREPOINT_TO_DOMAIN_STATUS[raw]) {
    return SHAREPOINT_TO_DOMAIN_STATUS[raw];
  }

  if (VALID_DOMAIN_STATUSES.indexOf(raw as ReportTicketStatus) >= 0) {
    return raw as ReportTicketStatus;
  }

  console.warn(`[TSS_UNKNOWN_TICKET_STATUS_FALLBACK] Unknown ticket status '${raw}', defaulting to 'New'`);
  return "New";
};

export const mapDomainTicketStatusToSharePoint = (value: unknown): string | undefined =>
  typeof value === "string"
    ? DOMAIN_TO_SHAREPOINT_STATUS[value as ReportTicketStatus]
    : undefined;
