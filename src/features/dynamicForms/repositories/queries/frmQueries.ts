import type {
  IEmailTemplateIdentity,
} from "../../models/emailTemplate";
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
): string => [
  equalsText("TemplateType", toSharePointEmailTemplateType(identity.templateType)),
  equalsText("ScopeType", identity.scope.type),
  identity.scope.type === "Default"
    ? "ScopeValueKey eq null"
    : equalsText("ScopeValueKey", identity.scope.valueKey || ""),
].join(" and ");

export const toSharePointEmailTemplateType = (
  value: string,
): string => value === "Acknowledgement" ? "Ack" : value;
