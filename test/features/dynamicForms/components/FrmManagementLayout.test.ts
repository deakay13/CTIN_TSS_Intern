import * as React from "react";
import { act, create } from "react-test-renderer";
import { FrmManagementLayout } from "@features/dynamicForms/components/FrmManagementLayout/FrmManagementLayout";

describe("FrmManagementLayout", () => {
  it("renders children content inside the management layout container", () => {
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

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("Nội dung catalog");
    expect(renderer.root.findByProps({ id: "frm-active-management-content" })).toBeDefined();
    // Both FRM management areas are available from the shared header.
    expect(output).not.toContain("Trường biểu mẫu");
    expect(output).not.toContain("Biến email");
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

  it("renders active management content correctly", () => {
    const renderer = create(React.createElement(
      FrmManagementLayout,
      {
        activeArea: "email",
        onTemplates: jest.fn(),
        onEmailTemplates: jest.fn(),
        children: React.createElement("div", null, "Nội dung email"),
      },
    ));

    expect(renderer.root.findByProps({ id: "frm-active-management-content" })).toBeDefined();
    renderer.unmount();
  });
});
