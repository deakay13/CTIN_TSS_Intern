/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { create } from "react-test-renderer";

const mockMobileActionHost = {
  state: {
    activeOwnerKey: "tickets:detail:7",
    actions: [
      {
        id: "tickets:detail:7:back",
        label: "Quay lại danh sách",
        iconName: "Back",
        intent: "neutral",
        onInvoke: jest.fn(),
      },
      {
        id: "tickets:detail:7:customize",
        label: "Tùy chỉnh thao tác",
        iconName: "Settings",
        intent: "neutral",
        onInvoke: jest.fn(),
      },
      {
        id: "tickets:detail:7:status",
        label: "Chuyển sang chờ",
        iconName: "Sync",
        intent: "primary",
        onInvoke: jest.fn(),
      },
    ],
    isMenuOpen: true,
  },
  setMenuOpen: jest.fn(),
  toggleMenu: jest.fn(),
};

jest.mock("@fluentui/react", () => {
  const ReactRenderer = require("react");
  return {
    DefaultButton: (props: any) => ReactRenderer.createElement("default-button", props, props.text, props.children),
    IconButton: (props: any) => ReactRenderer.createElement("icon-button", props),
    PrimaryButton: (props: any) => ReactRenderer.createElement("primary-button", props, props.text, props.children),
    Spinner: (props: any) => ReactRenderer.createElement("spinner", props),
    SpinnerSize: { small: "small", xSmall: "xSmall" },
    keyframes: () => "mobile-action-list-enter",
    mergeStyleSets: (styles: Record<string, unknown>) => Object.keys(styles).reduce<Record<string, string>>((result, key) => {
      result[key] = key;
      return result;
    }, {}),
  };
});

jest.mock("@core/hooks", () => ({
  useIsMobile: () => true,
}));

jest.mock("react-router-dom", () => ({
  useLocation: () => ({ pathname: "/tickets/7", search: "" }),
}));

jest.mock("@features/layout/dynamicActions/MobileActionProvider", () => ({
  useMobileActions: () => mockMobileActionHost,
}));

import {
  getVisibleLauncherActions,
  MobileActionLauncher,
} from "@features/layout/dynamicActions/MobileActionLauncher";

describe("MobileActionLauncher", () => {
  it("keeps every selected action visible by default", () => {
    const actions = Array.from({ length: 6 }, (_, index) => ({
      id: String(index),
      label: String(index),
      iconName: "Add",
      onInvoke: jest.fn(),
    }));

    expect(getVisibleLauncherActions(actions)).toHaveLength(6);
  });

  it("renders back and selected workflow actions as Fluent floating buttons", () => {
    const renderer = create(<MobileActionLauncher />);
    const neutralButtons = renderer.root.findAllByType("default-button");
    const backButton = neutralButtons[0];
    const customizeButton = neutralButtons[1];
    const statusButton = renderer.root.findByType("primary-button");

    expect(backButton.props.text).toBe("Quay lại danh sách");
    expect(backButton.props.iconProps).toEqual({ iconName: "Back" });
    expect(backButton.props.styles.root.borderRadius).toBe(24);
    expect(customizeButton.props.text).toBe("Tùy chỉnh thao tác");
    expect(customizeButton.props.onClick).toBeDefined();
    expect(statusButton.props.text).toBe("Chuyển sang chờ");
    expect(statusButton.props.iconProps).toEqual({ iconName: "Sync" });
    expect(statusButton.props.styles.root.borderRadius).toBe(24);
  });
});
