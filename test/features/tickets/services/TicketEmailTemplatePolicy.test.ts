import {
  getTicketEmailTemplateType,
  type TicketNotificationEventType,
} from "@features/tickets";

describe("ticketEmailTemplatePolicy", () => {
  it.each<readonly [TicketNotificationEventType, string]>([
    ["Created", "Acknowledgement"],
    ["Triaged", "Progress"],
    ["StatusChanged", "Progress"],
    ["Assigned", "Progress"],
    ["Worklog", "Progress"],
    ["Reopened", "Progress"],
    ["Cancelled", "Progress"],
    ["Rejected", "Progress"],
    ["Resolved", "Resolution"],
    ["Closed", "Closure"],
    ["Approved", "Closure"],
    ["Escalated", "Escalation"],
  ])("maps %s to %s", (eventType, templateType) => {
    expect(getTicketEmailTemplateType(eventType)).toBe(templateType);
  });
});
