import type { IEmailTemplateVersion } from "@features/dynamicForms/models/emailTemplate";
import type { IFormFieldDefinition } from "@features/dynamicForms/models/formField";
import type { IFormTemplateVersion } from "@features/dynamicForms/models/formTemplate";

export const MOCK_FORM_TEMPLATES: readonly IFormTemplateVersion[] = [
  {
    templateCode: "CLOSE-DEFAULT",
    name: "Default closure form",
    action: "Close",
    scope: { type: "Default" },
    priority: 100,
    version: 1,
    status: "Published",
  },
  {
    templateCode: "CLOSE-DEFAULT",
    name: "Default closure form",
    action: "Close",
    scope: { type: "Default" },
    priority: 100,
    version: 2,
    status: "Draft",
  },
  {
    templateCode: "RESOLVE-DEFAULT",
    name: "Default resolution form",
    action: "Resolve",
    scope: { type: "Default" },
    priority: 100,
    version: 1,
    status: "Published",
  },
  {
    templateCode: "ESCALATE-DEFAULT",
    name: "Default escalation form",
    action: "Escalate",
    scope: { type: "Default" },
    priority: 100,
    version: 1,
    status: "Published",
  },
];

const CLOSE_FIELDS: readonly IFormFieldDefinition[] = [
  {
    fieldCode: "RootCause",
    label: "Root cause",
    type: "MultipleLines",
    required: true,
    displayOrder: 1,
  },
  {
    fieldCode: "Workaround",
    label: "Workaround",
    type: "MultipleLines",
    required: true,
    displayOrder: 2,
  },
  {
    fieldCode: "CustomerConfirmed",
    label: "Customer confirmed",
    type: "YesNo",
    required: false,
    displayOrder: 3,
  },
];

export const MOCK_FORM_FIELDS: Readonly<Record<string, readonly IFormFieldDefinition[]>> = {
  "CLOSE-DEFAULT::1": CLOSE_FIELDS,
  "CLOSE-DEFAULT::2": CLOSE_FIELDS,
  "RESOLVE-DEFAULT::1": [
    {
      fieldCode: "ResolutionDetails",
      label: "Resolution details",
      type: "MultipleLines",
      required: true,
      displayOrder: 1,
    },
  ],
  "ESCALATE-DEFAULT::1": [
    {
      fieldCode: "EscalationReason",
      label: "Escalation reason",
      type: "MultipleLines",
      required: true,
      displayOrder: 1,
    },
  ],
};

export const MOCK_EMAIL_TEMPLATES: readonly IEmailTemplateVersion[] = [
  {
    templateType: "Acknowledgement",
    version: 1,
    status: "Published",
    subject: "Ticket {{TicketNumber}} acknowledged",
    body: "We received {{Summary}}. Current status: {{Status}}.",
  },
  {
    templateType: "Progress",
    version: 1,
    status: "Draft",
    subject: "Progress update for {{TicketNumber}}",
    body: "{{Summary}} - {{Status}}",
  },
  {
    templateType: "Resolution",
    version: 1,
    status: "Draft",
    subject: "Ticket {{TicketNumber}} resolved",
    body: "{{ResolutionSummary}}",
  },
  {
    templateType: "Closure",
    version: 1,
    status: "Draft",
    subject: "Ticket {{TicketNumber}} closed",
    body: "{{ClosureEvidence}}",
  },
  {
    templateType: "Escalation",
    version: 1,
    status: "Draft",
    subject: "Ticket {{TicketNumber}} escalated",
    body: "Level {{EscalationLevel}}: {{EscalationReason}}",
  },
];
