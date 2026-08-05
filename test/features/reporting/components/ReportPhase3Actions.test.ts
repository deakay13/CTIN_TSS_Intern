import { Dropdown, PrimaryButton, ResponsiveMode, Stack, TextField, initializeIcons, setResponsiveMode } from "@fluentui/react";
import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import ReportPhase3Actions from "../../../../src/features/reporting/components/phase3/ReportPhase3Actions";
import ReportExportConfirmDialog from "../../../../src/features/reporting/components/phase3/ReportExportConfirmDialog";
import type { IReportPhase3Services } from "../../../../src/features/reporting/services/createReportPhase3Services";
import type ReportExportService from "../../../../src/features/reporting/services/ReportExportService";
import type ReportSavedViewService from "../../../../src/features/reporting/services/ReportSavedViewService";
import { access, dataset, query } from "../helpers/reportPhase3Fixtures";

initializeIcons(undefined, { disableWarnings: true });
setResponsiveMode(ResponsiveMode.large);

class TestAbortController {
  public readonly signal = { aborted: false } as AbortSignal;
  public abort(): void { (this.signal as { aborted: boolean }).aborted = true; }
}

if (typeof globalThis.AbortController === "undefined") {
  Object.assign(globalThis, { AbortController: TestAbortController });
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
    list: jest.fn().mockImplementation(() => new Promise(() => undefined)),
    create: jest.fn(),
    update: jest.fn(),
    restore: jest.fn(),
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

describe("ReportPhase3Actions", () => {
  it("shows Saved Views and CSV, Excel, PDF export actions", () => {
    const { renderer } = renderActions();
    const format = renderer.root.findByType(Dropdown);

    expect(textContent(renderer.toJSON())).toContain("Bộ lọc đã lưu");
    expect(format.props.options.map((option: { key: string }) => option.key)).toEqual(["csv", "xlsx", "print"]);
    expect(renderer.root.findAllByType(PrimaryButton).map((button) => button.props.text)).toContain("Xuất");
  });

  it("keeps the chosen file format while a local export error is shown", async () => {
    const { renderer, services } = renderActions();
    const format = renderer.root.findByType(Dropdown);
    await act(async () => {
      format.props.onChange(undefined, { key: "xlsx" });
    });
    const exportButton = renderer.root.findAllByType(PrimaryButton)
      .find((button) => button.props.text === "Xuất")!;
    await act(async () => { exportButton.props.onClick(); });

    expect((services.export.prepare as jest.Mock).mock.calls[0][0].format).toBe("xlsx");
    expect(renderer.root.findByType(Dropdown).props.selectedKey).toBe("xlsx");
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
    const format = renderer.root.findByType(Dropdown);
    await act(async () => { format.props.onChange(undefined, { key: "print" }); });

    expect(renderer.root.findByType(Dropdown).props.selectedKey).toBe("print");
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

    const exportButton = renderer.root.findAllByType(PrimaryButton)
      .find((button) => button.props.text === "Xuất")!;
    await act(async () => { exportButton.props.onClick(); });
    expect(services.export.prepare).toHaveBeenCalledWith(expect.objectContaining({
      query: displayedQuery,
    }), expect.anything());

    act(() => {
      renderer.root.findAllByType(PrimaryButton)
        .find((button) => button.props.text === "Tạo bộ lọc")!.props.onClick();
    });
    act(() => {
      renderer.root.findByType(TextField).props.onChange(undefined, "Bộ lọc đang áp dụng");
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

  it("updates the export layout when the viewport is resized", () => {
    const windowSeam = globalThis.window as unknown as {
      readonly addEventListener: jest.Mock;
      innerWidth: number;
    };
    windowSeam.innerWidth = 1025;
    const { renderer } = renderActions();
    const resizeHandler = windowSeam.addEventListener.mock.calls
      .filter((call) => call[0] === "resize").pop()![1] as () => void;

    act(() => {
      windowSeam.innerWidth = 768;
      resizeHandler();
    });

    expect(renderer.root.findAllByType(Stack).find((stack) =>
      stack.props["data-responsive-actions"] === "export")!.props.horizontal).toBe(false);
  });

  it.each([
    [768, "mobile", false, false],
    [769, "tablet", true, true],
    [1024, "tablet", true, true],
    [1025, "desktop", true, false],
  ])("uses the exact %ipx %s export-action breakpoint", (width, expectedMode, horizontal, wrap) => {
    const { renderer } = renderActions(width);
    const actions = renderer.root.findAllByType(Stack)
      .find((stack) => stack.props["data-responsive-actions"] === "export")!;

    expect(renderer.root.findAllByProps({ "data-layout-mode": expectedMode }).length).toBeGreaterThan(0);
    expect(actions.props.horizontal).toBe(horizontal);
    expect(actions.props.wrap).toBe(wrap);
  });
});
