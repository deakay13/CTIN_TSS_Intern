import * as React from "react";
import { act, create } from "react-test-renderer";
import DropdownField from "../../../../src/core/ui/fields/DropdownField";

jest.mock("@fluentui/react/lib/Icon", () => ({
  Icon: (props: any) => require("react").createElement("span", props),
}));

jest.mock("@fluentui/react", () => {
  const ReactRenderer = require("react");
  return {
    Callout: (props: any) => ReactRenderer.createElement("fluent-callout", props, props.children),
    DirectionalHint: {
      bottomLeftEdge: 0,
    },
  };
});

describe("DropdownField", () => {
  it("renders search input with autoFocus and sets initial focus on Callout when opened and searchable", () => {
    const onChange = jest.fn();
    const options = [
      { value: "emp1", label: "Nguyễn Văn A" },
      { value: "emp2", label: "Trần Thị B" },
    ];

    const renderer = create(
      <DropdownField
        label="Tìm nhân viên"
        searchable
        searchPlaceholder="Tìm theo tên hoặc email..."
        options={options}
        onChange={onChange}
      />,
      {
        createNodeMock: (element) => {
          if (element.type === "div") {
            return { clientWidth: 240 };
          }
          return null;
        },
      },
    );

    const toggleButton = renderer.root.findByType("button");
    act(() => {
      toggleButton.props.onClick();
    });

    const callout = renderer.root.findByType("fluent-callout");
    expect(callout).toBeDefined();
    expect(callout.props.setInitialFocus).toBe(true);
    expect(callout.props.onPositioned).toBeDefined();

    const searchInput = renderer.root.findByType("input");
    expect(searchInput.props.autoFocus).toBe(true);
    expect(searchInput.props.placeholder).toBe("Tìm theo tên hoặc email...");

    renderer.unmount();
  });
});
