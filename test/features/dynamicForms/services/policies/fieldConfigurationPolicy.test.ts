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

    expect(findings.join(" ")).toContain("duplicated");
  });
});
