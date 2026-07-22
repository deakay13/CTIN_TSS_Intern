import * as React from "react";
import { create } from "react-test-renderer";
import CustomTextField from "../../../../src/core/ui/fields/CustomTextField";

describe("CustomTextField trailingAction", () => {
  it("renders a trailing action inside the input shell", () => {
    const renderer = create(
      React.createElement(CustomTextField, {
        label: "Mã nội bộ",
        value: "DHR22",
        trailingAction: React.createElement(
          "button",
          { type: "button", "data-testid": "trailing-action" },
          "Sinh lại tự động",
        ),
      }),
    );

    const shell = renderer.root.findByProps({ "data-input-with-trailing-action": true });
    expect(shell.findByProps({ "data-testid": "trailing-action" })).toBeDefined();
    expect(shell.findByType("input").props.value).toBe("DHR22");
    renderer.unmount();
  });

  it("keeps the existing direct input structure without a trailing action", () => {
    const renderer = create(
      React.createElement(CustomTextField, { label: "Tên", value: "TSS" }),
    );

    const input = renderer.root.findByType("input");
    expect(input.parent?.type).toBe("div");
    expect(
      input.parent?.findAllByProps({ "data-input-with-trailing-action": true }),
    ).toHaveLength(0);
    renderer.unmount();
  });
});
