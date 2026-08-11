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
  id?: number;
  templateCode: string;
  name: string;
  action: FormTemplateAction;
  scope: IFormTemplateScope;
  priority: number;
  /** Business release number. Zero means this template has never been published. */
  version: number;
  /** SharePoint technical revision label, kept separately for audit evidence. */
  revisionLabel?: string;
  status: TemplateStatus;
  effectiveFrom?: string;
  effectiveTo?: string;
}

export type IFormTemplateDraftInput = Omit<
  IFormTemplateVersion,
  "id" | "version" | "revisionLabel" | "status"
>;

export interface IFormTemplateRevision {
  versionId: number;
  revisionLabel: string;
  created: string;
  createdBy?: string;
  isCurrentVersion: boolean;
  template: IFormTemplateVersion;
}
