import type { ReportTicketStatus } from "../domain/models/ReportFacts";

const SHAREPOINT_TO_DOMAIN_STATUS = {
  New: "New",
  Triage: "Triage",
  Assigned: "Assigned",
  InProgress: "In Progress",
  Waiting: "Waiting",
  Resolved: "Resolved",
  PendingApproval: "Pending Approval",
  Closed: "Closed",
  Cancelled: "Cancelled",
} as const;

type SharePointTicketStatus = keyof typeof SHAREPOINT_TO_DOMAIN_STATUS;

const DOMAIN_TO_SHAREPOINT_STATUS: Readonly<Partial<Record<ReportTicketStatus, SharePointTicketStatus>>> = {
  New: "New",
  Triage: "Triage",
  Assigned: "Assigned",
  "In Progress": "InProgress",
  Waiting: "Waiting",
  Resolved: "Resolved",
  "Pending Approval": "PendingApproval",
  Closed: "Closed",
  Cancelled: "Cancelled",
};

export const mapSharePointTicketStatus = (value: unknown): ReportTicketStatus | undefined =>
  typeof value === "string"
    ? SHAREPOINT_TO_DOMAIN_STATUS[value as SharePointTicketStatus]
    : undefined;

export const mapDomainTicketStatusToSharePoint = (value: unknown): SharePointTicketStatus | undefined =>
  typeof value === "string"
    ? DOMAIN_TO_SHAREPOINT_STATUS[value as ReportTicketStatus]
    : undefined;
