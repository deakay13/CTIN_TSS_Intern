import {
  ENV_TSS_EMAIL_TEMPLATES_LIST_TITLE,
  ENV_TSS_FORM_FIELDS_LIST_TITLE,
  ENV_TSS_FORM_RESPONSES_LIST_TITLE,
  ENV_TSS_FORM_TEMPLATES_LIST_TITLE,
} from "@config/EnvConfig";

export const FRM_LISTS = {
  emailTemplates: ENV_TSS_EMAIL_TEMPLATES_LIST_TITLE,
  formFields: ENV_TSS_FORM_FIELDS_LIST_TITLE,
  formResponses: ENV_TSS_FORM_RESPONSES_LIST_TITLE,
  formTemplates: ENV_TSS_FORM_TEMPLATES_LIST_TITLE,
} as const;

export const FORM_TEMPLATE_FIELDS = {
  id: "Id",
  title: "Title",
  templateCode: "TemplateCode",
  revisionLabel: "OData__UIVersionString",
  action: "Action",
  scopeType: "ScopeType",
  scopeValueKey: "ScopeValueKey",
  priority: "Priority",
  status: "Status",
  effectiveFrom: "EffectiveFrom",
  effectiveTo: "EffectiveTo",
} as const;

export const FORM_FIELD_FIELDS = {
  id: "Id",
  templateId: "TemplateId",
  fieldCode: "FieldCode",
  fieldLabel: "FieldLabel",
  fieldType: "FieldType",
  isRequired: "IsRequired",
  displayOrder: "DisplayOrder",
  optionsJson: "OptionsJson",
} as const;

export const FORM_RESPONSE_FIELDS = {
  id: "Id",
  title: "Title",
  created: "Created",
  ticketId: "TicketId",
  templateCodeVersion: "TemplateCodeVersion",
  responseJson: "ResponseJson",
  responseSummary: "ResponseSummary",
} as const;

export const EMAIL_TEMPLATE_FIELDS = {
  id: "Id",
  templateEmailName: "TemplateEmailName",
  templateType: "TemplateType",
  scopeType: "ScopeType",
  scopeValueKey: "ScopeValueKey",
  priority: "Priority",
  status: "Status",
  subject: "Subject",
  body: "Body",
} as const;

export const FORM_TEMPLATE_SELECT = Object.values(
  FORM_TEMPLATE_FIELDS,
) as string[];
// Lookup fields are addressed as `<InternalName>Id` in filters/payloads and
// must not be selected directly without an OData expand.
export const FORM_FIELD_SELECT = Object.values(FORM_FIELD_FIELDS)
  .filter((field) => field !== FORM_FIELD_FIELDS.templateId) as string[];
export const FORM_RESPONSE_SELECT = [
  FORM_RESPONSE_FIELDS.id,
  FORM_RESPONSE_FIELDS.title,
  FORM_RESPONSE_FIELDS.created,
  FORM_RESPONSE_FIELDS.templateCodeVersion,
  FORM_RESPONSE_FIELDS.responseJson,
  FORM_RESPONSE_FIELDS.responseSummary,
  `${FORM_RESPONSE_FIELDS.ticketId}/Id`,
  `${FORM_RESPONSE_FIELDS.ticketId}/TicketCode`,
] as string[];
export const FORM_RESPONSE_EXPAND = [FORM_RESPONSE_FIELDS.ticketId] as string[];
export const EMAIL_TEMPLATE_SELECT = Object.values(
  EMAIL_TEMPLATE_FIELDS,
) as string[];

export const requireFrmListTitle = (
  title: string | undefined,
  configName: string,
): string => {
  if (!title?.trim()) {
    throw new Error(`${configName} chưa được cấu hình.`);
  }
  return title.trim();
};
