import type {
  IEmailTemplateIdentity,
} from "../../models/emailTemplate";
import { getEmailTemplateVersionKey } from "../../models/emailTemplate";
import type { IFormTemplateScope } from "../../models/formTemplate";
import {
  getTemplateCodeVersionKey,
  normalizeTemplateCode,
} from "../../services/policies/templateVersionPolicy";

export const escapeODataLiteral = (value: string): string =>
  value.replace(/'/g, "''");

export const equalsText = (field: string, value: string): string =>
  `${field} eq '${escapeODataLiteral(value)}'`;

export const formTemplateIdentityFilter = (
  templateCode: string,
  version: number,
): string => equalsText(
  "TemplateCodeVersionKey",
  getTemplateCodeVersionKey(templateCode, version),
);

export const formTemplateFamilyFilter = (
  templateCode: string,
): string => equalsText(
  "TemplateCode",
  normalizeTemplateCode(templateCode),
);

export const emailTemplateIdentityFilter = (
  identity: IEmailTemplateIdentity,
): string => equalsText(
  "EmailTemplateVersionKey",
  getEmailTemplateVersionKey(identity),
);

export const emailTemplateSeriesFilter = (
  templateType: string,
  scope: IFormTemplateScope,
): string => [
  equalsText("TemplateType", toSharePointEmailTemplateType(templateType)),
  equalsText("ScopeType", scope.type),
  scope.type === "Default"
    ? "ScopeValueKey eq null"
    : equalsText("ScopeValueKey", scope.valueKey || ""),
].join(" and ");

export const toSharePointEmailTemplateType = (
  value: string,
): string => value === "Acknowledgement" ? "Ack" : value;
