import type { TemplateStatus } from "./formTemplate";

export const EMAIL_TEMPLATE_TYPES = [
  "Acknowledgement",
  "Progress",
  "Resolution",
  "Closure",
  "Escalation",
] as const;

export type EmailTemplateType = typeof EMAIL_TEMPLATE_TYPES[number];

export interface IEmailTemplateVersion {
  templateType: EmailTemplateType;
  version: number;
  status: TemplateStatus;
  subject: string;
  body: string;
}

export type EmailVariableValues = Readonly<Record<string, string | undefined>>;
