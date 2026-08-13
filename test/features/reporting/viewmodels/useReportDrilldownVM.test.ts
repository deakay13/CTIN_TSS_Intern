import { act } from "react-test-renderer";

import type {
  IReportDrilldownRow,
  IReportPage,
} from "../../../../src/features/reporting/domain/models/ReportDetailModels";

const mockWorksheet: {
  columns: Array<{ header: string; key: string; width: number }>;
  getRow: jest.Mock;
  addRow: jest.Mock;
} = {
  columns: [],
  getRow: jest.fn(() => ({ font: {} })),
  addRow: jest.fn(),
};
const mockWriteBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8));
const mockWorkbook = {
  addWorksheet: jest.fn(() => mockWorksheet),
  xlsx: { writeBuffer: mockWriteBuffer },
};
const mockApplyStyles = jest.fn();

jest.mock("exceljs/dist/exceljs.min.js", () => ({
  Workbook: jest.fn(() => mockWorkbook),
}));
jest.mock("../../../../src/features/reporting/services/ReportExcelStyleBuilder", () => ({
  __esModule: true,
  default: jest.fn(() => ({ applyStyles: mockApplyStyles })),
}));

import type ReportDrilldownService from "../../../../src/features/reporting/services/ReportDrilldownService";
import {
  useReportDrilldownVM,
  type IReportDrilldownServices,
} from "../../../../src/features/reporting/viewmodels/useReportDrilldownVM";
import { renderHook } from "../../../helpers/renderHook";
import { completeDataQuality, options, query, ticket } from "../helpers/reportPhase2Fixtures";

class TestAbortSignal {
  public aborted = false;
  private readonly listeners: Array<() => void> = [];

  public addEventListener(type: string, listener: () => void): void {
    if (type === "abort") this.listeners.push(listener);
  }

  public dispatchAbort(): void {
    this.aborted = true;
    this.listeners.forEach((listener) => listener());
  }
}

class TestAbortController {
  public readonly signal = new TestAbortSignal();

  public abort(): void {
    this.signal.dispatchAbort();
  }
}

if (typeof globalThis.AbortController === "undefined") {
  Object.assign(globalThis, {
    AbortController: TestAbortController,
    AbortSignal: TestAbortSignal,
  });
}

const firstPage = (): IReportPage<IReportDrilldownRow> => ({ rows: [ticket()], nextLink: "next-page", dataQuality: completeDataQuality(2) });
const secondPage = (): IReportPage<IReportDrilldownRow> => ({ rows: [ticket({ ticketId: 2, ticketCode: "TKT-0002" })], dataQuality: completeDataQuality(2) });
const nextQuery = {
  ...query,
  dateRange: { ...query.dateRange, fromInclusive: "2026-06-29T17:00:00.000Z" },
};
const nextOptions = { ...options, customers: [...options.customers] };

const createServices = (): IReportDrilldownServices => ({
  drilldown: {
    loadPage: jest.fn().mockResolvedValue(firstPage()),
    loadSlaRisk: jest.fn().mockResolvedValue({ rows: [], dataQuality: completeDataQuality() }),
  } as unknown as ReportDrilldownService,
});

const renderDrilldownHook = async (services: IReportDrilldownServices) => renderHook(
  useReportDrilldownVM,
  { services, query, options, asOfUtc: query.dateRange.toExclusive },
);

