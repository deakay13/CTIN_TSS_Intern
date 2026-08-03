import type { IFormFieldDefinition } from "@features/dynamicForms";
import { validateFieldDefinitions } from "@features/dynamicForms/services/policies/fieldConfigurationPolicy";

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

  it("rejects invalid Choice and validation configuration before persistence", () => {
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
      expect.stringContaining("biểu thức kiểm tra không hợp lệ"),
      expect.stringContaining("độ dài tối thiểu"),
      expect.stringContaining("giá trị tối thiểu"),
    ]));
  });
});
