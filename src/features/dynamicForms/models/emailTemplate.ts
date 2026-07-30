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

export interface IEmailTemplateIdentity {
  templateType: EmailTemplateType;
  scope: IFormTemplateScope;
  version: number;
}

export type IEmailTemplateDraftIdentity =
  Omit<IEmailTemplateIdentity, "version">;

export interface IEmailTemplateVersion {
  templateType: EmailTemplateType;
  version: number;
  status: TemplateStatus;
  scope: IFormTemplateScope;
  priority: number;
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

const normalizeKeyPart = (value: string | undefined): string =>
  (value || "DEFAULT").trim().toUpperCase();

export const getEmailTemplateIdentity = (
  template: IEmailTemplateVersion,
): IEmailTemplateIdentity => ({
  templateType: template.templateType,
  scope: template.scope,
  version: template.version,
});

export const getEmailTemplateVersionKey = (
  identity: IEmailTemplateIdentity,
): string => [
  "EMAIL",
  normalizeKeyPart(identity.templateType),
  normalizeKeyPart(identity.scope.type),
  identity.scope.type === "Default"
    ? "DEFAULT"
    : normalizeKeyPart(identity.scope.valueKey),
  identity.version,
].join("::");

export const isSameEmailTemplateIdentity = (
  template: IEmailTemplateVersion,
  identity: IEmailTemplateIdentity,
): boolean =>
  getEmailTemplateVersionKey(template) === getEmailTemplateVersionKey(identity);

export const isSameEmailTemplateSeries = (
  template: IEmailTemplateVersion,
  identity: IEmailTemplateDraftIdentity,
): boolean =>
  template.templateType === identity.templateType &&
  template.scope.type === identity.scope.type &&
  normalizeKeyPart(template.scope.valueKey) ===
    normalizeKeyPart(identity.scope.valueKey);

export type EmailVariableValues = Readonly<Record<string, string | undefined>>;
