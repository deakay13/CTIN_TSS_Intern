import { initializeIcons } from "@fluentui/react";
import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import ReportPhase2Panel from "../../../../src/features/reporting/components/phase2/ReportPhase2Panel";
import type { IReportPhase2PanelHandle, IReportPhase2Services } from "../../../../src/features/reporting/components/phase2/ReportPhase2Panel";
import ReportCustomerProjectReport from "../../../../src/features/reporting/components/phase2/ReportCustomerProjectReport";
import ReportDrilldownList from "../../../../src/features/reporting/components/phase2/ReportDrilldownList";
import ReportSlaTimelineReport from "../../../../src/features/reporting/components/phase2/ReportSlaTimelineReport";
import ReportWorkloadReport from "../../../../src/features/reporting/components/phase2/ReportWorkloadReport";
import { completeDataQuality, options, query } from "../helpers/reportPhase2Fixtures";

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

  it("defers Customer/Project and SLA Timeline requests until their load actions", async () => {
    const customerProjectLoad = jest.fn().mockResolvedValue({ rows: [], dataQuality: completeDataQuality() });
    const slaTimelineLoad = jest.fn().mockResolvedValue({ rows: [], dataQuality: completeDataQuality() });
    const renderer = create(React.createElement(ReportPhase2Panel, {
      query,
      options,
      services: { ...services, customerProject: { load: customerProjectLoad }, slaTimeline: { load: slaTimelineLoad } },
      onOpenTicket: jest.fn(),
      viewportWidth: 1025,
    }));

    expect(customerProjectLoad).not.toHaveBeenCalled();
    expect(slaTimelineLoad).not.toHaveBeenCalled();
    await act(async () => {
      renderer.root.findByType(ReportCustomerProjectReport).props.onLoad();
      renderer.root.findByType(ReportSlaTimelineReport).props.onLoad();
      await Promise.resolve();
    });
    expect(customerProjectLoad).toHaveBeenCalledTimes(1);
    expect(slaTimelineLoad).toHaveBeenCalledTimes(1);
  });

  it("loads each deferred report once when its section approaches the viewport", async () => {
    const customerProjectLoad = jest.fn().mockResolvedValue({ rows: [], dataQuality: completeDataQuality() });
    const slaTimelineLoad = jest.fn().mockResolvedValue({ rows: [], dataQuality: completeDataQuality() });
    const observers: Array<{ readonly callback: (entries: Array<{ readonly isIntersecting: boolean }>) => void; observe: jest.Mock; disconnect: jest.Mock }> = [];
    const previousObserver = (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver;
    class TestIntersectionObserver {
      public readonly observe = jest.fn();
      public readonly disconnect = jest.fn();
      public constructor(public readonly callback: (entries: Array<{ readonly isIntersecting: boolean }>) => void) {
        observers.push(this);
      }
    }
    Object.assign(globalThis, { IntersectionObserver: TestIntersectionObserver });

    try {
      await act(async () => {
        create(React.createElement(ReportPhase2Panel, {
          query,
          options,
          services: { ...services, customerProject: { load: customerProjectLoad }, slaTimeline: { load: slaTimelineLoad } },
          onOpenTicket: jest.fn(),
          viewportWidth: 1025,
        }), {
          createNodeMock: (element) => ({ region: element.props["data-report-region"] }),
        });
      });

      expect(observers).toHaveLength(2);
      await act(async () => {
        observers.forEach((observer) => {
          observer.callback([{ isIntersecting: true }]);
          observer.callback([{ isIntersecting: true }]);
        });
        await Promise.resolve();
      });
      expect(customerProjectLoad).toHaveBeenCalledTimes(1);
      expect(slaTimelineLoad).toHaveBeenCalledTimes(1);
      observers.forEach((observer) => expect(observer.disconnect).toHaveBeenCalled());
    } finally {
      if (previousObserver === undefined) delete (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver;
      else Object.assign(globalThis, { IntersectionObserver: previousObserver });
    }
  });

  it("requests the typed Workload, Customer and SLA exports with the exact current query", () => {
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

    act(() => {
      renderer.root.findByType(ReportWorkloadReport).props.onExport();
      renderer.root.findByType(ReportCustomerProjectReport).props.onExport();
      renderer.root.findByType(ReportSlaTimelineReport).props.onExport();
    });

    expect(onRequestExport).toHaveBeenNthCalledWith(1, "Workload", currentQuery);
    expect(onRequestExport).toHaveBeenNthCalledWith(2, "Customer", currentQuery);
    expect(onRequestExport).toHaveBeenNthCalledWith(3, "SLA", currentQuery);
  });

  it("clears metric context and focuses fresh Workload and Customer/Project drilldowns", async () => {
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
    const metricFocus = renderer.root.findByType(ReportDrilldownList).props.focusRequestVersion;

    await act(async () => {
      renderer.root.findByType(ReportWorkloadReport).props.onOpenEngineer({ groupKind: "Engineer", groupKey: "engineer@ctin.vn" });
      await Promise.resolve();
    });
    expect(services.drilldown.loadPage).toHaveBeenLastCalledWith(expect.objectContaining({
      query: currentQuery,
      population: { kind: "WorkloadEngineer", assigneeEmail: "engineer@ctin.vn" },
    }));
    const workloadFocus = renderer.root.findByType(ReportDrilldownList).props.focusRequestVersion;
    expect(workloadFocus).toBeGreaterThan(metricFocus);
    expect(textContent(renderer.toJSON())).not.toContain("Nguồn chỉ số:");

    await act(async () => {
      renderer.root.findByType(ReportCustomerProjectReport).props.onDrilldown({ customerCode: "CUS-A", grain: "Customer", projectCode: undefined });
      await Promise.resolve();
    });
    expect(services.drilldown.loadPage).toHaveBeenLastCalledWith(expect.objectContaining({
      query: currentQuery,
      population: { kind: "CustomerProject", customerCode: "CUS-A" },
    }));
    expect(renderer.root.findByType(ReportDrilldownList).props.focusRequestVersion).toBeGreaterThan(workloadFocus);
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
    expect(textContent(renderer.toJSON())).toContain("Miền Bắc");
    expect(textContent(renderer.toJSON())).toContain("Asia/Ho_Chi_Minh");
  });

  it("uses a selected-count fallback when option labels are unavailable", () => {
    const renderer = create(React.createElement(ReportPhase2Panel, {
      query: { ...query, filter: { ...query.filter, regionKeys: ["missing-region"] } },
      options,
      services,
      onOpenTicket: jest.fn(),
    }));
    const text = textContent(renderer.toJSON());

    expect(text).toContain("1 giá trị đã chọn chưa có nhãn danh mục");
    expect(text).not.toContain("Bộ lọc: Tất cả bộ lọc");
  });
});
