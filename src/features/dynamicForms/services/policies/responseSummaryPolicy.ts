import type { IFormFieldDefinition } from "../../models/formField";
import type { FormAnswers, FormAnswerValue } from "../../models/formResponse";

const formatSingleAnswerValue = (value: FormAnswerValue): string => {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value === "boolean") return value ? "Có" : "Không";
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
};

export const formatResponseSummary = (
  fields: readonly IFormFieldDefinition[],
  answers: FormAnswers,
): string => {
  const parts: string[] = [];

  fields.forEach((field) => {
    const rawValue = answers[field.fieldCode];
    const formatted = formatSingleAnswerValue(rawValue);
    if (formatted !== "") {
      parts.push(`${field.label}: ${formatted}`);
    }
  });

  return parts.join(" | ");
};

export const formatResponseJson = (answers: FormAnswers): string => {
  try {
    return JSON.stringify(answers, null, 2);
  } catch (_error) {
    return "{}";
  }
};
