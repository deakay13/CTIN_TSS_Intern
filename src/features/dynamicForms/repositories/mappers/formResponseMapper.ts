import type { FormAnswers, IFormResponse, IFormResponseTemplateSnapshot } from "../../models/formResponse";
import { parseTemplateCodeVersionKey } from "../../services/policies/templateVersionPolicy";
import { FORM_RESPONSE_FIELDS } from "../frmSharePointSchema";
import { unwrapSharePointRichText } from "./sharePointRichText";

type SharePointItem = Record<string, unknown>;

const readRequiredString = (item: SharePointItem, field: string): string => {
  const value = item[field];
  if (typeof value !== "string" || !value.trim()) throw new Error(`Dữ liệu phản hồi thiếu trường '${field}'.`);
  return value;
};

const parseEnvelope = (value: string): { answers: FormAnswers; template: IFormResponseTemplateSnapshot } => {
  try {
    const parsed = JSON.parse(unwrapSharePointRichText(value)) as Record<string, unknown>;
    if (!parsed || parsed.schemaVersion !== 2 || !parsed.answers || !parsed.template ||
      typeof parsed.answers !== "object" || Array.isArray(parsed.answers) ||
      typeof parsed.template !== "object" || Array.isArray(parsed.template)) throw new Error();
    const template = parsed.template as Record<string, unknown>;
    if (typeof template.templateCode !== "string" || typeof template.revisionLabel !== "string" ||
      typeof template.version !== "number" || !Number.isInteger(template.version) || template.version < 1 ||
      typeof template.action !== "string" || !Array.isArray(template.fields)) throw new Error();
    return { answers: parsed.answers as FormAnswers, template: template as unknown as IFormResponseTemplateSnapshot };
  } catch {
    throw new Error("ResponseJson không phải envelope schemaVersion 2 hợp lệ.");
  }
};

export const mapFormResponseItem = (item: SharePointItem): IFormResponse => {
  const itemId = item[FORM_RESPONSE_FIELDS.id];
  const ticketId = lookupId(item[FORM_RESPONSE_FIELDS.ticketId], item[`${FORM_RESPONSE_FIELDS.ticketId}Id`]);
  if (typeof itemId !== "number" || ticketId === undefined) throw new Error("Dữ liệu phản hồi thiếu định danh.");
  let identity: ReturnType<typeof parseTemplateCodeVersionKey>;
  try {
    identity = parseTemplateCodeVersionKey(readRequiredString(item, FORM_RESPONSE_FIELDS.templateCodeVersion));
  } catch {
    throw new Error("Khóa phiên bản biểu mẫu của phản hồi không hợp lệ.");
  }
  const envelope = parseEnvelope(readRequiredString(item, FORM_RESPONSE_FIELDS.responseJson));
  if (envelope.template.templateCode.trim().toUpperCase() !== identity.templateCode) {
    throw new Error("TemplateCode trong snapshot không khớp TemplateCodeVersion.");
  }
  if (envelope.template.version !== identity.version) {
    throw new Error("Phiên bản phát hành trong snapshot không khớp TemplateCodeVersion.");
  }
  return {
    id: String(itemId),
    ticketId,
    templateCode: identity.templateCode,
    version: identity.version,
    templateSnapshot: envelope.template,
    answers: envelope.answers,
    responseSummary: typeof item[FORM_RESPONSE_FIELDS.responseSummary] === "string"
      ? unwrapSharePointRichText(String(item[FORM_RESPONSE_FIELDS.responseSummary])) : "",
    submittedAt: new Date(readRequiredString(item, FORM_RESPONSE_FIELDS.created)).toISOString(),
  };
};

function lookupId(value: unknown, fallback: unknown): number | undefined {
  const objectValue = value && typeof value === "object" ? value as { Id?: unknown } : undefined;
  const candidate = objectValue?.Id ?? fallback;
  if (typeof candidate === "number" && candidate > 0) return candidate;
  if (typeof candidate === "string" && candidate.trim() && Number(candidate) > 0) return Number(candidate);
  return undefined;
}
