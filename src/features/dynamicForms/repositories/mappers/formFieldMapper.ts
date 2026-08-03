import {
  FORM_FIELD_TYPES,
  type FormFieldType,
  type IFormFieldDefinition,
} from "../../models/formField";
import { FORM_FIELD_FIELDS } from "../frmSharePointSchema";
import { unwrapSharePointRichText } from "./sharePointRichText";

type SharePointItem = Record<string, unknown>;

interface IStoredFieldOptions {
  logicalType?: IFormFieldDefinition["type"];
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
    return JSON.parse(unwrapSharePointRichText(value)) as IStoredFieldOptions;
  } catch {
    throw new Error("Cấu hình trường biểu mẫu không phải JSON hợp lệ.");
  }
};

export const mapFormFieldItem = (
  item: SharePointItem,
): IFormFieldDefinition => {
  const rawType = readString(item, FORM_FIELD_FIELDS.fieldType);
  const physicalTypeMap: Record<string, FormFieldType> = {
    Text: "SingleLine",
    Choice: "Choice",
    Date: "DateTime",
    User: "User",
    SingleLine: "SingleLine",
    MultipleLines: "MultipleLines",
    MultiChoice: "MultiChoice",
    Number: "Number",
    DateTime: "DateTime",
    YesNo: "YesNo",
    Url: "Url",
    AttachmentLink: "AttachmentLink",
  };
  const options = readOptions(item[FORM_FIELD_FIELDS.optionsJson]);
  const logicalType = options.logicalType || physicalTypeMap[rawType];
  if (!logicalType || FORM_FIELD_TYPES.indexOf(logicalType) < 0) {
    throw new Error("Loại trường biểu mẫu không được hỗ trợ.");
  }
  const displayOrder = item[FORM_FIELD_FIELDS.displayOrder];
  if (typeof displayOrder !== "number") {
    throw new Error("Dữ liệu trường biểu mẫu thiếu thứ tự hiển thị.");
  }
  return {
    fieldCode: readString(item, FORM_FIELD_FIELDS.fieldCode),
    label: readString(item, FORM_FIELD_FIELDS.fieldLabel),
    type: logicalType,
    required: item[FORM_FIELD_FIELDS.isRequired] === true,
    displayOrder,
    choices: options.choices,
    defaultValue: options.defaultValue,
    helpText: options.helpText,
    validation: options.validation,
  };
};
