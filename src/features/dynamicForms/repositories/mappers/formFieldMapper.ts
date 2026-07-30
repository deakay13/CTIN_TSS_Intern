import {
  FORM_FIELD_TYPES,
  type FormFieldType,
  type IFormFieldDefinition,
} from "../../models/formField";
import { FORM_FIELD_FIELDS } from "../frmSharePointSchema";

type SharePointItem = Record<string, unknown>;

interface IStoredFieldOptions {
  choices?: readonly string[];
  defaultValue?: unknown;
  helpText?: string;
  validation?: IFormFieldDefinition["validation"];
}

const readString = (item: SharePointItem, field: string): string => {
  const value = item[field];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Dữ liệu trường biểu mẫu thiếu '${field}'.`);
  }
  return value.trim();
};

const readOptions = (value: unknown): IStoredFieldOptions => {
  if (value === null || value === undefined || value === "") return {};
  if (typeof value !== "string") {
    throw new Error("Cấu hình trường biểu mẫu không phải JSON hợp lệ.");
  }
  try {
    return JSON.parse(value) as IStoredFieldOptions;
  } catch {
    throw new Error("Cấu hình trường biểu mẫu không phải JSON hợp lệ.");
  }
};

export const mapFormFieldItem = (
  item: SharePointItem,
): IFormFieldDefinition => {
  const rawType = readString(item, FORM_FIELD_FIELDS.fieldType);
  if (FORM_FIELD_TYPES.indexOf(rawType as FormFieldType) < 0) {
    throw new Error("Loại trường biểu mẫu không được hỗ trợ.");
  }
  const displayOrder = item[FORM_FIELD_FIELDS.displayOrder];
  if (typeof displayOrder !== "number") {
    throw new Error("Dữ liệu trường biểu mẫu thiếu thứ tự hiển thị.");
  }
  const options = readOptions(item[FORM_FIELD_FIELDS.optionsJson]);
  return {
    fieldCode: readString(item, FORM_FIELD_FIELDS.fieldCode),
    label: readString(item, FORM_FIELD_FIELDS.fieldLabel),
    type: rawType as FormFieldType,
    required: item[FORM_FIELD_FIELDS.isRequired] === true,
    displayOrder,
    choices: options.choices,
    defaultValue: options.defaultValue,
    helpText: options.helpText,
    validation: options.validation,
  };
};

