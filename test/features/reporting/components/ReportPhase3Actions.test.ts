import { DefaultButton, PrimaryButton, initializeIcons } from "@fluentui/react";
import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import ReportPhase3Actions from "../../../../src/features/reporting/components/phase3/ReportPhase3Actions";
import ReportExportConfirmDialog from "../../../../src/features/reporting/components/phase3/ReportExportConfirmDialog";
import type { IReportPhase3Services } from "../../../../src/features/reporting/services/createReportPhase3Services";
import type ReportExportService from "../../../../src/features/reporting/services/ReportExportService";
import type ReportSavedViewService from "../../../../src/features/reporting/services/ReportSavedViewService";
import { access, query, view } from "../helpers/reportPhase3Fixtures";

jest.mock("../../../../src/core", () => {
  const actual = jest.requireActual("../../../../src/core");
  return {
    ...actual,
    SidePanel: (props: { isOpen?: boolean; children?: React.ReactNode }) =>
      props.isOpen ? React.createElement("div", { "data-testid": "side-panel" }, props.children) : null,
  };
});

jest.mock("../../../../src/core/ui", () => {
  const ReactModule = require("react") as typeof React;
  const actual = jest.requireActual("../../../../src/core/ui");
  return {
    ...actual,
    Modal: (props: { children?: React.ReactNode; footer?: React.ReactNode; isOpen?: boolean; title?: string }) => props.isOpen
      ? ReactModule.createElement("div", { "data-testid": "modal" },
        ReactModule.createElement("h2", undefined, props.title), props.children, props.footer)
      : null,
  };
});

initializeIcons(undefined, { disableWarnings: true });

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
    prepare: jest.fn().mockResolvedValue({ kind: "confirm", rowCount: 12 }),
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

const openExport = async (renderer: ReactTestRenderer): Promise<void> => {
  const exportBtn = renderer.root.findAllByType(PrimaryButton)
    .find((b) => b.props.text === "Xuất");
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
  it("opens export confirmation without a side panel and keeps format choices", async () => {
    const { renderer } = renderActions();
    await openExport(renderer);
    const format = renderer.root.findByType(DropdownField);

    expect(textContent(renderer.toJSON())).toContain("Bộ lọc đã lưu");
    expect(format.props.options.map((option: { value: string }) => option.value)).toEqual(["xlsx", "print"]);
    expect(renderer.root.findAllByProps({ "data-testid": "side-panel" })).toHaveLength(0);
    expect(renderer.root.findByType(ReportExportConfirmDialog).props.isOpen).toBe(true);
  });

  it("shows a local export error without reopening a side panel", async () => {
    const { renderer, services } = renderActions();
    (services.export.prepare as jest.Mock).mockRejectedValue(new Error("transient export failure"));
    await openExport(renderer);

    expect((services.export.prepare as jest.Mock).mock.calls[0][0].format).toBe("xlsx");
    expect(textContent(renderer.toJSON())).toContain("Không thể xuất báo cáo");
    expect(renderer.root.findAllByProps({ "data-testid": "side-panel" })).toHaveLength(0);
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
    const { renderer, services } = renderActions();
    await openExport(renderer);
    const format = renderer.root.findByType(DropdownField);
    await act(async () => {
      format.props.onChange("print");
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(renderer.root.findByType(ReportExportConfirmDialog).props.format).toBe("print");
    const calls = (services.export.prepare as jest.Mock).mock.calls;
    expect(calls[calls.length - 1][0].format).toBe("print");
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

    await openExport(renderer);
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
