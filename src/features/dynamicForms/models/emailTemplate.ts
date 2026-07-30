import type {
  IFormTemplateScope,
  TemplateStatus,
} from "./formTemplate";

export const EMAIL_TEMPLATE_TYPES = [
  "Acknowledgement",
  "Progress",
  "Resolution",
  "Closure",
  "Escalation",
] as const;

export const EMAIL_VARIABLE_WHITELIST = [
  "TicketNumber",
  "Summary",
  "Status",
  "SeverityCode",
  "RequesterEmail",
  "AssigneeEmail",
  "ResolutionSummary",
  "ClosureEvidence",
  "EscalationLevel",
  "EscalationReason",
] as const;

export type EmailTemplateType = typeof EMAIL_TEMPLATE_TYPES[number];

export const DEFAULT_EMAIL_TEMPLATE_PRIORITY = 100;

export interface IEmailTemplateVersion {
  templateType: EmailTemplateType;
  version: number;
  status: TemplateStatus;
  scope?: IFormTemplateScope;
  priority?: number;
  subject: string;
  body: string;
}

export const normalizeEmailTemplateVersion = (
  template: IEmailTemplateVersion,
): IEmailTemplateVersion => ({
  ...template,
  scope: template.scope || { type: "Default" },
  priority: template.priority ?? DEFAULT_EMAIL_TEMPLATE_PRIORITY,
});

export type EmailVariableValues = Readonly<Record<string, string | undefined>>;
