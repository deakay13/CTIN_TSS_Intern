import type { IFormFieldDefinition } from "../../models/formField";
import { assertSafePlainText } from "./safeContentPolicy";

const FIELD_CODE_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;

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
      findings.push(`${field.fieldCode || "Field"} has an invalid FieldCode.`);
    } else if (codes[normalizedCode]) {
      findings.push(`FieldCode '${code}' is duplicated.`);
    }
    codes[normalizedCode] = true;

    if (!field.label.trim()) findings.push(`${code || "Field"} requires a label.`);
    if (!Number.isInteger(field.displayOrder) || field.displayOrder < 1) {
      findings.push(`${code || "Field"} requires a positive DisplayOrder.`);
    } else if (orders[String(field.displayOrder)]) {
      findings.push(`DisplayOrder '${field.displayOrder}' is duplicated.`);
    }
    orders[String(field.displayOrder)] = true;

    if (
      (field.type === "Choice" || field.type === "MultiChoice") &&
      (!field.choices || field.choices.length === 0)
    ) {
      findings.push(`${code || "Field"} requires at least one choice.`);
    }

    try {
      assertSafePlainText(field.label);
      if (field.helpText) assertSafePlainText(field.helpText);
    } catch (error) {
      findings.push(error instanceof Error ? error.message : `${code || "Field"} is unsafe.`);
    }
  });

  return findings;
};

export const sortFieldDefinitions = (
  fields: readonly IFormFieldDefinition[],
): readonly IFormFieldDefinition[] =>
  fields.slice().sort((left, right) => left.displayOrder - right.displayOrder);
