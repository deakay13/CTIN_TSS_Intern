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
});