describe("useReportDrilldownVM", () => {
  it("uses the report cutoff as the SLA risk as-of instant by default", async () => {
    const services = createServices();

    await renderHook(useReportDrilldownVM, { services, query, options });

    expect(services.drilldown.loadSlaRisk).toHaveBeenCalledWith(
      query,
      options,
      query.dateRange.toExclusive,
      expect.any(AbortSignal),
    );
  });

  it("opens, moves through opaque page tokens, and returns to the earlier page", async () => {
    const services = createServices();
    const loadPage = services.drilldown.loadPage as jest.Mock;
    loadPage.mockResolvedValueOnce(firstPage()).mockResolvedValueOnce(secondPage()).mockResolvedValueOnce(firstPage());
    const hook = await renderDrilldownHook(services);

    expect(hook.getResult().canPrevious).toBe(false);
    await act(async () => { await hook.getResult().open({ kind: "Metric", metric: "open" }); });
    expect(hook.getResult().canPrevious).toBe(false);
    expect(hook.getResult().currentPage).toBe(1);
    await act(async () => { await hook.getResult().next(); });
    expect(hook.getResult().state).toMatchObject({ kind: "ready", page: secondPage() });
    expect(hook.getResult().canPrevious).toBe(true);
    expect(hook.getResult().currentPage).toBe(2);

    await act(async () => { await hook.getResult().previous(); });
    expect(loadPage).toHaveBeenNthCalledWith(3, expect.objectContaining({
      population: { kind: "Metric", metric: "open" }, page: { pageSize: 10 },
    }));
    expect(hook.getResult().state).toMatchObject({ kind: "ready", page: firstPage() });
    expect(hook.getResult().canPrevious).toBe(false);
    expect(hook.getResult().currentPage).toBe(1);
  });

  it("ignores an older response after a newer population opens", async () => {
    let finishOld!: (page: IReportPage<IReportDrilldownRow>) => void;
    const oldPage = new Promise<IReportPage<IReportDrilldownRow>>((resolve) => { finishOld = resolve; });
    const services = createServices();
    const loadPage = services.drilldown.loadPage as jest.Mock;
    loadPage.mockReturnValueOnce(oldPage).mockResolvedValueOnce(secondPage());
    const hook = await renderDrilldownHook(services);

    let oldOpen!: Promise<void>;
    await act(async () => {
      oldOpen = hook.getResult().open({ kind: "Metric", metric: "open" });
      await Promise.resolve();
      await hook.getResult().open({ kind: "Metric", metric: "breached" });
    });
    await act(async () => {
      finishOld(firstPage());
      await oldOpen;
    });

    expect(hook.getResult().state).toMatchObject({
      kind: "ready", population: { kind: "Metric", metric: "breached" }, page: secondPage(),
    });
  });

  it("closes immediately and ignores old drill-down and SLA responses after query/options change", async () => {
    let finishOldPage!: (page: IReportPage<IReportDrilldownRow>) => void;
    let finishOldSla!: (value: { rows: readonly IReportDrilldownRow[]; dataQuality: ReturnType<typeof completeDataQuality> }) => void;
    let oldPageSignal: AbortSignal | undefined;
    let oldSlaSignal: AbortSignal | undefined;
    const oldPage = new Promise<IReportPage<IReportDrilldownRow>>((resolve) => { finishOldPage = resolve; });
    const oldSla = new Promise<{ rows: readonly IReportDrilldownRow[]; dataQuality: ReturnType<typeof completeDataQuality> }>((resolve) => { finishOldSla = resolve; });
    const services = createServices();
    (services.drilldown.loadPage as jest.Mock).mockImplementation((request: { readonly signal?: AbortSignal }) => {
      oldPageSignal = request.signal;
      return oldPage;
    });
    (services.drilldown.loadSlaRisk as jest.Mock)
      .mockImplementationOnce((_query, _options, _asOf, signal: AbortSignal) => {
        oldSlaSignal = signal;
        return oldSla;
      })
      .mockResolvedValueOnce({ rows: [ticket({ ticketId: 20 })], dataQuality: completeDataQuality(1) });
    const hook = await renderDrilldownHook(services);

    let opening!: Promise<void>;
    await act(async () => {
      opening = hook.getResult().open({ kind: "Metric", metric: "open" });
      await Promise.resolve();
    });
    await hook.rerender({
      services,
      query: nextQuery,
      options: nextOptions,
      asOfUtc: nextQuery.dateRange.toExclusive,
    });

    expect(hook.getResult().state).toEqual({ kind: "closed" });
    expect(oldPageSignal?.aborted).toBe(true);
    expect(oldSlaSignal?.aborted).toBe(true);

    await act(async () => {
      finishOldPage(firstPage());
      finishOldSla({ rows: [ticket({ ticketId: 99 })], dataQuality: completeDataQuality(1) });
      await opening;
    });

    expect(hook.getResult().state).toEqual({ kind: "closed" });
    expect(hook.getResult().slaRiskState).toMatchObject({
      kind: "ready", rows: [ticket({ ticketId: 20 })], dataQuality: completeDataQuality(1),
    });
  });

  it("keeps a new drill-down opened after a context transition", async () => {
    const services = createServices();
    const hook = await renderDrilldownHook(services);

    await hook.rerender({
      services,
      query: nextQuery,
      options: nextOptions,
      asOfUtc: nextQuery.dateRange.toExclusive,
    });
    await act(async () => { await hook.getResult().open({ kind: "Metric", metric: "breached" }); });

    expect(hook.getResult().state).toMatchObject({
      kind: "ready", population: { kind: "Metric", metric: "breached" }, page: firstPage(),
    });
  });

  it("closes an aborted drill-down without rendering an error", async () => {
    let signal: AbortSignal | undefined;
    const services = createServices();
    (services.drilldown.loadPage as jest.Mock).mockImplementation((request: { readonly signal?: AbortSignal }) => {
      signal = request.signal;
      return new Promise(() => undefined);
    });
    const hook = await renderDrilldownHook(services);

    await act(async () => {
      void hook.getResult().open({ kind: "Metric", metric: "open" });
      await Promise.resolve();
      hook.getResult().close();
    });

    expect(hook.getResult().state).toEqual({ kind: "closed" });
    expect(signal?.aborted).toBe(true);
  });

  it("retries only the current drill-down after a safe error", async () => {
    const services = createServices();
    const loadPage = services.drilldown.loadPage as jest.Mock;
    loadPage.mockRejectedValueOnce(new Error("REPORT_DETAIL_QUERY_FAILED")).mockResolvedValueOnce(firstPage());
    const hook = await renderDrilldownHook(services);

    await act(async () => { await hook.getResult().open({ kind: "Metric", metric: "open" }); });
    expect(hook.getResult().state).toMatchObject({ kind: "error", message: "REPORT_DETAIL_QUERY_FAILED" });
    await act(async () => { await hook.getResult().retry(); });

    expect(loadPage).toHaveBeenCalledTimes(2);
    expect(hook.getResult().state).toMatchObject({ kind: "ready", page: firstPage() });
    expect(hook.getResult().canPrevious).toBe(false);
  });

  it("restarts at the first page when retrying a failed continuation", async () => {
    const services = createServices();
    const loadPage = services.drilldown.loadPage as jest.Mock;
    loadPage
      .mockResolvedValueOnce(firstPage())
      .mockRejectedValueOnce(new Error("REPORT_DETAIL_QUERY_FAILED"))
      .mockResolvedValueOnce(firstPage());
    const hook = await renderDrilldownHook(services);

    await act(async () => { await hook.getResult().open({ kind: "Metric", metric: "open" }); });
    await act(async () => { await hook.getResult().next(); });
    expect(hook.getResult().state).toMatchObject({ kind: "error", message: "REPORT_DETAIL_QUERY_FAILED" });

    await act(async () => { await hook.getResult().retry(); });

    expect(loadPage).toHaveBeenNthCalledWith(3, expect.objectContaining({
      page: { pageSize: 10 },
    }));
    expect(hook.getResult().state).toMatchObject({ kind: "ready", page: firstPage() });
  });

  it("retries SLA risk without reopening or changing a drill-down", async () => {
    const services = createServices();
    const loadSlaRisk = services.drilldown.loadSlaRisk as jest.Mock;
    loadSlaRisk
      .mockRejectedValueOnce(new Error("REPORT_DETAIL_QUERY_FAILED"))
      .mockResolvedValueOnce({ rows: [ticket({ ticketId: 30 })], dataQuality: completeDataQuality(1) });
    const hook = await renderDrilldownHook(services);

    expect(hook.getResult()).toMatchObject({
      state: { kind: "closed" },
      slaRiskState: { kind: "error", message: "REPORT_DETAIL_QUERY_FAILED" },
    });
    await act(async () => { await hook.getResult().retrySlaRisk(); });

    expect(hook.getResult()).toMatchObject({
      state: { kind: "closed" },
      slaRiskState: { kind: "ready", rows: [ticket({ ticketId: 30 })], dataQuality: completeDataQuality(1) },
    });
  });

  it("exports SLA Risk with TicketType and without a nonexistent RootCause field", async () => {
    const services = createServices();
    (services.drilldown.loadSlaRisk as jest.Mock).mockResolvedValue({
      rows: [{
        ...ticket({ ticketId: 30, ticketType: "Incident" }),
        slaStatus: "At Risk",
        remainingMinutes: 15,
      }],
      dataQuality: completeDataQuality(1),
    });
    const createObjectURL = jest.fn(() => "blob:sla-risk");
    const revokeObjectURL = jest.fn();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
    const link = document.createElement("a");
    const click = jest.fn();
    Object.defineProperty(link, "click", { configurable: true, value: click });
    const createElement = jest.spyOn(document, "createElement").mockImplementation(((tagName: string) => {
      return tagName === "a" ? link : document.createElementNS("http://www.w3.org/1999/xhtml", tagName);
    }) as typeof document.createElement);
    mockApplyStyles.mockClear();

    const hook = await renderDrilldownHook(services);
    await act(async () => { await hook.getResult().exportSlaRisk(); });

    expect(mockApplyStyles).toHaveBeenCalledTimes(1);
    const dataset = mockApplyStyles.mock.calls[0][1] as {
      columns: Array<{ key: string }>;
      rows: Array<Record<string, unknown>>;
    };
    expect(dataset.columns.map((column) => column.key)).toEqual([
      "ticketCode",
      "slaStatus",
      "severityCode",
      "projectCode",
      "assigneeEmail",
      "remainingMinutes",
      "resolutionDueAt",
      "ticketType",
    ]);
    expect(dataset.rows[0]).toEqual(expect.objectContaining({ ticketType: "Incident" }));
    expect(dataset.rows[0]).not.toHaveProperty("rootCause");
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:sla-risk");
    expect(click).toHaveBeenCalledTimes(1);
    createElement.mockRestore();
  });

  it("keeps the independently-loaded SLA risk state ready while a drill-down fails", async () => {
    const services = createServices();
    (services.drilldown.loadSlaRisk as jest.Mock).mockResolvedValue({ rows: [ticket({ ticketId: 3 })], dataQuality: completeDataQuality(1) });
    (services.drilldown.loadPage as jest.Mock).mockRejectedValue(new Error("REPORT_DETAIL_QUERY_FAILED"));
    const hook = await renderDrilldownHook(services);

    await act(async () => { await hook.getResult().open({ kind: "Metric", metric: "open" }); });

    expect(hook.getResult().slaRiskState).toMatchObject({ kind: "ready", rows: [ticket({ ticketId: 3 })], dataQuality: completeDataQuality(1) });
    expect(hook.getResult().state).toMatchObject({ kind: "error", message: "REPORT_DETAIL_QUERY_FAILED" });
  });
});
