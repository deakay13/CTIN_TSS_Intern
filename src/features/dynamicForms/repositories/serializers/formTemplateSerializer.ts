import type { IFormTemplateVersion } from "../../models/formTemplate";
import {
  getTemplateCodeVersionKey,
  normalizeTemplateCode,
} from "../../services/policies/templateVersionPolicy";
import { FORM_TEMPLATE_FIELDS } from "../frmSharePointSchema";

export const serializeFormTemplate = (
  template: IFormTemplateVersion,
): Record<string, unknown> => ({
  [FORM_TEMPLATE_FIELDS.title]: template.name.trim(),
  [FORM_TEMPLATE_FIELDS.templateCode]:
    normalizeTemplateCode(template.templateCode),
  [FORM_TEMPLATE_FIELDS.version]: template.version,
  [FORM_TEMPLATE_FIELDS.versionKey]:
    getTemplateCodeVersionKey(template.templateCode, template.version),
  [FORM_TEMPLATE_FIELDS.action]: template.action,
  [FORM_TEMPLATE_FIELDS.scopeType]: template.scope.type,
  [FORM_TEMPLATE_FIELDS.scopeValueKey]:
    template.scope.type === "Default"
      ? null
      : template.scope.valueKey?.trim() || null,
  [FORM_TEMPLATE_FIELDS.priority]: template.priority,
  [FORM_TEMPLATE_FIELDS.status]: template.status,
  [FORM_TEMPLATE_FIELDS.effectiveFrom]: template.effectiveFrom || null,
  [FORM_TEMPLATE_FIELDS.effectiveTo]: template.effectiveTo || null,
});
