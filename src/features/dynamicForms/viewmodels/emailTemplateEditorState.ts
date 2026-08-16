import {
  getEmailTemplateKey,
  type EmailVariableValues,
  type IEmailTemplate,
} from "../models/emailTemplate";

export const getEditableEmailTemplateSignature = (template?: IEmailTemplate): string | undefined => template
  ? JSON.stringify({
    id: template.id, name: template.name, templateType: template.templateType,
    status: template.status, scopeType: template.scope.type,
    scopeValueKey: template.scope.valueKey || "", priority: template.priority,
    subject: template.subject, body: template.body,
  })
  : undefined;

export const hasEmailPreviewContext = (sampleValues: EmailVariableValues): boolean => Object.keys(sampleValues).length > 0;

export const canEditEmailTemplateIdentity = (template: IEmailTemplate | undefined, isRevisionDraft: boolean): boolean =>
  template?.status === "Draft" && !template.id && !isRevisionDraft;

export const hasDuplicateEmailTemplateDraft = (templates: readonly IEmailTemplate[], template: IEmailTemplate): boolean =>
  templates.some((candidate) => candidate.status === "Draft" && getEmailTemplateKey(candidate) === getEmailTemplateKey(template));

export const findEmailTemplateWithIdentity = (
  templates: readonly IEmailTemplate[],
  templateType: IEmailTemplate["templateType"],
  scope: IEmailTemplate["scope"],
): IEmailTemplate | undefined => {
  const key = getEmailTemplateKey({ templateType, scope });
  return templates.find((template) => getEmailTemplateKey(template) === key);
};
