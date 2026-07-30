import * as React from "react";
import { act, create } from "react-test-renderer";
import { FrmManagementLayout } from "@features/dynamicForms/components/FrmManagementLayout/FrmManagementLayout";

describe("FrmManagementLayout", () => {
  it("keeps the wireframe navigation inside FRM and leaves Variables unavailable", () => {
    const onTemplates = jest.fn();
    const onEmailTemplates = jest.fn();
    const renderer = create(React.createElement(
      FrmManagementLayout,
      {
        activeArea: "templates",
        onTemplates,
        onEmailTemplates,
        children: React.createElement(
          "div",
          { "data-testid": "content" },
          "Nội dung catalog",
        ),
      },
    ));

    const desktopNav = renderer.root.findByProps({
      "aria-label": "Quản lý biểu mẫu động",
    });
    const buttons = desktopNav.findAllByType("button");
    expect(buttons.map((button) => button.children.join(""))).toEqual([
      "Mẫu biểu mẫu",
      "Thiết kế trường",
      "Mẫu email",
      "Biến email",
      "Xem trước",
    ]);
    expect(buttons[3].props.disabled).toBe(true);
    buttons[2].props.onClick();
    expect(onEmailTemplates).toHaveBeenCalledTimes(1);

    const mobileSection = renderer.root.findByProps({
      "aria-controls": "frm-active-management-content",
    });
    expect(mobileSection.props["aria-expanded"]).toBe(true);
    act(() => {
      mobileSection.props.onClick();
    });
    expect(renderer.root.findByProps({
      "aria-controls": "frm-active-management-content",
    }).props["aria-expanded"]).toBe(false);

    const output = JSON.stringify(renderer.toJSON());
    expect(output.indexOf("Nội dung catalog")).toBeLessThan(
      output.indexOf("Khu vực quản lý biểu mẫu"),
    );
    renderer.unmount();
  });
});
