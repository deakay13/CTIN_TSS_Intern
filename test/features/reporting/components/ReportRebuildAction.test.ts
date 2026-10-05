import { PrimaryButton, initializeIcons } from "@fluentui/react";
import * as React from "react";
import { create } from "react-test-renderer";

import ReportRebuildAction from "../../../../src/features/reporting/components/ReportRebuildAction";

initializeIcons(undefined, { disableWarnings: true });

describe("ReportRebuildAction", () => {
  it("shows the refresh label and keeps the rebuild action available", () => {
    const onRebuild = jest.fn();
    const renderer = create(React.createElement(ReportRebuildAction, {
      canRebuild: true,
      onRebuild,
    }));
    const button = renderer.root.findByType(PrimaryButton);

    expect(button.props.text).toBe("Tính lại");
    expect(button.props.disabled).toBe(false);

    button.props.onClick();
    expect(onRebuild).toHaveBeenCalledTimes(1);
  });

  it("keeps the refresh label and rotates its icon while rebuilding", () => {
    const renderer = create(React.createElement(ReportRebuildAction, {
      canRebuild: false,
      isLoading: true,
      onRebuild: jest.fn(),
    }));
    const button = renderer.root.findByType(PrimaryButton);

    expect(button.props.text).toBe("Tính lại");
    expect(button.props.disabled).toBe(true);
    expect(button.props.iconProps).toEqual({
      iconName: "Refresh",
      className: expect.any(String),
    });
  });
});
