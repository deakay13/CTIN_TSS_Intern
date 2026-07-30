import type {
  FormAnswers,
  IFormResponse,
} from "../../models/formResponse";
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

const parseTemplateVersion = (
  value: string,
): { templateCode: string; version: number } => {
  const separator = value.lastIndexOf("::");
  if (separator <= 0) {
    throw new Error("Khóa phiên bản mẫu của phản hồi không hợp lệ.");
  }
  const version = Number(value.slice(separator + 2));
  if (!Number.isInteger(version) || version < 1) {
    throw new Error("Khóa phiên bản mẫu của phản hồi không hợp lệ.");
  }
  return {
    templateCode: value.slice(0, separator),
    version,
  };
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
  const identity = parseTemplateVersion(
    readRequiredString(item, FORM_RESPONSE_FIELDS.templateCodeVersion),
  );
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

