import type { IFormFieldDefinition } from "../../models/formField";
import type { FormAnswerValue, FormAnswers } from "../../models/formResponse";
import type { IFormValidationFinding } from "../../models/runtimeForm";

const isEmpty = (value: FormAnswerValue | undefined): boolean =>
  value === undefined ||
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);

const isStringArray = (value: FormAnswerValue): value is readonly string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

const isValidUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const validateType = (
  field: IFormFieldDefinition,
  value: FormAnswerValue,
): string | undefined => {
  switch (field.type) {
    case "SingleLine":
    case "MultipleLines":
    case "User":
      return typeof value === "string" ? undefined : "must be text";
    case "Choice":
      return typeof value === "string" && !!field.choices?.includes(value)
        ? undefined
        : "must be one of the declared choices";
    case "MultiChoice":
      return isStringArray(value) && value.every((item) => !!field.choices?.includes(item))
        ? undefined
        : "must contain only declared choices";
    case "Number":
      return typeof value === "number" && Number.isFinite(value) ? undefined : "must be a number";
    case "DateTime":
      return typeof value === "string" && !Number.isNaN(new Date(value).getTime())
        ? undefined
        : "must be a valid date/time";
    case "YesNo":
      return typeof value === "boolean" ? undefined : "must be yes or no";
    case "Url":
    case "AttachmentLink":
      return typeof value === "string" && isValidUrl(value) ? undefined : "must be an HTTP(S) URL";
    default:
      return "has an unsupported field type";
  }
};

export const validateFormAnswers = (
  fields: readonly IFormFieldDefinition[],
  answers: FormAnswers,
): readonly IFormValidationFinding[] => {
  const findings: IFormValidationFinding[] = [];
  fields.forEach((field) => {
    const value = answers[field.fieldCode];
    if (isEmpty(value)) {
      if (field.required) {
        findings.push({
          fieldCode: field.fieldCode,
          code: "REQUIRED",
          message: `${field.label} is required.`,
        });
      }
      return;
    }

    const typeError = validateType(field, value as FormAnswerValue);
    if (typeError) {
      findings.push({
        fieldCode: field.fieldCode,
        code: "INVALID_TYPE",
        message: `${field.label} ${typeError}.`,
      });
      return;
    }

    if (typeof value === "string") {
      const validation = field.validation;
      if (validation?.minLength !== undefined && value.length < validation.minLength) {
        findings.push({ fieldCode: field.fieldCode, code: "MIN_LENGTH", message: `${field.label} is too short.` });
      }
      if (validation?.maxLength !== undefined && value.length > validation.maxLength) {
        findings.push({ fieldCode: field.fieldCode, code: "MAX_LENGTH", message: `${field.label} is too long.` });
      }
      if (validation?.pattern && !new RegExp(validation.pattern).test(value)) {
        findings.push({ fieldCode: field.fieldCode, code: "PATTERN", message: `${field.label} has an invalid format.` });
      }
    }
    if (typeof value === "number") {
      if (field.validation?.min !== undefined && value < field.validation.min) {
        findings.push({ fieldCode: field.fieldCode, code: "MIN", message: `${field.label} is below the minimum.` });
      }
      if (field.validation?.max !== undefined && value > field.validation.max) {
        findings.push({ fieldCode: field.fieldCode, code: "MAX", message: `${field.label} exceeds the maximum.` });
      }
    }
  });
  return findings;
};
