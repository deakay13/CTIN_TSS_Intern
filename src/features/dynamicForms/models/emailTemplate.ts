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
  "RequesterName",
  "RequesterEmail",
  "AssigneeName",
  "AssigneeEmail",
  "AssigneePhone",
  "IssueDescription",
  "RootCause",
  "Workaround",
  "Resolution",
  "EscalationLevel",
  "EscalationReason",
] as const;

export type EmailTemplateType = typeof EMAIL_TEMPLATE_TYPES[number];

export const DEFAULT_EMAIL_TEMPLATE_PRIORITY = 100;

export interface IEmailTemplateIdentity {
  templateType: EmailTemplateType;
  scope: IFormTemplateScope;
}

export interface IEmailTemplate {
  /** SharePoint list item ID. Undefined until a new Draft is persisted. */
  id?: number;
  name: string;
  templateType: EmailTemplateType;
  status: TemplateStatus;
  scope: IFormTemplateScope;
  priority: number;
  subject: string;
  body: string;
}

export const normalizeEmailTemplate = (
  template: IEmailTemplate,
): IEmailTemplate => ({
  ...template,
  name: (template.name || "").trim(),
  scope: template.scope || { type: "Default" },
  priority: template.priority ?? DEFAULT_EMAIL_TEMPLATE_PRIORITY,
});

const normalizeKeyPart = (value: string | undefined): string =>
  (value || "DEFAULT").trim().toUpperCase();

export const getEmailTemplateIdentity = (
  template: IEmailTemplate,
): IEmailTemplateIdentity => ({
  templateType: template.templateType,
  scope: template.scope,
});

export const getEmailTemplateKey = (
  identity: IEmailTemplateIdentity,
): string => [
  "EMAIL",
  normalizeKeyPart(identity.templateType),
  normalizeKeyPart(identity.scope.type),
  identity.scope.type === "Default"
    ? "DEFAULT"
    : normalizeKeyPart(identity.scope.valueKey),
].join("::");

export const isSameEmailTemplateIdentity = (
  template: IEmailTemplate,
  identity: IEmailTemplateIdentity,
): boolean =>
  getEmailTemplateKey(template) === getEmailTemplateKey(identity);

export type EmailVariableValues = Readonly<Record<string, string | undefined>>;

export interface IRuntimeEmailTemplateContext {
  templateType: EmailTemplateType;
  customerKey?: string;
  projectKey?: string;
  ticketTypeKey?: string;
  severityCode?: string;
  statusKey?: string;
  variables: EmailVariableValues;
}

export interface IRenderedEmailTemplate {
  templateType: EmailTemplateType;
  templateIdentity: IEmailTemplateIdentity;
  scope: IFormTemplateScope;
  priority: number;
  subject: string;
  body: string;
  findings: readonly import("./frmFinding").IFrmFinding[];
}

export interface IRenderedEmailTemplateChoice extends IRenderedEmailTemplate {
  readonly key: string;
  readonly name: string;
}

export interface IRenderedEmailTemplateChoiceSet {
  readonly choices: readonly IRenderedEmailTemplateChoice[];
  readonly recommendedKey?: string;
  readonly isAmbiguous: boolean;
}

export const emailVariableValuesFromTicket = (
  ticket: {
    ticketCode: string;
    subject: string;
    statusKey: string;
    severityCode?: string;
    requesterName?: string;
    requesterEmail?: string;
    assigneeName?: string;
    assigneeEmail?: string;
    assigneePhone?: string;
    description?: string;
    rootCause?: string;
    workaround?: string;
    resolution?: string;
  },
): EmailVariableValues => ({
  TicketNumber: ticket.ticketCode,
  Summary: ticket.subject,
  Status: ticket.statusKey,
  SeverityCode: ticket.severityCode,
  RequesterName: ticket.requesterName,
  RequesterEmail: ticket.requesterEmail,
  AssigneeName: ticket.assigneeName,
  AssigneeEmail: ticket.assigneeEmail,
  AssigneePhone: ticket.assigneePhone,
  IssueDescription: ticket.description,
  RootCause: ticket.rootCause,
  Workaround: ticket.workaround,
  Resolution: ticket.resolution,
  EscalationLevel: undefined,
  EscalationReason: undefined,
});
