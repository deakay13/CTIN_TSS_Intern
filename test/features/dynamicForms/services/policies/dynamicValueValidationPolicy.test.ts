import type { IFormFieldDefinition } from "@features/dynamicForms";
import { validateFormAnswers } from "@features/dynamicForms/services/policies/dynamicValueValidationPolicy";

const field = (
  type: IFormFieldDefinition["type"],
  overrides: Partial<IFormFieldDefinition> = {},
): IFormFieldDefinition => ({
  fieldCode: `Field${type}`,
  label: type,
  type,
  required: true,
  displayOrder: 1,
  ...overrides,
});

describe("dynamicValueValidationPolicy", () => {
  it("validates representative values for all ten supported field types", () => {
    const cases: Array<[IFormFieldDefinition, unknown]> = [
      [field("SingleLine"), "text"],
      [field("MultipleLines"), "long text"],
      [field("Choice", { choices: ["A"] }), "A"],
      [field("MultiChoice", { choices: ["A", "B"] }), ["A", "B"]],
      [field("Number"), 3],
      [field("DateTime"), "2026-07-29T00:00:00.000Z"],
      [field("YesNo"), true],
      [field("User"), "support@example.com"],
      [field("Url"), "https://example.com"],
      [field("AttachmentLink"), "https://example.com/evidence.txt"],
    ];

    cases.forEach(([definition, value]) => {
      expect(validateFormAnswers(
        [definition],
        { [definition.fieldCode]: value as never },
      )).toEqual([]);
    });
  });

  it("rejects incompatible values for all ten supported field types", () => {
    const cases: Array<[IFormFieldDefinition, unknown]> = [
      [field("SingleLine"), 1],
      [field("MultipleLines"), false],
      [field("Choice", { choices: ["A"] }), "B"],
      [field("MultiChoice", { choices: ["A"] }), ["B"]],
      [field("Number"), "3"],
      [field("DateTime"), "not-a-date"],
      [field("YesNo"), "yes"],
      [field("User"), true],
      [field("Url"), "javascript:alert(1)"],
      [field("AttachmentLink"), "file:///evidence.txt"],
    ];

    cases.forEach(([definition, value]) => {
      expect(validateFormAnswers(
        [definition],
        { [definition.fieldCode]: value as never },
      )[0]).toMatchObject({
        fieldCode: definition.fieldCode,
        code: "INVALID_TYPE",
      });
    });
  });

  it("reports an invalid legacy regex as a finding instead of crashing runtime", () => {
    expect(validateFormAnswers(
      [field("SingleLine", { validation: { pattern: "[" } })],
      { FieldSingleLine: "value" },
    )).toEqual([
      expect.objectContaining({ code: "INVALID_PATTERN_CONFIGURATION" }),
    ]);
  });

  it("reports length and regex findings independently for configured text", () => {
    expect(validateFormAnswers(
      [field("SingleLine", { validation: { maxLength: 1, pattern: "^A$" } })],
      { FieldSingleLine: "ăd" },
    )).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "MAX_LENGTH" }),
      expect.objectContaining({ code: "PATTERN" }),
    ]));
  });
});
