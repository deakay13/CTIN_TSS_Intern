import * as React from "react";
import { create } from "react-test-renderer";
import { initializeIcons } from "@fluentui/react/lib/Icons";
import { ResponsiveMode, setResponsiveMode } from "@fluentui/react";
import {
  FORM_FIELD_TYPES,
  type IFormFieldDefinition,
} from "@features/dynamicForms";
import { DynamicFieldRenderer } from "@features/dynamicForms/components/DynamicFieldRenderer/DynamicFieldRenderer";

beforeAll(() => {
  initializeIcons(undefined, { disableWarnings: true });
  setResponsiveMode(ResponsiveMode.large);
});

describe("DynamicFieldRenderer", () => {
  it("renders each of the ten supported field types without constructing data dependencies", () => {
    FORM_FIELD_TYPES.forEach((type, index) => {
      const field: IFormFieldDefinition = {
        fieldCode: `Field${index}`,
        label: type,
        type,
        required: index % 2 === 0,
        displayOrder: index + 1,
        choices: type === "Choice" || type === "MultiChoice" ? ["A", "B"] : undefined,
      };
      const renderer = create(React.createElement(DynamicFieldRenderer, {
        field,
        value: undefined,
        onChange: jest.fn(),
      }));

      expect(renderer.root.findAllByProps({ label: type }).length).toBeGreaterThan(0);
      renderer.unmount();
    });
  });

  it("renders configured help text below Choice and MultiChoice controls", () => {
    (["Choice", "MultiChoice"] as const).forEach((type) => {
      const renderer = create(React.createElement(DynamicFieldRenderer, {
        field: {
          fieldCode: `${type}Help`,
          label: type,
          type,
          required: false,
          displayOrder: 1,
          choices: ["A", "B"],
          helpText: `Hướng dẫn ${type}`,
        },
        value: undefined,
        onChange: jest.fn(),
      }));

      expect(JSON.stringify(renderer.toJSON())).toContain(`Hướng dẫn ${type}`);
      renderer.unmount();
    });
  });
});
