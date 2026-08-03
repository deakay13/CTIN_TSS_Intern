export const FORM_FIELD_TYPES = [
  "SingleLine",
  "MultipleLines",
  "Choice",
  "MultiChoice",
  "Number",
  "DateTime",
  "YesNo",
  "User",
  "Url",
  "AttachmentLink",
] as const;

export type FormFieldType = typeof FORM_FIELD_TYPES[number];

export interface IFormFieldValidation {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
}

export interface IFormFieldDefinition {
  fieldCode: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  displayOrder: number;
  defaultValue?: unknown;
  choices?: readonly string[];
  helpText?: string;
  validation?: IFormFieldValidation;
}
