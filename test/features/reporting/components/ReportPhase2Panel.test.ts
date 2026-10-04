import { initializeIcons } from "@fluentui/react";
import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import ReportPhase2Panel from "../../../../src/features/reporting/components/phase2/ReportPhase2Panel";
import type { IReportPhase2PanelHandle, IReportPhase2Services } from "../../../../src/features/reporting/components/phase2/ReportPhase2Panel";
import ReportCustomerProjectReport from "../../../../src/features/reporting/components/phase2/ReportCustomerProjectReport";
import ReportDrilldownList from "../../../../src/features/reporting/components/phase2/ReportDrilldownList";
import ReportSectionHeader from "../../../../src/features/reporting/components/phase2/ReportSectionHeader";
import ReportSlaTimelineReport from "../../../../src/features/reporting/components/phase2/ReportSlaTimelineReport";
import ReportWorkloadReport from "../../../../src/features/reporting/components/phase2/ReportWorkloadReport";
import { completeDataQuality, partialDataQuality, options, query } from "../helpers/reportPhase2Fixtures";

jest.mock("react-apexcharts", () => ({
  __esModule: true,
  default: (props: unknown) => require("react").createElement("apex-chart", props),
}));

const testDocument = globalThis.document as unknown as { body?: { getAttribute?: unknown } } | undefined;
if (testDocument?.body && typeof testDocument.body.getAttribute !== "function") {
  Object.assign(testDocument.body, { getAttribute: () => null });
}
initializeIcons(undefined, { disableWarnings: true });

class TestAbortSignal {
  public aborted = false;
  public addEventListener(): void { /* Fluent/Jest test seam. */ }
}

class TestAbortController {
  public readonly signal = new TestAbortSignal();
  public abort(): void { this.signal.aborted = true; }
}

if (typeof globalThis.AbortController === "undefined") {
  Object.assign(globalThis, { AbortController: TestAbortController, AbortSignal: TestAbortSignal });
}

if (typeof globalThis.window === "undefined") {
  Object.assign(globalThis, {
    window: {
      innerHeight: 768,
      innerWidth: 1025,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      clearTimeout,
      setTimeout,
    },
  });
}
const testWindow = globalThis.window as unknown as {
  FabricConfig?: unknown;
  setTimeout?: unknown;
  clearTimeout?: unknown;
  addEventListener?: unknown;
  removeEventListener?: unknown;
};
Object.assign(testWindow, {
  FabricConfig: { disableFocusRects: true },
  setTimeout: (callback: () => void) => { callback(); return 0; },
  clearTimeout: () => undefined,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
});

const services: IReportPhase2Services = {
  drilldown: {
    loadPage: jest.fn().mockResolvedValue({ rows: [] }),
    loadSlaRisk: jest.fn().mockImplementation(() => new Promise(() => undefined)),
  },
  workload: { load: jest.fn().mockResolvedValue([]) },
  customerProject: { load: jest.fn().mockImplementation(() => new Promise(() => undefined)) },
  slaTimeline: { load: jest.fn().mockImplementation(() => new Promise(() => undefined)) },
};

const laneAServices = {
  ...services,
  workload: { load: jest.fn().mockResolvedValue([]) },
  customerProject: { load: jest.fn().mockRejectedValue(new Error("source unavailable")) },
  slaTimeline: { load: jest.fn().mockRejectedValue(new Error("source unavailable")) },
};

const textContent = (value: unknown): string => {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(textContent).join("");
  if (typeof value === "object" && value !== null && "children" in value) {
    return textContent((value as { children?: unknown }).children);
  }
  return "";
};

const renderPanel = (viewportWidth?: number): ReactTestRenderer => create(
  React.createElement(ReportPhase2Panel, {
    query,
    options,
    services,
    onOpenTicket: jest.fn(),
    slaRiskState: { kind: "error", message: "Không thể tải nguy cơ vi phạm SLA." },
    viewportWidth,
  }),
);

