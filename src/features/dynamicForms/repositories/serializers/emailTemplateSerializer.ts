import {
  getEmailTemplateVersionKey,
  type IEmailTemplateVersion,
} from "../../models/emailTemplate";
import { EMAIL_TEMPLATE_FIELDS } from "../frmSharePointSchema";
import { toSharePointEmailTemplateType } from "../queries/frmQueries";

export const serializeEmailTemplate = (
  template: IEmailTemplateVersion,
): Record<string, unknown> => ({
  [EMAIL_TEMPLATE_FIELDS.templateType]:
    toSharePointEmailTemplateType(template.templateType),
  [EMAIL_TEMPLATE_FIELDS.version]: template.version,
  [EMAIL_TEMPLATE_FIELDS.versionKey]:
    getEmailTemplateVersionKey(template),
  [EMAIL_TEMPLATE_FIELDS.scopeType]: template.scope.type,
  [EMAIL_TEMPLATE_FIELDS.scopeValueKey]:
    template.scope.type === "Default"
      ? null
      : template.scope.valueKey?.trim() || null,
  [EMAIL_TEMPLATE_FIELDS.priority]: template.priority,
  [EMAIL_TEMPLATE_FIELDS.status]: template.status,
  [EMAIL_TEMPLATE_FIELDS.subject]: template.subject,
  [EMAIL_TEMPLATE_FIELDS.body]: template.body,
});

