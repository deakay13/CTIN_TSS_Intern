import type { IFormFieldDefinition } from "../../models/formField";
import { FORM_FIELD_FIELDS } from "../frmSharePointSchema";

export const serializeFormField = (
  field: IFormFieldDefinition,
  templateId: number,
): Record<string, unknown> => {
  const physicalTypeMap: Record<IFormFieldDefinition["type"], string> = {
    SingleLine: "Text",
    MultipleLines: "Text",
    Choice: "Choice",
    MultiChoice: "Choice",
    Number: "Text",
    DateTime: "Date",
    YesNo: "Text",
    User: "User",
    Url: "Text",
    AttachmentLink: "Text",
  };
  return {
    [`${FORM_FIELD_FIELDS.templateId}Id`]: templateId,
    [FORM_FIELD_FIELDS.fieldCode]: field.fieldCode.trim(),
    [FORM_FIELD_FIELDS.fieldLabel]: field.label.trim(),
    [FORM_FIELD_FIELDS.fieldType]: physicalTypeMap[field.type],
    [FORM_FIELD_FIELDS.isRequired]: field.required,
    [FORM_FIELD_FIELDS.displayOrder]: field.displayOrder,
    [FORM_FIELD_FIELDS.optionsJson]: JSON.stringify({
      logicalType: field.type,
      choices: field.choices,
      defaultValue: field.defaultValue,
      helpText: field.helpText,
      validation: field.validation,
    }),
  };
};
