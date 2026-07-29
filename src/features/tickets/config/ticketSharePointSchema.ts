export const TICKET_FIELDS = {
  id: "Id",
  ticketNumber: "TicketNumber",
  source: "Source",
  status: "Status",
  region: "Region",
  summary: "Summary",
  requesterEmail: "RequesterEmail",
  severityLookup: "SeverityId",
  severityLookupId: "SeverityIdId",
  supportProjectId: "SupportProjectId",
  assetId: "AssetId",
  slaPolicyId: "SlaPolicyId",
  slaJson: "SlaJson",
  assigneeEmail: "AssigneeEmail",
  resolutionSummary: "ResolutionSummary",
  closureEvidence: "ClosureEvidence",
} as const;

export const TICKET_EVENT_FIELDS = {
  ticketId: "TicketId",
  type: "EventType",
  occurredAt: "OccurredAt",
  actorEmail: "ActorEmail",
  previousValueJson: "PreviousValueJson",
  newValueJson: "NewValueJson",
} as const;
