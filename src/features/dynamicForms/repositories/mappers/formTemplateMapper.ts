import {
  FORM_SCOPE_TYPES,
  FORM_TEMPLATE_ACTIONS,
  TEMPLATE_STATUSES,
  type FormScopeType,
  type FormTemplateAction,
  type IFormTemplateVersion,
  type TemplateStatus,
} from "../../models/formTemplate";
import { normalizeTemplateCode } from "../../services/policies/templateVersionPolicy";
import { FORM_TEMPLATE_FIELDS } from "../frmSharePointSchema";

type SharePointItem = Record<string, unknown>;

const requiredString = (item: SharePointItem, field: string): string => {
  const value = item[field];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Dữ liệu biểu mẫu thiếu trường '${field}'.`);
  }
  return value.trim();
};

const requiredNumber = (item: SharePointItem, field: string): number => {
  const value = item[field];
  if (typeof value !== "number" || Number.isNaN(value)) {
    throw new Error(`Dữ liệu biểu mẫu thiếu trường số '${field}'.`);
  }
  return value;
};

const enumValue = <T extends string>(value: string, allowed: readonly T[], field: string): T => {
  if (allowed.indexOf(value as T) < 0) {
    throw new Error(`Dữ liệu biểu mẫu có '${field}' không hợp lệ.`);
  }
  return value as T;
};

const optionalDate = (item: SharePointItem, field: string): string | undefined => {
  const value = item[field];
  if (value === null || value === undefined || value === "") return undefined;
  if (typeof value !== "string" || Number.isNaN(new Date(value).getTime())) {
    throw new Error(`Dữ liệu biểu mẫu có '${field}' không hợp lệ.`);
  }
  return new Date(value).toISOString();
};

export const parseMajorRevisionLabel = (value: string): number => {
  const match = /^(0|[1-9]\d*)\.0$/.exec(value.trim());
  if (!match) throw new Error(`Phiên bản kỹ thuật SharePoint '${value}' không phải phiên bản chính hợp lệ.`);
  const version = Number(match[1]);
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new Error(`Phiên bản kỹ thuật SharePoint '${value}' không hợp lệ.`);
  }
  return version;
};

export const mapFormTemplateItem = (
  item: SharePointItem,
  publishedVersion: number = 0,
): IFormTemplateVersion => {
  if (!Number.isSafeInteger(publishedVersion) || publishedVersion < 0) {
    throw new Error("Phiên bản phát hành của biểu mẫu không hợp lệ.");
  }
  const templateCode = normalizeTemplateCode(requiredString(item, FORM_TEMPLATE_FIELDS.templateCode));
  const revisionLabel = requiredString(item, FORM_TEMPLATE_FIELDS.revisionLabel);
  // SharePoint's label is a technical audit revision. The repository derives
  // the business release by counting Published snapshots in version history.
  parseMajorRevisionLabel(revisionLabel);
  const scopeType = enumValue<FormScopeType>(
    requiredString(item, FORM_TEMPLATE_FIELDS.scopeType),
    FORM_SCOPE_TYPES,
    FORM_TEMPLATE_FIELDS.scopeType,
  );
  const scopeValue = item[FORM_TEMPLATE_FIELDS.scopeValueKey];
  return {
    id: requiredNumber(item, FORM_TEMPLATE_FIELDS.id),
    templateCode,
    name: requiredString(item, FORM_TEMPLATE_FIELDS.title),
    action: enumValue<FormTemplateAction>(
      requiredString(item, FORM_TEMPLATE_FIELDS.action),
      FORM_TEMPLATE_ACTIONS,
      FORM_TEMPLATE_FIELDS.action,
    ),
    scope: {
      type: scopeType,
      valueKey: scopeType === "Default" ? undefined : typeof scopeValue === "string" ? scopeValue : undefined,
    },
    priority: requiredNumber(item, FORM_TEMPLATE_FIELDS.priority),
    version: publishedVersion,
    revisionLabel,
    status: enumValue<TemplateStatus>(
      requiredString(item, FORM_TEMPLATE_FIELDS.status),
      TEMPLATE_STATUSES,
      FORM_TEMPLATE_FIELDS.status,
    ),
    effectiveFrom: optionalDate(item, FORM_TEMPLATE_FIELDS.effectiveFrom),
    effectiveTo: optionalDate(item, FORM_TEMPLATE_FIELDS.effectiveTo),
  };
};
