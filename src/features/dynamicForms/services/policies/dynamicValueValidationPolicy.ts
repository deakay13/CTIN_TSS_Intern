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
      return typeof value === "string" ? undefined : "phải là văn bản";
    case "Choice":
      return typeof value === "string" && !!field.choices?.includes(value)
        ? undefined
        : "phải thuộc danh sách lựa chọn đã khai báo";
    case "MultiChoice":
      return isStringArray(value) && value.every((item) => !!field.choices?.includes(item))
        ? undefined
        : "chỉ được chứa các lựa chọn đã khai báo";
    case "Number":
      return typeof value === "number" && Number.isFinite(value) ? undefined : "phải là số";
    case "DateTime":
      return typeof value === "string" && !Number.isNaN(new Date(value).getTime())
        ? undefined
        : "phải là ngày/giờ hợp lệ";
    case "YesNo":
      return typeof value === "boolean" ? undefined : "phải là Có hoặc Không";
    case "Url":
    case "AttachmentLink":
      return typeof value === "string" && isValidUrl(value) ? undefined : "phải là URL HTTP(S)";
    default:
      return "có kiểu trường chưa được hỗ trợ";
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
          message: `${field.label} là bắt buộc.`,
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
        findings.push({ fieldCode: field.fieldCode, code: "MIN_LENGTH", message: `${field.label} quá ngắn.` });
      }
      if (validation?.maxLength !== undefined && value.length > validation.maxLength) {
        findings.push({ fieldCode: field.fieldCode, code: "MAX_LENGTH", message: `${field.label} quá dài.` });
      }
      if (validation?.pattern) {
        try {
          if (!new RegExp(validation.pattern).test(value)) {
            findings.push({ fieldCode: field.fieldCode, code: "PATTERN", message: `${field.label} có định dạng không hợp lệ.` });
          }
        } catch {
          findings.push({
            fieldCode: field.fieldCode,
            code: "INVALID_PATTERN_CONFIGURATION",
            message: `${field.label} có cấu hình kiểm tra không hợp lệ.`,
          });
        }
      }
    }
    if (typeof value === "number") {
      if (field.validation?.min !== undefined && value < field.validation.min) {
        findings.push({ fieldCode: field.fieldCode, code: "MIN", message: `${field.label} nhỏ hơn giá trị tối thiểu.` });
      }
      if (field.validation?.max !== undefined && value > field.validation.max) {
        findings.push({ fieldCode: field.fieldCode, code: "MAX", message: `${field.label} vượt quá giá trị tối đa.` });
      }
    }
  });
  return findings;
};
