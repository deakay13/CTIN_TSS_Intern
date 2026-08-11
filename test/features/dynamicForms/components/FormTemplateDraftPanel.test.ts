import * as React from "react";
import { act, create } from "react-test-renderer";
import {
  MessageBar,
  PrimaryButton,
  TextField,
  initializeIcons,
} from "@fluentui/react";
import { FormTemplateDraftPanel } from "@features/dynamicForms/components/FormTemplateCatalog/FormTemplateDraftPanel";

jest.mock("@fluentui/react", () => {
  const actual = jest.requireActual("@fluentui/react");
  const react = jest.requireActual("react");
  return {
    ...actual,
    Panel: (props: { isOpen: boolean; children?: React.ReactNode }) =>
      props.isOpen
        ? react.createElement("div", { "data-testid": "panel" }, props.children)
        : null,
    Dropdown: (props: object) => react.createElement("mock-dropdown", props),
    TextField: (props: object) => react.createElement("mock-text-field", props),
    PrimaryButton: (props: { text?: string }) =>
      react.createElement("mock-primary-button", props, props.text),
    DefaultButton: (props: { text?: string }) =>
      react.createElement("mock-default-button", props, props.text),
    MessageBar: (props: { children?: React.ReactNode }) =>
      react.createElement("mock-message-bar", props, props.children),
  };
});

beforeAll(() => {
  initializeIcons(undefined, { disableWarnings: true });
});

describe("FormTemplateDraftPanel", () => {
  it("submits UI input without calculating version, status, or normalized code", () => {
    const onCreate = jest.fn();
    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(React.createElement(FormTemplateDraftPanel, {
        open: true,
        onDismiss: jest.fn(),
        onCreate,
      }));
    });

    const codeField = renderer.root.findAllByType(TextField)
      .find((field) => field.props.label === "Mã biểu mẫu")!;
    act(() => {
      codeField.props.onChange(undefined, " tmp01 ");
    });
    act(() => {
      renderer.root.findByType(PrimaryButton).props.onClick();
    });

    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({
      templateCode: " tmp01 ",
      priority: 100,
    }));
    expect(onCreate.mock.calls[0][0]).not.toHaveProperty("version");
    expect(onCreate.mock.calls[0][0]).not.toHaveProperty("status");
    renderer.unmount();
  });

  it("renders field findings received from the ViewModel or Service", () => {
    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(React.createElement(FormTemplateDraftPanel, {
        open: true,
        findings: [{
          code: "INVALID_EFFECTIVE_PERIOD",
          severity: "blocking",
          fieldCode: "EffectiveTo",
          message: "Hiệu lực đến phải muộn hơn Hiệu lực từ.",
        }],
        onDismiss: jest.fn(),
        onCreate: jest.fn(),
      }));
    });

    expect(renderer.root.findAllByType(TextField)
      .find((field) => field.props.label === "Hiệu lực đến")?.props.errorMessage)
      .toBe("Hiệu lực đến phải muộn hơn Hiệu lực từ.");
    renderer.unmount();
  });

  it("shows a service error inside the panel and lets the user dismiss it", () => {
    const onDismissError = jest.fn();
    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(React.createElement(FormTemplateDraftPanel, {
        open: true,
        error: "Mã biểu mẫu đã tồn tại.",
        onDismiss: jest.fn(),
        onDismissError,
        onCreate: jest.fn(),
      }));
    });

    const message = renderer.root.findByType(MessageBar);
    expect(JSON.stringify(renderer.toJSON())).toContain("Mã biểu mẫu đã tồn tại.");
    message.props.onDismiss();
    expect(onDismissError).toHaveBeenCalledTimes(1);
    renderer.unmount();
  });
});
