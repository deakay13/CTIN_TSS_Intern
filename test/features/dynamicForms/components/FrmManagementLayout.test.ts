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

  it("switches to the compact hierarchy from the actual container width", () => {
    const originalResizeObserver = global.ResizeObserver;
    let observedCallback: ResizeObserverCallback | undefined;
    let containerWidth = 640;
    const disconnect = jest.fn();

    global.ResizeObserver = class {
      public constructor(callback: ResizeObserverCallback) {
        observedCallback = callback;
      }

      public observe(): void {
        // The component reads the current width before observing.
      }

      public unobserve(): void {
        // Not used by the component.
      }

      public disconnect(): void {
        disconnect();
      }
    };

    try {
      let renderer: ReturnType<typeof create>;
      act(() => {
        renderer = create(React.createElement(
          FrmManagementLayout,
          {
            activeArea: "templates",
            onTemplates: jest.fn(),
            onEmailTemplates: jest.fn(),
            children: React.createElement("div", null, "Nội dung"),
          },
        ), {
          createNodeMock: () => ({
            getBoundingClientRect: () => ({ width: containerWidth }),
          }),
        });
      });

      const getShellClassName = (): string =>
        renderer.root.findAllByType("section")[0].props.className;

      expect(getShellClassName()).toContain("compactShell");

      containerWidth = 641;
      act(() => {
        observedCallback?.([], {} as ResizeObserver);
      });
      expect(getShellClassName()).not.toContain("compactShell");

      act(() => {
        renderer.unmount();
      });
      expect(disconnect).toHaveBeenCalledTimes(1);
    } finally {
      global.ResizeObserver = originalResizeObserver;
    }
  });

  it("announces the active area in the breadcrumb and exposes compact navigation state", () => {
    const renderer = create(React.createElement(
      FrmManagementLayout,
      {
        activeArea: "email",
        onTemplates: jest.fn(),
        onEmailTemplates: jest.fn(),
        children: React.createElement("div", null, "Nội dung"),
      },
    ));

    const currentLabels = renderer.root
      .findAllByProps({ "aria-current": "page" })
      .filter((node) => node.type === "span");
    expect(currentLabels[0].children).toEqual(["Mẫu email"]);
    const compactToggle = renderer.root.findByProps({
      "aria-controls": "frm-active-management-content",
    });
    expect(compactToggle.props["aria-expanded"]).toBe(true);
    renderer.unmount();
  });
});
