export const TICKET_EMAIL_TEMPLATE_TYPES = [
  "Acknowledgement",
  "Progress",
  "Resolution",
  "Closure",
  "Escalation",
] as const;

export type TicketEmailTemplateType =
  typeof TICKET_EMAIL_TEMPLATE_TYPES[number];

export const TICKET_NOTIFICATION_EVENT_TYPES = [
  "Created",
  "Triaged",
  "StatusChanged",
  "Assigned",
  "Worklog",
  "Reopened",
  "Cancelled",
  "Rejected",
  "Resolved",
  "Closed",
  "Approved",
  "Escalated",
  "PauseRequested",
] as const;

export type TicketNotificationEventType =
  typeof TICKET_NOTIFICATION_EVENT_TYPES[number];

export const getTicketEmailTemplateType = (
  eventType: TicketNotificationEventType,
): TicketEmailTemplateType => {
  switch (eventType) {
    case "Created": return "Acknowledgement";
    case "Resolved": return "Resolution";
    case "Closed":
    case "Approved": return "Closure";
    case "Escalated": return "Escalation";
    default: return "Progress";
  }
};
