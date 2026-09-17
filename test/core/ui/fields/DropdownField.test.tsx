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

  it("renders status badge in option rows and trigger button when selected", () => {
    const onChange = jest.fn();
    const options = [
      { value: "prj1", label: "Dự án Metro 5G" },
      { value: "prj2", label: "Dự án Metro HCM 2020", badge: "Hết hạn" },
    ];

    const renderer = create(
      <DropdownField
        label="Dự án"
        options={options}
        value="prj2"
        onChange={onChange}
      />,
      {
        createNodeMock: (element) => {
          if (element.type === "div") {
            return { clientWidth: 320 };
          }
          return null;
        },
      },
    );

    // Verify badge in selected trigger button
    const toggleButton = renderer.root.findByType("button");
    const json = JSON.stringify(renderer.toJSON());
    expect(json).toContain("Dự án Metro HCM 2020");
    expect(json).toContain("Hết hạn");

    // Open dropdown to verify option rows
    act(() => {
      toggleButton.props.onClick();
    });

    const callout = renderer.root.findByType("fluent-callout");
    expect(callout).toBeDefined();

    // Verify both items rendered
    const optionButtons = callout.findAll((el) => el.props.role === "option");
    expect(optionButtons).toHaveLength(2);

    // Verify callout contains label and badge
    const calloutJson = JSON.stringify(renderer.toJSON());
    expect(calloutJson).toContain("Dự án Metro HCM 2020");
    expect(calloutJson).toContain("Hết hạn");

    renderer.unmount();
  });
});