describe("ReportPhase2Panel", () => {
  it("shows each Bento report's own partial-data warning", async () => {
    const dataQuality = partialDataQuality(100, 2);
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(React.createElement(ReportPhase2Panel, {
        query, options, onOpenTicket: jest.fn(),
        services: {
          ...services,
          workload: { load: jest.fn().mockResolvedValue({ rows: [{
            groupKind: "Engineer", groupKey: "engineer@ctin.vn", groupLabel: "Kỹ sư A",
            assigned: 2, inProgress: 1, waiting: 0, closed: 0,
            overdue: { kind: "count", value: 0 }, worklogDuration: { kind: "minutes", value: 30 },
          }], dataQuality }) },
          customerProject: { load: jest.fn().mockResolvedValue({ rows: [{
            grain: "CustomerProject", customerCode: "CUS-A", projectCode: "PRJ-A",
            ticketVolume: 2, slaMetCount: 1, slaBreachedCount: 0, slaNotConfiguredCount: 1,
            topTicketTypes: [], topRootCauses: [],
          }], dataQuality }) },
        },
      }));
    });
    const bento = renderer.root.findByProps({ "data-layout": "bento-hub" });
    expect(bento.findAllByProps({ "data-report-quality": "partial" }).filter((node) => typeof node.type === "string"))
      .toHaveLength(2);
    expect(textContent(bento)).toContain("Đã loại 2 phiếu");
    renderer.unmount();
  });
  it("keeps the workload region mounted when SLA Risk has a local error", () => {
    const renderer = renderPanel();

    expect(textContent(renderer.toJSON())).toContain("Không thể tải nguy cơ vi phạm SLA.");
    expect(renderer.root.findByProps({ "data-report-region": "workload" })).toBeDefined();
  });

  it("keeps Customer/Project and SLA Timeline errors independent", async () => {
    const renderer = create(React.createElement(ReportPhase2Panel, {
      query,
      options,
      services: laneAServices,
      onOpenTicket: jest.fn(),
      viewportWidth: 1025,
    }));
    await act(async () => {
      renderer.root.findByType(ReportCustomerProjectReport).props.onLoad();
      renderer.root.findByType(ReportSlaTimelineReport).props.onLoad();
      await Promise.resolve();
    });

    expect(renderer.root.findByProps({ "data-report-region": "customer-project" })).toBeDefined();
    expect(renderer.root.findByProps({ "data-report-region": "sla-timeline" })).toBeDefined();
    expect(textContent(renderer.toJSON())).toContain("Không thể tải báo cáo khách hàng và dự án.");
    expect(textContent(renderer.toJSON())).toContain("Không thể tải diễn biến SLA.");
  });

  it("loads visible Bento data and reuses it while timeline waits for activation", async () => {
    const customerProjectLoad = jest.fn().mockResolvedValue({ rows: [], dataQuality: completeDataQuality() });
    const slaTimelineLoad = jest.fn().mockResolvedValue({ rows: [], dataQuality: completeDataQuality() });
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(React.createElement(ReportPhase2Panel, {
        query, options, onOpenTicket: jest.fn(),
        services: { ...services, customerProject: { load: customerProjectLoad }, slaTimeline: { load: slaTimelineLoad } },
      }));
    });
    expect(customerProjectLoad).toHaveBeenCalledTimes(1);
    expect(slaTimelineLoad).not.toHaveBeenCalled();
    await act(async () => { renderer.root.findByProps({ id: "tab-customer-project" }).props.onClick(); });
    expect(customerProjectLoad).toHaveBeenCalledTimes(1);
    const preventDefault = jest.fn();
    act(() => {
      renderer.root.findByProps({ role: "tablist" }).props.onKeyDown({
        key: "ArrowRight", target: { id: "tab-customer-project" }, preventDefault,
      });
    });
    expect(preventDefault).toHaveBeenCalled();
    expect(renderer.root.findByProps({ id: "tab-customer-project" }).props["aria-selected"]).toBe(true);
    expect(slaTimelineLoad).not.toHaveBeenCalled();
    await act(async () => { renderer.root.findByProps({ id: "tab-sla-timeline" }).props.onClick(); });
    expect(slaTimelineLoad).toHaveBeenCalledTimes(1);
    await act(async () => {
      renderer.root.findByProps({ id: "tab-workload" }).props.onClick();
      renderer.root.findByProps({ id: "tab-sla-timeline" }).props.onClick();
    });
    expect(slaTimelineLoad).toHaveBeenCalledTimes(1);
    renderer.unmount();
  });

  it("renders canonical customer/project rows in Bento with evaluated SLA and retry", async () => {
    const customerProjectLoad = jest.fn().mockResolvedValue({
      rows: [{ grain: "CustomerProject", customerCode: "CUS-A", projectCode: "PRJ-A",
        customerName: "Khách A", projectName: "Dự án A", ticketVolume: 5,
        slaMetCount: 2, slaBreachedCount: 1, slaNotConfiguredCount: 1,
        topTicketTypes: [], topRootCauses: [] }],
      dataQuality: completeDataQuality(5),
    });
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(React.createElement(ReportPhase2Panel, {
        query, options, onOpenTicket: jest.fn(),
        services: { ...services, customerProject: { load: customerProjectLoad } },
      }));
    });
    const bento = renderer.root.findByProps({ "data-layout": "bento-hub" });
    expect(textContent(bento)).toContain("Khách A");
    expect(textContent(bento)).toContain("Dự án A");
    expect(textContent(bento)).toContain("2/3 phiếu đã có kết quả");
    expect(bento.findByProps({ "aria-label": "Chưa cấu hình: 1" })).toBeDefined();
    customerProjectLoad.mockRejectedValueOnce(new Error("unavailable"));
    await act(async () => { renderer.root.findByType(ReportCustomerProjectReport).props.onRetry(); });
    expect(textContent(renderer.root.findByProps({ "data-layout": "bento-hub" }))).toContain("Không thể nạp dữ liệu đối tác.");
    const retry = renderer.root.findByProps({ "aria-labelledby": "bento-customer-title" }).findAllByType("button")
      .find((button) => textContent(button).includes("Thử lại"));
    expect(retry).toBeDefined();
    await act(async () => { retry!.props.onClick(); });
    expect(customerProjectLoad).toHaveBeenCalledTimes(3);
    renderer.unmount();
  });

  it("requests the typed Workload, Customer, SLA, and SlaRisk exports with the exact current query", () => {
    const onRequestExport = jest.fn();
    const currentQuery = { ...query, filter: { ...query.filter, customerCodes: ["CUS-A"] } };
    const renderer = create(React.createElement(ReportPhase2Panel, {
      query: currentQuery,
      options,
      services,
      onOpenTicket: jest.fn(),
      onRequestExport,
      viewportWidth: 1025,
    }));

    const headers = renderer.root.findAllByType(ReportSectionHeader);
    const slaRiskHeader = headers.find((h) => h.props.title === "Nguy cơ vi phạm SLA");

    act(() => {
      renderer.root.findByType(ReportWorkloadReport).props.onExport();
      renderer.root.findByType(ReportCustomerProjectReport).props.onExport();
      renderer.root.findByType(ReportSlaTimelineReport).props.onExport();
      slaRiskHeader?.props.onExport?.();
    });

    expect(onRequestExport).toHaveBeenNthCalledWith(1, "Workload", currentQuery);
    expect(onRequestExport).toHaveBeenNthCalledWith(2, "Customer", currentQuery);
    expect(onRequestExport).toHaveBeenNthCalledWith(3, "SLA", currentQuery);
    expect(onRequestExport).toHaveBeenNthCalledWith(4, "SlaRisk", currentQuery);
  });

  it("clears metric context and triggers fresh Workload and Customer/Project drilldowns", async () => {
    const currentQuery = { ...query, filter: { ...query.filter, customerCodes: ["CUS-A"] } };
    const ref = React.createRef<IReportPhase2PanelHandle>();
    const renderer = create(React.createElement(ReportPhase2Panel, {
      query: currentQuery,
      options,
      services,
      onOpenTicket: jest.fn(),
      onRequestExport: jest.fn(),
      ref,
    }));
    await act(async () => { await ref.current!.openMetric("breached"); });
    expect(services.drilldown.loadPage).toHaveBeenLastCalledWith(expect.objectContaining({
      query: currentQuery,
      population: { kind: "Metric", metric: "breached" },
    }));

    await act(async () => {
      renderer.root.findByType(ReportWorkloadReport).props.onOpenEngineer({ groupKind: "Engineer", groupKey: "engineer@ctin.vn" });
      await Promise.resolve();
    });
    expect(services.drilldown.loadPage).toHaveBeenLastCalledWith(expect.objectContaining({
      query: currentQuery,
      population: { kind: "WorkloadEngineer", assigneeEmail: "engineer@ctin.vn" },
    }));
    expect(textContent(renderer.toJSON())).not.toContain("Nguồn chỉ số:");

    await act(async () => {
      renderer.root.findByType(ReportCustomerProjectReport).props.onDrilldown({ customerCode: "CUS-A", grain: "Customer", projectCode: undefined });
      await Promise.resolve();
    });
    expect(services.drilldown.loadPage).toHaveBeenLastCalledWith(expect.objectContaining({
      query: currentQuery,
      population: { kind: "CustomerProject", customerCode: "CUS-A" },
    }));
  });

  it("uses the mobile card layout at the 768px checkpoint", () => {
    const renderer = renderPanel(768);

    expect(renderer.root.findByProps({ "data-layout": "phase2-mobile" })).toBeDefined();
    expect(renderer.root.findByProps({ "data-layout-mode": "mobile" })).toBeDefined();
  });

  it.each([769, 1024])("uses the bounded tablet table layout at %ipx", (viewportWidth) => {
    const renderer = renderPanel(viewportWidth);

    expect(renderer.root.findByProps({ "data-layout": "phase2-desktop" })).toBeDefined();
    expect(renderer.root.findByProps({ "data-layout-mode": "tablet" })).toBeDefined();
  });

  it("uses the bounded desktop table layout at the 1025px checkpoint", () => {
    const renderer = renderPanel(1025);

    expect(renderer.root.findByProps({ "data-layout": "phase2-desktop" })).toBeDefined();
    expect(renderer.root.findByProps({ "data-layout-mode": "desktop" })).toBeDefined();
  });

  it.each([768, 769, 1024, 1025])("does not mount or call forbidden regions at %ipx", async (viewportWidth) => {
    jest.clearAllMocks();
    const capabilities = { can: jest.fn().mockReturnValue(false) };
    const renderer = create(React.createElement(ReportPhase2Panel, {
      query,
      options,
      services,
      capabilities,
      onOpenTicket: jest.fn(),
      viewportWidth,
    }));
    await act(async () => { await Promise.resolve(); });

    expect(renderer.root.findAll((node) => node.props["data-report-region"] === "drilldown")).toHaveLength(0);
    expect(renderer.root.findAll((node) => node.props["data-report-region"] === "sla-risk")).toHaveLength(0);
    expect(renderer.root.findAll((node) => node.props["data-report-region"] === "workload")).toHaveLength(0);
    expect(renderer.root.findAll((node) => node.props["data-report-region"] === "customer-project")).toHaveLength(0);
    expect(renderer.root.findAll((node) => node.props["data-report-region"] === "sla-timeline")).toHaveLength(0);
    expect(services.drilldown.loadPage).not.toHaveBeenCalled();
    expect(services.drilldown.loadSlaRisk).not.toHaveBeenCalled();
    expect(services.workload.load).not.toHaveBeenCalled();
    expect(services.customerProject.load).not.toHaveBeenCalled();
    expect(services.slaTimeline.load).not.toHaveBeenCalled();
    renderer.unmount();
  });

  it("opens the requested metric and explains the applied report context", async () => {
    const ref = React.createRef<IReportPhase2PanelHandle>();
    const renderer = create(React.createElement(ReportPhase2Panel, {
      query: { ...query, filter: { ...query.filter, regionKeys: ["North"] } },
      options,
      services,
      onOpenTicket: jest.fn(),
      ref,
    }));

    await act(async () => { await ref.current!.openMetric("breached"); });

    expect(services.drilldown.loadPage).toHaveBeenCalledWith(expect.objectContaining({
      population: { kind: "Metric", metric: "breached" },
    }));
    expect(textContent(renderer.toJSON())).toContain("Nguồn chỉ số: Vi phạm SLA");
  });
});
