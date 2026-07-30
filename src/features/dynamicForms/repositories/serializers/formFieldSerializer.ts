import type { IFormFieldDefinition } from "../../models/formField";
import { FORM_FIELD_FIELDS } from "../frmSharePointSchema";

export const serializeFormField = (
  field: IFormFieldDefinition,
  templateId: number,
): Record<string, unknown> => ({
  [`${FORM_FIELD_FIELDS.templateId}Id`]: templateId,
  [FORM_FIELD_FIELDS.fieldCode]: field.fieldCode.trim(),
  [FORM_FIELD_FIELDS.fieldLabel]: field.label.trim(),
  [FORM_FIELD_FIELDS.fieldType]: field.type,
  [FORM_FIELD_FIELDS.isRequired]: field.required,
  [FORM_FIELD_FIELDS.displayOrder]: field.displayOrder,
  [FORM_FIELD_FIELDS.optionsJson]: JSON.stringify({
    choices: field.choices,
    defaultValue: field.defaultValue,
    helpText: field.helpText,
    validation: field.validation,
  }),
});

