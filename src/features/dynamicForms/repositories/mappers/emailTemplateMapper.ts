import {
  EMAIL_TEMPLATE_TYPES,
  type EmailTemplateType,
  type IEmailTemplate,
} from "../../models/emailTemplate";
import {
  FORM_SCOPE_TYPES,
  TEMPLATE_STATUSES,
  type FormScopeType,
  type TemplateStatus,
} from "../../models/formTemplate";
import { EMAIL_TEMPLATE_FIELDS } from "../frmSharePointSchema";
import { unwrapSharePointRichText } from "./sharePointRichText";

type SharePointItem = Record<string, unknown>;

const readString = (item: SharePointItem, field: string): string => {
  const value = item[field];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Dữ liệu mẫu email thiếu trường '${field}'.`);
  }
  return unwrapSharePointRichText(value).trim();
};

const readPositiveInteger = (item: SharePointItem, field: string): number => {
  const value = item[field];
  if (!Number.isInteger(value) || (value as number) <= 0) {
    throw new Error(`Dữ liệu mẫu email thiếu trường số '${field}'.`);
  }
  return value as number;
};

const mapTemplateType = (value: string): EmailTemplateType => {
  const domainValue = value === "Ack" ? "Acknowledgement" : value;
  if (EMAIL_TEMPLATE_TYPES.indexOf(domainValue as EmailTemplateType) < 0) {
    throw new Error("Loại mẫu email không được hỗ trợ.");
  }
  return domainValue as EmailTemplateType;
};

export const mapEmailTemplateItem = (
  item: SharePointItem,
): IEmailTemplate => {
  const scopeType = readString(item, EMAIL_TEMPLATE_FIELDS.scopeType);
  const status = readString(item, EMAIL_TEMPLATE_FIELDS.status);
  const priority = item[EMAIL_TEMPLATE_FIELDS.priority];
  if (FORM_SCOPE_TYPES.indexOf(scopeType as FormScopeType) < 0) {
    throw new Error("Phạm vi mẫu email không hợp lệ.");
  }
  if (TEMPLATE_STATUSES.indexOf(status as TemplateStatus) < 0) {
    throw new Error("Trạng thái mẫu email không hợp lệ.");
  }
  if (typeof priority !== "number") {
    throw new Error("Dữ liệu mẫu email thiếu độ ưu tiên.");
  }
  const scopeValue = item[EMAIL_TEMPLATE_FIELDS.scopeValueKey];
  return {
    id: readPositiveInteger(item, EMAIL_TEMPLATE_FIELDS.id),
    name: readString(item, EMAIL_TEMPLATE_FIELDS.templateEmailName),
    templateType: mapTemplateType(
      readString(item, EMAIL_TEMPLATE_FIELDS.templateType),
    ),
    status: status as TemplateStatus,
    scope: {
      type: scopeType as FormScopeType,
      valueKey: scopeType === "Default"
        ? undefined
        : typeof scopeValue === "string"
          ? scopeValue
          : undefined,
    },
    priority,
    subject: readString(item, EMAIL_TEMPLATE_FIELDS.subject),
    body: readString(item, EMAIL_TEMPLATE_FIELDS.body),
  };
};
