export const FORM_TEMPLATE_ACTIONS = [
  "Create",
  "Update",
  "Resolve",
  "Close",
  "Escalate",
  "Approve",
] as const;

export type FormTemplateAction = typeof FORM_TEMPLATE_ACTIONS[number];

export const FORM_SCOPE_TYPES = [
  "Default",
  "Customer",
  "Project",
  "TicketType",
  "Severity",
  "Status",
] as const;

export type FormScopeType = typeof FORM_SCOPE_TYPES[number];

export const TEMPLATE_STATUSES = ["Draft", "Published", "Archived"] as const;

export type TemplateStatus = typeof TEMPLATE_STATUSES[number];

export interface IFormTemplateScope {
  type: FormScopeType;
  valueKey?: string;
}

export interface IFormTemplateVersion {
  templateCode: string;
  name: string;
  action: FormTemplateAction;
  scope: IFormTemplateScope;
  priority: number;
  version: number;
  status: TemplateStatus;
  effectiveFrom?: string;
  effectiveTo?: string;
}

export const getTemplateVersionKey = (
  templateCode: string,
  version: number,
): string => `${templateCode.trim().toUpperCase()}::${version}`;
