import * as React from "react";
import { act, create } from "react-test-renderer";
import {
  Dropdown,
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
  it("keeps invalid input in the panel and creates only a valid Draft", () => {
    const onCreate = jest.fn();
    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(React.createElement(FormTemplateDraftPanel, {
        open: true,
        onDismiss: jest.fn(),
        onCreate,
      }));
    });

    act(() => {
      renderer.root.findByType(PrimaryButton).props.onClick();
    });
    expect(onCreate).not.toHaveBeenCalled();
    expect(renderer.root.findAllByType(TextField)
      .find((field) => field.props.label === "Mã mẫu")?.props.errorMessage)
      .toBe("Nhập mã mẫu.");

    const field = (label: string) => renderer.root.findAllByType(TextField)
      .find((candidate) => candidate.props.label === label)!;
    const dropdown = (label: string) => renderer.root.findAllByType(Dropdown)
      .find((candidate) => candidate.props.label === label)!;

    act(() => {
      field("Mã mẫu").props.onChange(undefined, "close-vnpt");
      field("Tên mẫu").props.onChange(undefined, "Đóng yêu cầu VNPT");
      dropdown("Phạm vi áp dụng").props.onChange(undefined, {
        key: "Project",
        text: "Dự án",
      });
    });
    act(() => {
      renderer.root.findByType(PrimaryButton).props.onClick();
    });
    expect(onCreate).not.toHaveBeenCalled();
    expect(field("Giá trị phạm vi").props.errorMessage)
      .toContain("Dự án");

    act(() => {
      field("Giá trị phạm vi").props.onChange(undefined, "VNPT");
    });
    act(() => {
      renderer.root.findByType(PrimaryButton).props.onClick();
    });
    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({
      templateCode: "CLOSE-VNPT",
      name: "Đóng yêu cầu VNPT",
      scope: { type: "Project", valueKey: "VNPT" },
      priority: 100,
      version: 1,
      status: "Draft",
    }));
    renderer.unmount();
  });

  it("shows a service error inside the panel and lets the user dismiss it", () => {
    const onDismissError = jest.fn();
    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(React.createElement(FormTemplateDraftPanel, {
        open: true,
        error: "Mã mẫu đã tồn tại.",
        onDismiss: jest.fn(),
        onDismissError,
        onCreate: jest.fn(),
      }));
    });

    const message = renderer.root.findByType(MessageBar);
    expect(JSON.stringify(renderer.toJSON())).toContain("Mã mẫu đã tồn tại.");
    message.props.onDismiss();
    expect(onDismissError).toHaveBeenCalledTimes(1);
    renderer.unmount();
  });
});
