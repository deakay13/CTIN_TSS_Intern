import type { IFormFieldDefinition } from "@features/dynamicForms";
import {
  normalizeDefaultValueForFieldType,
  normalizeValidationForFieldType,
  validateFieldDefinitions,
} from "@features/dynamicForms/services/policies/fieldConfigurationPolicy";

const field = (
  overrides: Partial<IFormFieldDefinition>,
): IFormFieldDefinition => ({
  fieldCode: "FieldCode",
  label: "Field label",
  type: "SingleLine",
  required: true,
  displayOrder: 1,
  ...overrides,
});

describe("fieldConfigurationPolicy", () => {
  it("rejects duplicate field codes and display orders", () => {
    const findings = validateFieldDefinitions([
      field({ fieldCode: "RootCause", displayOrder: 1 }),
      field({
        fieldCode: "rootcause",
        type: "MultipleLines",
        displayOrder: 1,
      }),
    ]);

    expect(findings.join(" ")).toContain("bị trùng");
  });

  it("rejects invalid Choice and type-specific validation before persistence", () => {
    const findings = validateFieldDefinitions([
      field({
        fieldCode: "Category",
        type: "Choice",
        choices: [],
        validation: { pattern: "[" },
      }),
      field({
        fieldCode: "Description",
        displayOrder: 2,
        validation: { minLength: 20, maxLength: 10 },
      }),
      field({
        fieldCode: "Effort",
        type: "Number",
        displayOrder: 3,
        validation: { min: 10, max: 5 },
      }),
    ]);

    expect(findings).toEqual(expect.arrayContaining([
      expect.stringContaining("ít nhất một lựa chọn"),
      expect.stringContaining("Độ dài tối thiểu"),
      expect.stringContaining("Giá trị tối thiểu"),
    ]));
    expect(findings.join(" ")).not.toContain("Biểu thức kiểm tra của 'Field label'");
  });

  it("requires scalar defaults for Choice and array defaults for MultiChoice", () => {
    const findings = validateFieldDefinitions([
      field({
        fieldCode: "SingleChoice",
        type: "Choice",
        choices: ["A", "B"],
        defaultValue: ["A"],
      }),
      field({
        fieldCode: "ManyChoices",
        type: "MultiChoice",
        displayOrder: 2,
        choices: ["A", "B"],
        defaultValue: "A",
      }),
    ]);

    expect(findings.join(" ")).toContain("lựa chọn đơn");
    expect(findings.join(" ")).toContain("nhiều lựa chọn");
  });

  it("normalizes defaults when switching between Choice and MultiChoice", () => {
    expect(normalizeDefaultValueForFieldType("Choice", ["A", "B"])).toBe("A");
    expect(normalizeDefaultValueForFieldType("MultiChoice", "A")).toEqual(["A"]);
    expect(normalizeDefaultValueForFieldType("Choice", [])).toBeUndefined();
  });

  it("drops hidden Text validation when a field changes to Choice", () => {
    expect(normalizeValidationForFieldType("Choice", {
      minLength: 10,
      maxLength: 1,
      pattern: "[",
    })).toBeUndefined();

    expect(validateFieldDefinitions([field({
      type: "Choice",
      choices: ["A"],
      validation: { minLength: 10, maxLength: 1, pattern: "[" },
    })])).toEqual([]);
  });
});
