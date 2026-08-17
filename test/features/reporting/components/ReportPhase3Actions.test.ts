import { DefaultButton, Dropdown, PrimaryButton, ResponsiveMode, Stack, TextField, initializeIcons, setResponsiveMode } from "@fluentui/react";
import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import ReportPhase3Actions from "../../../../src/features/reporting/components/phase3/ReportPhase3Actions";
import ReportExportConfirmDialog from "../../../../src/features/reporting/components/phase3/ReportExportConfirmDialog";
import type { IReportPhase3Services } from "../../../../src/features/reporting/services/createReportPhase3Services";
import type ReportExportService from "../../../../src/features/reporting/services/ReportExportService";
import type ReportSavedViewService from "../../../../src/features/reporting/services/ReportSavedViewService";
import { access, dataset, query, view } from "../helpers/reportPhase3Fixtures";

jest.mock("../../../../src/core", () => {
  const actual = jest.requireActual("../../../../src/core");
  return {
    ...actual,
    SidePanel: (props: { isOpen?: boolean; children?: React.ReactNode }) =>
      props.isOpen ? React.createElement("div", { "data-testid": "side-panel" }, props.children) : null,
  };
});

initializeIcons(undefined, { disableWarnings: true });
setResponsiveMode(ResponsiveMode.large);

class TestAbortController {
  public readonly signal = { aborted: false } as AbortSignal;
  public abort(): void { (this.signal as { aborted: boolean }).aborted = true; }
}

if (typeof globalThis.AbortController === "undefined") {
  Object.assign(globalThis, { AbortController: TestAbortController });
}

if (typeof globalThis.document !== "undefined" && globalThis.document?.body) {
  if (!globalThis.document.body.style) {
    (globalThis.document.body as unknown as Record<string, unknown>).style = {};
  }
}

if (typeof globalThis.window === "undefined") {
  Object.assign(globalThis, {
    window: {
      addEventListener: jest.fn(),
      clearTimeout,
      innerHeight: 768,
      innerWidth: 1025,
      removeEventListener: jest.fn(),
      setTimeout,
    },
  });
}
Object.assign(globalThis.window as unknown as Record<string, unknown>, {
  FabricConfig: { disableFocusRects: true },
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  setTimeout: (callback: () => void) => { callback(); return 0; },
  clearTimeout: () => undefined,
});

const textContent = (value: unknown): string => {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(textContent).join("");
  if (typeof value === "object" && value !== null && "children" in value) {
    return textContent((value as { children?: unknown }).children);
  }
  return "";
};

const createServices = (): IReportPhase3Services => {
  const exportService: jest.Mocked<Pick<ReportExportService, "prepare" | "export">> = {
    prepare: jest.fn().mockRejectedValue(new Error("transient export failure")),
    export: jest.fn(),
  };
  const savedViews: jest.Mocked<Pick<ReportSavedViewService, "list" | "create" | "update" | "restore">> = {
    list: jest.fn().mockResolvedValue([]),
    create: jest.fn().mockResolvedValue(undefined),
    update: jest.fn().mockResolvedValue(undefined),
    restore: jest.fn().mockReturnValue(query),
  };
  return {
    export: exportService as unknown as ReportExportService,
    savedViews: savedViews as unknown as ReportSavedViewService,
  };
};

const renderActions = (
  viewportWidth?: number,
  queries: { readonly savedViewsQuery?: typeof query; readonly exportQuery?: typeof query } = {},
  autoPrepareToken?: number,
): { readonly renderer: ReactTestRenderer; readonly services: IReportPhase3Services } => {
  const services = createServices();
  return {
    services,
    renderer: create(React.createElement(ReportPhase3Actions, {
      access,
      autoPrepareToken,
      onDownload: jest.fn(),
      onRestore: jest.fn(),
      options: {
        assignees: [], customers: [], projects: [], regions: [], severities: [], slaStatuses: [],
        statuses: [], teams: [], ticketTypes: [],
      },
      exportQuery: queries.exportQuery || query,
      savedViewsQuery: queries.savedViewsQuery || query,
      services,
      viewportWidth,
    })),
  };
};

const openExportPanel = async (renderer: ReactTestRenderer): Promise<void> => {
  const exportBtn = renderer.root.findAllByType(PrimaryButton)
    .find((b) => b.props.text === "Xuất báo cáo");
  if (exportBtn) {
    await act(async () => {
      exportBtn.props.onClick();
    });
  }
};

const openSavedPanel = async (renderer: ReactTestRenderer): Promise<void> => {
  const savedBtn = renderer.root.findAllByType(DefaultButton)
    .find((b) => textContent(b.props.text || "").includes("Bộ lọc đã lưu"));
  if (savedBtn) {
    await act(async () => {
      savedBtn.props.onClick();
    });
  }
};

import { CustomTextField, DropdownField } from "../../../../src/core";

