import type { IFormFieldDefinition } from "../../models/formField";
import { assertSafePlainText } from "./safeContentPolicy";

const FIELD_CODE_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;

const hasValidPattern = (pattern: string): boolean => {
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
};

/**
 * Keep the default value shape aligned with the logical field type when a
 * designer changes Choice <-> MultiChoice.
 */
export const normalizeDefaultValueForFieldType = (
  type: IFormFieldDefinition["type"],
  value: unknown,
): unknown => {
  if (type === "Choice" && Array.isArray(value)) {
    return value.length > 0 ? value[0] : undefined;
  }
  if (type === "MultiChoice" && value !== undefined && value !== null && !Array.isArray(value)) {
    return [value];
  }
  return value;
};

export const validateFieldDefinitions = (
  fields: readonly IFormFieldDefinition[],
): readonly string[] => {
  const findings: string[] = [];
  const codes: Record<string, boolean> = {};
  const orders: Record<string, boolean> = {};

  fields.forEach((field) => {
    const code = field.fieldCode.trim();
    const normalizedCode = code.toLowerCase();
    if (!FIELD_CODE_PATTERN.test(code)) {
      findings.push(`${field.fieldCode || "Trường"} có FieldCode không hợp lệ.`);
    } else if (codes[normalizedCode]) {
      findings.push(`FieldCode '${code}' bị trùng.`);
    }
    codes[normalizedCode] = true;

    if (!field.label.trim()) findings.push(`${code || "Trường"} phải có nhãn hiển thị.`);
    if (!Number.isInteger(field.displayOrder) || field.displayOrder < 1) {
      findings.push(`${code || "Trường"} phải có DisplayOrder là số nguyên dương.`);
    } else if (orders[String(field.displayOrder)]) {
      findings.push(`DisplayOrder '${field.displayOrder}' bị trùng.`);
    }
    orders[String(field.displayOrder)] = true;

    if (
      (field.type === "Choice" || field.type === "MultiChoice") &&
      (!field.choices || field.choices.length === 0)
    ) {
      findings.push(`${code || "Trường"} phải có ít nhất một lựa chọn.`);
    }
    if (
      field.type === "Choice" &&
      field.defaultValue !== undefined &&
      field.defaultValue !== null &&
      typeof field.defaultValue !== "string"
    ) {
      findings.push(`${code || "Trường"} Choice phải có giá trị mặc định đơn.`);
    }
    if (
      field.type === "MultiChoice" &&
      field.defaultValue !== undefined &&
      field.defaultValue !== null &&
      !Array.isArray(field.defaultValue)
    ) {
      findings.push(`${code || "Trường"} MultiChoice phải có giá trị mặc định dạng danh sách.`);
    }
    if (
      field.type === "Choice" &&
      typeof field.defaultValue === "string" &&
      field.defaultValue.trim()
    ) {
      if (!field.choices || field.choices.indexOf(field.defaultValue.trim()) < 0) {
        findings.push(`${code || "Trường"} có giá trị mặc định không nằm trong danh sách lựa chọn.`);
      }
    }
    if (field.type === "MultiChoice" && Array.isArray(field.defaultValue)) {
      const invalidDefaults = (field.defaultValue as string[]).filter(
        (val) => !field.choices || field.choices.indexOf(val) < 0
      );
      if (invalidDefaults.length > 0) {
        findings.push(`${code || "Trường"} chứa giá trị mặc định không thuộc danh sách lựa chọn.`);
      }
    }
    if (field.validation?.pattern && !hasValidPattern(field.validation.pattern)) {
      findings.push(`${code || "Trường"} có biểu thức kiểm tra không hợp lệ.`);
    }
    if (
      field.validation?.minLength !== undefined &&
      field.validation?.maxLength !== undefined &&
      field.validation.minLength > field.validation.maxLength
    ) {
      findings.push(`${code || "Trường"} có độ dài tối thiểu lớn hơn độ dài tối đa.`);
    }
    if (
      field.validation?.min !== undefined &&
      field.validation?.max !== undefined &&
      field.validation.min > field.validation.max
    ) {
      findings.push(`${code || "Trường"} có giá trị tối thiểu lớn hơn giá trị tối đa.`);
    }

    try {
      assertSafePlainText(field.label);
      if (field.helpText) assertSafePlainText(field.helpText);
    } catch (error) {
      findings.push(error instanceof Error ? error.message : `${code || "Trường"} chứa nội dung không an toàn.`);
    }
  });

  return findings;
};

export const sortFieldDefinitions = (
  fields: readonly IFormFieldDefinition[],
): readonly IFormFieldDefinition[] =>
  fields.slice().sort((left, right) => left.displayOrder - right.displayOrder);
