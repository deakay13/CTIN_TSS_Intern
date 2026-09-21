import { Checkbox, DefaultButton, initializeIcons, PrimaryButton } from "@fluentui/react";
import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import PermissionActionPickerPanel from "../../../../src/features/supportAccess/ui/components/PermissionActionPickerPanel";

initializeIcons(undefined, { disableWarnings: true });

const categories = [{ key: "REP", label: "REP — Báo cáo Thống kê" }];
const actionsByCategory = {
  REP: [
    { id: 1, actionCode: "report.view", title: "Xem dashboard và báo cáo", category: "REP" as const },
    { id: 2, actionCode: "report.export", title: "Export báo cáo", category: "REP" as const },
  ],
};

const renderPicker = (
  onApply = jest.fn(),
  onDismiss = jest.fn(),
): { renderer: ReactTestRenderer; onApply: jest.Mock; onDismiss: jest.Mock } => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(PermissionActionPickerPanel, {
      actionsByCategory,
      categories,
      isOpen: true,
      onApply,
      onDismiss,
      value: ["report.view", "report.view"],
    }));
  });
  return { renderer, onApply, onDismiss };
};

describe("PermissionActionPickerPanel", () => {
  it("publishes the unique local draft only when Apply is selected", () => {
    const { renderer, onApply } = renderPicker();
    const exportAction = renderer.root.findAllByType(Checkbox)
      .find((checkbox) => checkbox.props.label === actionsByCategory.REP[1].title)!;

    act(() => exportAction.props.onChange());
    act(() => renderer.root.findByType(PrimaryButton).props.onClick());

    expect(onApply).toHaveBeenCalledWith(["report.view", "report.export"]);
  });

  it("dismisses without publishing checkbox changes when Cancel is selected", () => {
    const { renderer, onApply, onDismiss } = renderPicker();
    const exportAction = renderer.root.findAllByType(Checkbox)
      .find((checkbox) => checkbox.props.label === actionsByCategory.REP[1].title)!;
    const cancelButton = renderer.root.findAllByType(DefaultButton)
      .find((button) => button.props.text === "Hủy thay đổi")!;

    act(() => exportAction.props.onChange());
    act(() => cancelButton.props.onClick());

    expect(onApply).not.toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
