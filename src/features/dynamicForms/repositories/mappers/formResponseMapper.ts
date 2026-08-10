import type {
  FormAnswers,
  IFormResponse,
} from "../../models/formResponse";
import { parseTemplateCodeVersionKey } from "../../services/policies/templateVersionPolicy";
import { FORM_RESPONSE_FIELDS } from "../frmSharePointSchema";
import { unwrapSharePointRichText } from "./sharePointRichText";

type SharePointItem = Record<string, unknown>;

const readRequiredString = (
  item: SharePointItem,
  field: string,
): string => {
  const value = item[field];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Dữ liệu phản hồi thiếu trường '${field}'.`);
  }
  return value;
};

const parseAnswers = (value: string): FormAnswers => {
  try {
    const parsed = JSON.parse(unwrapSharePointRichText(value));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error();
    }
    return parsed as FormAnswers;
  } catch {
    throw new Error("Nội dung phản hồi không phải JSON hợp lệ.");
  }
};

export const mapFormResponseItem = (
  item: SharePointItem,
): IFormResponse => {
  const itemId = item[FORM_RESPONSE_FIELDS.id];
  const ticketLookup = item[FORM_RESPONSE_FIELDS.ticketId];
  const ticketId = lookupId(ticketLookup, item[`${FORM_RESPONSE_FIELDS.ticketId}Id`]);
  if (typeof itemId !== "number" || ticketId === undefined) {
    throw new Error("Dữ liệu phản hồi thiếu định danh.");
  }
  let identity: ReturnType<typeof parseTemplateCodeVersionKey>;
  try {
    identity = parseTemplateCodeVersionKey(
      readRequiredString(item, FORM_RESPONSE_FIELDS.templateCodeVersion),
    );
  } catch {
    throw new Error("Khóa phiên bản biểu mẫu của phản hồi không hợp lệ.");
  }
  const created = readRequiredString(item, FORM_RESPONSE_FIELDS.created);
  return {
    id: String(itemId),
    ticketId,
    templateCode: identity.templateCode,
    version: identity.version,
    answers: parseAnswers(
      readRequiredString(item, FORM_RESPONSE_FIELDS.responseJson),
    ),
    responseSummary:
      typeof item[FORM_RESPONSE_FIELDS.responseSummary] === "string"
        ? unwrapSharePointRichText(String(item[FORM_RESPONSE_FIELDS.responseSummary]))
        : "",
    submittedAt: new Date(created).toISOString(),
  };
};

function lookupId(value: unknown, fallback: unknown): number | undefined {
  const objectValue = value && typeof value === "object"
    ? value as { Id?: unknown }
    : undefined;
  const candidate = objectValue?.Id ?? fallback;
  if (typeof candidate === "number" && candidate > 0) return candidate;
  if (typeof candidate === "string" && candidate.trim() && Number(candidate) > 0) {
    return Number(candidate);
  }
  return undefined;
}
