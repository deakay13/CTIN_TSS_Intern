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

/**
 * Remove validation rules that no longer belong to the selected field type.
 * This prevents hidden Text/Number rules from blocking a Choice field after
 * the designer changes its type.
 */
export const normalizeValidationForFieldType = (
  type: IFormFieldDefinition["type"],
  validation: IFormFieldDefinition["validation"],
): IFormFieldDefinition["validation"] => {
  if (!validation) return undefined;
  if (type === "SingleLine" || type === "MultipleLines") {
    const normalized = {
      minLength: validation.minLength,
      maxLength: validation.maxLength,
      pattern: validation.pattern,
    };
    return Object.values(normalized).some((value) => value !== undefined)
      ? normalized
      : undefined;
  }
  if (type === "Number") {
    const normalized = {
      min: validation.min,
      max: validation.max,
    };
    return Object.values(normalized).some((value) => value !== undefined)
      ? normalized
      : undefined;
  }
  return undefined;
};

export const validateFieldDefinitions = (
  fields: readonly IFormFieldDefinition[],
): readonly string[] => {
  const findings: string[] = [];
  const codes: Record<string, boolean> = {};
  const orders: Record<string, boolean> = {};

  fields.forEach((field) => {
    const code = field.fieldCode.trim();
    const fieldName = field.label.trim() || code || "Trường chưa đặt tên";
    const normalizedCode = code.toLowerCase();
    if (!FIELD_CODE_PATTERN.test(code)) {
      findings.push(`Mã trường của '${fieldName}' không hợp lệ.`);
    } else if (codes[normalizedCode]) {
      findings.push(`Mã trường '${code}' bị trùng.`);
    }
    codes[normalizedCode] = true;

    if (!field.label.trim()) findings.push(`Trường '${code || "chưa đặt mã"}' phải có nhãn hiển thị.`);
    if (!Number.isInteger(field.displayOrder) || field.displayOrder < 1) {
      findings.push(`Thứ tự hiển thị của '${fieldName}' phải là số nguyên dương.`);
    } else if (orders[String(field.displayOrder)]) {
      findings.push(`Thứ tự hiển thị '${field.displayOrder}' bị trùng.`);
    }
    orders[String(field.displayOrder)] = true;

    if (
      (field.type === "Choice" || field.type === "MultiChoice") &&
      (!field.choices || field.choices.length === 0)
    ) {
      findings.push(`Trường '${fieldName}' phải có ít nhất một lựa chọn.`);
    }
    if (
      field.type === "Choice" &&
      field.defaultValue !== undefined &&
      field.defaultValue !== null &&
      typeof field.defaultValue !== "string"
    ) {
      findings.push(`Trường lựa chọn đơn '${fieldName}' phải có một giá trị mặc định.`);
    }
    if (
      field.type === "MultiChoice" &&
      field.defaultValue !== undefined &&
      field.defaultValue !== null &&
      !Array.isArray(field.defaultValue)
    ) {
      findings.push(`Trường nhiều lựa chọn '${fieldName}' phải có giá trị mặc định dạng danh sách.`);
    }
    if (
      field.type === "Choice" &&
      typeof field.defaultValue === "string" &&
      field.defaultValue.trim()
    ) {
      if (!field.choices || field.choices.indexOf(field.defaultValue.trim()) < 0) {
        findings.push(`Giá trị mặc định của '${fieldName}' không nằm trong danh sách lựa chọn.`);
      }
    }
    if (field.type === "MultiChoice" && Array.isArray(field.defaultValue)) {
      const invalidDefaults = (field.defaultValue as string[]).filter(
        (val) => !field.choices || field.choices.indexOf(val) < 0
      );
      if (invalidDefaults.length > 0) {
        findings.push(`Giá trị mặc định của '${fieldName}' không thuộc danh sách lựa chọn.`);
      }
    }
    const isText = field.type === "SingleLine" || field.type === "MultipleLines";
    if (isText && field.validation?.pattern && !hasValidPattern(field.validation.pattern)) {
      findings.push(`Biểu thức kiểm tra của '${fieldName}' không hợp lệ.`);
    }
    if (
      isText &&
      field.validation?.minLength !== undefined &&
      field.validation?.maxLength !== undefined &&
      field.validation.minLength > field.validation.maxLength
    ) {
      findings.push(`Độ dài tối thiểu của '${fieldName}' lớn hơn độ dài tối đa.`);
    }
    if (
      field.type === "Number" &&
      field.validation?.min !== undefined &&
      field.validation?.max !== undefined &&
      field.validation.min > field.validation.max
    ) {
      findings.push(`Giá trị tối thiểu của '${fieldName}' lớn hơn giá trị tối đa.`);
    }

    try {
      assertSafePlainText(field.label);
      if (field.helpText) assertSafePlainText(field.helpText);
    } catch (error) {
      findings.push(error instanceof Error ? error.message : `Trường '${fieldName}' chứa nội dung không an toàn.`);
    }
  });

  return findings;
};

export const sortFieldDefinitions = (
  fields: readonly IFormFieldDefinition[],
): readonly IFormFieldDefinition[] =>
  fields.slice().sort((left, right) => left.displayOrder - right.displayOrder);
