import * as React from "react";
import { create, type ReactTestRenderer } from "react-test-renderer";

jest.mock("@core/ui", () => {
  const ReactModule = require("react") as typeof React;
  return {
    Modal: ({ children, footer, title, isOpen }: {
      readonly children?: React.ReactNode;
      readonly footer?: React.ReactNode;
      readonly title?: string;
      readonly isOpen?: boolean;
    }) => isOpen ? ReactModule.createElement("div", { "data-testid": "modal" },
      ReactModule.createElement("h2", undefined, title),
      children,
      footer,
    ) : null,
  };
});


import { DefaultButton, PrimaryButton, Stack, initializeIcons } from "@fluentui/react";

import ReportExportConfirmDialog from "../../../../src/features/reporting/components/phase3/ReportExportConfirmDialog";

initializeIcons(undefined, { disableWarnings: true });

if (typeof globalThis.window === "undefined") {
  Object.assign(globalThis, {
    window: { addEventListener: jest.fn(), innerWidth: 1025, removeEventListener: jest.fn() },
  });
}

const textContent = (value: unknown): string => {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(textContent).join("");
  if (typeof value === "object" && value !== null && "children" in value) {
    return textContent((value as { children?: unknown }).children);
  }
  return "";
};

const renderDialog = (viewportWidth?: number): ReactTestRenderer => create(
  React.createElement(ReportExportConfirmDialog, {
    isExporting: false,
    isOpen: true,
    format: "xlsx",
    onCancel: jest.fn(),
    onConfirm: jest.fn(),
    rowCount: 125,
    reportType: "Workload",
    viewportWidth,
  }),
);

describe("ReportExportConfirmDialog", () => {
  it("shows selected format, report type, row count, scope reminder, Cancel and Export", () => {
    const renderer = renderDialog();
    const buttons = renderer.root.findAllByType(DefaultButton).concat(renderer.root.findAllByType(PrimaryButton));

    expect(textContent(renderer.toJSON())).toContain("125 dòng");
    expect(textContent(renderer.toJSON())).toContain("Excel (.xlsx)");
    expect(textContent(renderer.toJSON())).toContain("Khối lượng công việc");
    expect(textContent(renderer.toJSON())).toContain("phạm vi dữ liệu hiện tại");
    expect(buttons.map((button) => button.props.text)).toEqual(expect.arrayContaining(["Hủy", "Xuất"]));
  });

  it("shows correct label for SlaRisk report type", () => {
    const renderer = create(
      React.createElement(ReportExportConfirmDialog, {
        isExporting: false,
        isOpen: true,
        format: "xlsx",
        onCancel: jest.fn(),
        onConfirm: jest.fn(),
        rowCount: 42,
        reportType: "SlaRisk",
      }),
    );
    expect(textContent(renderer.toJSON())).toContain("42 dòng");
    expect(textContent(renderer.toJSON())).toContain("Nguy cơ vi phạm SLA");
  });

  it("keeps the dialog actions focusable but disables duplicate confirmation while exporting", () => {
    const renderer = create(React.createElement(ReportExportConfirmDialog, {
      isExporting: true,
      isOpen: true,
      format: "xlsx",
      onCancel: jest.fn(),
      onConfirm: jest.fn(),
      rowCount: 125,
      reportType: "Dashboard",
    }));
    const buttons = renderer.root.findAllByType(DefaultButton).concat(renderer.root.findAllByType(PrimaryButton));

    expect(buttons.every((button) => button.props.disabled === true)).toBe(true);
    expect(textContent(renderer.toJSON())).toContain("Đang xuất...");
  });

  it.each([
    [768, "mobile", false, false],
    [769, "tablet", true, true],
    [1024, "tablet", true, true],
    [1025, "desktop", true, false],
  ])("stacks or wraps the dialog actions at the exact %ipx %s breakpoint", (width, expectedMode, horizontal, wrap) => {
    const renderer = renderDialog(width);
    const actions = renderer.root.findAllByType(Stack)
      .find((stack) => stack.props["data-responsive-actions"] === "export-confirm")!;

    expect(renderer.root.findByProps({ "data-layout-mode": expectedMode })).toBeDefined();
    expect(actions.props.horizontal).toBe(horizontal);
    expect(actions.props.wrap).toBe(wrap);
  });
});
