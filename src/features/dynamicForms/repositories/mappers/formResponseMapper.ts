import type {
  FormAnswers,
  IFormResponse,
} from "../../models/formResponse";
import { parseTemplateCodeVersionKey } from "../../services/policies/templateVersionPolicy";
import { FORM_RESPONSE_FIELDS } from "../frmSharePointSchema";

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
    const parsed = JSON.parse(value);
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
  const ticketId = item[FORM_RESPONSE_FIELDS.ticketId];
  if (typeof itemId !== "number" || typeof ticketId !== "number") {
    throw new Error("Dữ liệu phản hồi thiếu định danh.");
  }
  let identity: ReturnType<typeof parseTemplateCodeVersionKey>;
  try {
    identity = parseTemplateCodeVersionKey(
      readRequiredString(item, FORM_RESPONSE_FIELDS.templateCodeVersion),
    );
  } catch {
    throw new Error("Khóa phiên bản mẫu của phản hồi không hợp lệ.");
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
        ? String(item[FORM_RESPONSE_FIELDS.responseSummary])
        : "",
    submittedAt: new Date(created).toISOString(),
  };
};
