import {
  EMAIL_TEMPLATE_TYPES,
  type EmailTemplateType,
  type IEmailTemplateVersion,
} from "../../models/emailTemplate";
import {
  FORM_SCOPE_TYPES,
  TEMPLATE_STATUSES,
  type FormScopeType,
  type TemplateStatus,
} from "../../models/formTemplate";
import { EMAIL_TEMPLATE_FIELDS } from "../frmSharePointSchema";

type SharePointItem = Record<string, unknown>;

const readString = (item: SharePointItem, field: string): string => {
  const value = item[field];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Dữ liệu mẫu email thiếu trường '${field}'.`);
  }
  return value.trim();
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
): IEmailTemplateVersion => {
  const scopeType = readString(item, EMAIL_TEMPLATE_FIELDS.scopeType);
  const status = readString(item, EMAIL_TEMPLATE_FIELDS.status);
  const version = item[EMAIL_TEMPLATE_FIELDS.version];
  const priority = item[EMAIL_TEMPLATE_FIELDS.priority];
  if (FORM_SCOPE_TYPES.indexOf(scopeType as FormScopeType) < 0) {
    throw new Error("Phạm vi mẫu email không hợp lệ.");
  }
  if (TEMPLATE_STATUSES.indexOf(status as TemplateStatus) < 0) {
    throw new Error("Trạng thái mẫu email không hợp lệ.");
  }
  if (typeof version !== "number" || typeof priority !== "number") {
    throw new Error("Dữ liệu mẫu email thiếu version hoặc độ ưu tiên.");
  }
  const scopeValue = item[EMAIL_TEMPLATE_FIELDS.scopeValueKey];
  return {
    templateType: mapTemplateType(
      readString(item, EMAIL_TEMPLATE_FIELDS.templateType),
    ),
    version,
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