describe("ReportPhase3Actions", () => {
  it("shows Saved Views and Excel, PDF export actions", async () => {
    const { renderer } = renderActions();
    await openExportPanel(renderer);
    const format = renderer.root.findByType(DropdownField);

    expect(textContent(renderer.toJSON())).toContain("Bộ lọc đã lưu");
    expect(format.props.options.map((option: { value: string }) => option.value)).toEqual(["xlsx", "print"]);
    expect(renderer.root.findAllByType(PrimaryButton).map((button) => button.props.text)).toContain("Xuất báo cáo");
  });

  it("keeps the chosen file format while a local export error is shown", async () => {
    const { renderer, services } = renderActions();
    await openExportPanel(renderer);
    const format = renderer.root.findByType(DropdownField);
    await act(async () => {
      format.props.onChange("xlsx");
    });
    const exportButton = renderer.root.findAllByType(PrimaryButton)
      .filter((button) => button.props.text === "Xuất báo cáo").pop()!;
    await act(async () => { exportButton.props.onClick(); });

    expect((services.export.prepare as jest.Mock).mock.calls[0][0].format).toBe("xlsx");
    expect(renderer.root.findByType(DropdownField).props.value).toBe("xlsx");
    expect(renderer.root.findByType(ReportExportConfirmDialog).props).toMatchObject({
      format: "xlsx",
      reportType: "Dashboard",
    });
  });

  it("starts the shared export preparation when a report-detail shortcut is activated", async () => {
    const { renderer, services } = renderActions(undefined, {}, 1);

    await act(async () => { await Promise.resolve(); });

    expect(services.export.prepare).toHaveBeenCalledWith(
      expect.objectContaining({ reportType: "Dashboard" }),
      expect.anything(),
    );
    renderer.unmount();
  });

  it("selects the print-friendly PDF option for the existing confirmation flow", async () => {
    const { renderer } = renderActions();
    await openExportPanel(renderer);
    const format = renderer.root.findByType(DropdownField);
    await act(async () => { format.props.onChange("print"); });

    expect(renderer.root.findByType(DropdownField).props.value).toBe("print");
    expect(renderer.root.findByType(ReportExportConfirmDialog).props.format).toBe("print");
  });

  it("exports the displayed report query then saves the independently applied query", async () => {
    const displayedQuery = { ...query, filter: { ...query.filter, customerCodes: ["CUS-DISPLAYED"] } };
    const appliedQuery = { ...query, filter: { ...query.filter, customerCodes: ["CUS-APPLIED"] } };
    const { renderer, services } = renderActions(undefined, {
      exportQuery: displayedQuery,
      savedViewsQuery: appliedQuery,
    });
    (services.savedViews.list as jest.Mock).mockResolvedValue([]);
    (services.savedViews.create as jest.Mock).mockResolvedValue(undefined);

    await openExportPanel(renderer);
    const exportButton = renderer.root.findAllByType(PrimaryButton)
      .filter((button) => button.props.text === "Xuất báo cáo").pop()!;
    await act(async () => { exportButton.props.onClick(); });
    expect(services.export.prepare).toHaveBeenCalledWith(expect.objectContaining({
      query: displayedQuery,
    }), expect.anything());

    await openSavedPanel(renderer);
    await act(async () => { await Promise.resolve(); });
    act(() => {
      renderer.root.findAllByType(PrimaryButton)
        .find((button) => button.props.text === "Tạo bộ lọc" || button.props.text === "Tạo bộ lọc mới")!.props.onClick();
    });
    act(() => {
      renderer.root.findByType(CustomTextField).props.onChange("Bộ lọc đang áp dụng");
    });
    await act(async () => {
      renderer.root.findByProps({ "aria-label": "Lưu bộ lọc báo cáo" }).props.onSubmit({
        preventDefault: jest.fn(),
      });
      await Promise.resolve();
    });

    expect(services.savedViews.create).toHaveBeenCalledWith(
      access,
      expect.objectContaining({ query: appliedQuery, viewName: "Bộ lọc đang áp dụng" }),
      expect.anything(),
    );
  });

  it("updates the export layout when the viewport is resized", async () => {
    const windowSeam = globalThis.window as unknown as {
      readonly addEventListener: jest.Mock;
      innerWidth: number;
    };
    windowSeam.innerWidth = 1025;
    const { renderer } = renderActions();
    await openExportPanel(renderer);
    const resizeHandler = windowSeam.addEventListener.mock.calls
      .filter((call) => call[0] === "resize").pop()![1] as () => void;

    act(() => {
      windowSeam.innerWidth = 768;
      resizeHandler();
    });

    expect(renderer.root.findAllByType(Stack).find((stack) =>
      stack.props["data-responsive-actions"] === "header")!.props.horizontal).toBe(false);
  });

  it.each([
    [768, "mobile", false, false],
    [769, "tablet", true, true],
    [1024, "tablet", true, true],
    [1025, "desktop", true, false],
  ])("uses the exact %ipx %s export-action breakpoint", async (width, expectedMode, horizontal, wrap) => {
    const { renderer } = renderActions(width);
    await openExportPanel(renderer);
    const actions = renderer.root.findAllByType(Stack)
      .find((stack) => stack.props["data-responsive-actions"] === "header")!;

    expect(renderer.root.findAllByProps({ "data-layout-mode": expectedMode }).length).toBeGreaterThan(0);
    expect(actions.props.horizontal).toBe(horizontal);
    expect(actions.props.wrap).toBe(wrap);
  });

  it("renders ReportSavedViewSummaryModal outside side panel when a saved view is opened", async () => {
    const { renderer, services } = renderActions();
    (services.savedViews.list as jest.Mock).mockResolvedValue([view]);
    (services.savedViews.restore as jest.Mock).mockReturnValue(query);

    await openSavedPanel(renderer);
    await act(async () => { await Promise.resolve(); });

    const openBtn = renderer.root.findAll((node) => node.type === "button" && (node.props["aria-label"] === "Xem chi tiết bộ lọc" || node.props["aria-label"] === "Mở bộ lọc"))[0];
    if (openBtn) {
      await act(async () => {
        openBtn.props.onClick();
        await Promise.resolve();
      });

      // The side panel is closed
      expect(renderer.root.findAllByProps({ "data-testid": "side-panel" })).toHaveLength(0);

      // But the summary modal is rendered with view info
      expect(textContent(renderer.toJSON())).toContain(view.viewName);
    }
  });
});
