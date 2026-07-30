import * as React from "react";
import { create } from "react-test-renderer";
import { initializeIcons } from "@fluentui/react/lib/Icons";
import { RuntimeForm } from "@features/dynamicForms/components/DynamicFieldRenderer/RuntimeForm";

jest.mock("@fluentui/react", () => {
  const actual = jest.requireActual("@fluentui/react");
  const react = jest.requireActual("react");
  return {
    ...actual,
    MessageBar: (props: {
      children?: React.ReactNode;
      role?: string;
    }) => react.createElement(
      "mock-message-bar",
      props,
      props.children,
    ),
  };
});

beforeAll(() => {
  initializeIcons(undefined, { disableWarnings: true });
});

describe("RuntimeForm accessibility", () => {
  it("supports native form submit and associates a finding with its field", () => {
    const onSubmit = jest.fn();
    const renderer = create(React.createElement(RuntimeForm, {
      form: {
        template: {
          templateCode: "CLOSE-DEFAULT",
          name: "Biểu mẫu đóng yêu cầu",
          action: "Close",
          scope: { type: "Default" },
          priority: 100,
          version: 1,
          status: "Published",
        },
        fields: [{
          fieldCode: "CustomerConfirmed",
          label: "Khách hàng xác nhận",
          type: "YesNo",
          required: true,
          displayOrder: 1,
          helpText: "Xác nhận trước khi gửi.",
        }],
      },
      answers: {},
      findings: [{
        fieldCode: "CustomerConfirmed",
        code: "REQUIRED",
        message: "Khách hàng xác nhận là bắt buộc.",
      }],
      onChange: jest.fn(),
      onSubmit,
    }));

    const form = renderer.root.findByType("form");
    const preventDefault = jest.fn();
    form.props.onSubmit({ preventDefault });

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(form.props["aria-labelledby"]).toBe("frm-runtime-form-title");
    expect(renderer.root.findAllByProps({ role: "alert" }).length)
      .toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(renderer.toJSON())).toContain("bắt buộc");
    expect(renderer.root.findByProps({
      id: "frm-field-CustomerConfirmed-details",
    })).toBeDefined();
    renderer.unmount();
  });
});
