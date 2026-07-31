import { act } from "react-test-renderer";

import type { IReportMetrics } from "../../../../src/features/reporting/domain/models/ReportMetrics";
import type { IReportQuery } from "../../../../src/features/reporting/domain/models/ReportQuery";
import type { IReportSummaryRecord } from "../../../../src/features/reporting/domain/models/ReportSummary";
import type { ReportDashboardLoadResult } from "../../../../src/features/reporting/services/ReportDashboardService";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import {
  useReportDashboardVM,
  type IReportDashboardServices,
} from "../../../../src/features/reporting/viewmodels/useReportDashboardVM";
import { renderHook } from "../../../helpers/renderHook";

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

const metrics: IReportMetrics = {
  new: 1,
  open: 2,
  inProgress: 3,
  waiting: 4,
  resolved: 5,
  closed: 6,
  critical: 7,
  unassigned: 8,
  atRisk: 9,
  breached: 10,
};

const query: IReportQuery = new ReportQueryService().createDefaultQuery(
  new Date("2026-07-31T10:00:00.000Z"),
);

const record = (buildStatus: IReportSummaryRecord["buildStatus"]): IReportSummaryRecord => ({
  id: 9,
  etag: '"3"',
  cacheKey: `REP1:${"a".repeat(64)}`,
  periodKey: "2026-07",
  buildStatus,
  envelope: {
    schemaVersion: 1,
    query,
    result: {
      generatedAt: "2026-07-31T08:20:00.000Z",
      sourceCounts: { tickets: 15, relatedRows: 22 },
      metrics,
    },
  },
});

const ready: ReportDashboardLoadResult = { state: "ready", metrics, record: record("Ready") };

const createServices = (
  load: jest.Mock = jest.fn().mockResolvedValue(ready),
  rebuild: jest.Mock = jest.fn().mockResolvedValue(ready),
): IReportDashboardServices => ({
  dashboard: { load },
  rebuild: { rebuild },
  query: new ReportQueryService(),
});

const renderDashboardHook = async (services: IReportDashboardServices) => renderHook(
  useReportDashboardVM,
  {
    services,
    buildOwnerEmail: "reporter@ctin.vn",
    now: () => new Date("2026-07-31T10:00:00.000Z"),
  },
);

describe("useReportDashboardVM", () => {
  it("loads the default 30 completed-day query and exposes ready cache metrics", async () => {
    const services = createServices();
    const hook = await renderDashboardHook(services);

    expect(services.dashboard.load).toHaveBeenCalledWith(query, expect.any(AbortSignal));
    expect(hook.getResult()).toMatchObject({
      query,
      metrics,
      state: "ready",
      generatedAt: "2026-07-31T08:20:00.000Z",
      canRebuild: true,
    });
  });

  it("does not manufacture zero metrics when the cache is empty", async () => {
    const hook = await renderDashboardHook(createServices(
      jest.fn().mockResolvedValue({ state: "empty" }),
    ));

    expect(hook.getResult().state).toBe("empty");
    expect(hook.getResult().metrics).toBeUndefined();
    expect(hook.getResult().canRebuild).toBe(true);
  });

  it("rebuilds with the same default query and publishes progress feedback", async () => {
    let finish!: (value: ReportDashboardLoadResult) => void;
    const pending = new Promise<ReportDashboardLoadResult>((resolve) => { finish = resolve; });
    const rebuild = jest.fn().mockImplementation(async (request) => {
      request.onProgress("load-tickets");
      return pending;
    });
    const services = createServices(undefined, rebuild);
    const hook = await renderDashboardHook(services);

    let operation!: Promise<void>;
    await act(async () => {
      operation = hook.getResult().rebuild();
      await Promise.resolve();
    });

    expect(hook.getResult()).toMatchObject({
      state: "calculating",
      progressLabel: "Đang tải phiếu hỗ trợ...",
      canRebuild: false,
      canCancel: true,
    });
    expect(rebuild).toHaveBeenCalledWith(expect.objectContaining({
      query,
      buildOwnerEmail: "reporter@ctin.vn",
      signal: expect.any(AbortSignal),
      onProgress: expect.any(Function),
    }));

    await act(async () => {
      finish(ready);
      await operation;
    });
    expect(hook.getResult().state).toBe("ready");
  });

  it("cancels the active rebuild through its AbortController", async () => {
    let receivedSignal: AbortSignal | undefined;
    const rebuild = jest.fn().mockImplementation(({ signal }) => {
      receivedSignal = signal;
      return new Promise<ReportDashboardLoadResult>((_resolve, reject) => {
        signal?.addEventListener("abort", () => {
          const error = new Error("Aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    });
    const hook = await renderDashboardHook(createServices(undefined, rebuild));

    await act(async () => {
      void hook.getResult().rebuild();
      await Promise.resolve();
      hook.getResult().cancel();
      await Promise.resolve();
    });

    expect(receivedSignal?.aborted).toBe(true);
    expect(hook.getResult()).toMatchObject({ state: "ready", metrics, canRebuild: true });
    expect(hook.getResult().canCancel).toBe(false);
  });

  it("treats a resolved AbortError result as cancellation and retains cached metrics", async () => {
    const cancelled: ReportDashboardLoadResult = {
      state: "failed-stale",
      metrics,
      error: "AbortError",
      record: record("Failed"),
    };
    const hook = await renderDashboardHook(createServices(
      undefined,
      jest.fn().mockResolvedValue(cancelled),
    ));

    await act(async () => { await hook.getResult().rebuild(); });

    expect(hook.getResult()).toMatchObject({
      state: "ready",
      metrics,
      generatedAt: "2026-07-31T08:20:00.000Z",
      canRebuild: true,
    });
    expect(hook.getResult().error).toBeUndefined();
  });

  it("retains the last successful metrics as stale when a later reload fails", async () => {
    const load = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockRejectedValueOnce(new Error("Mất kết nối SharePoint"));
    const hook = await renderDashboardHook(createServices(load));

    await act(async () => { await hook.getResult().reload(); });

    expect(hook.getResult()).toMatchObject({
      state: "stale",
      metrics,
      generatedAt: "2026-07-31T08:20:00.000Z",
      error: "Mất kết nối SharePoint",
      canRebuild: true,
    });
  });

  it("uses a new AbortController when retrying a failed load", async () => {
    const signals: AbortSignal[] = [];
    const load = jest.fn().mockImplementation(async (_query, signal: AbortSignal) => {
      signals.push(signal);
      if (signals.length === 1) throw new Error("Lỗi tải dữ liệu");
      return ready;
    });
    const hook = await renderDashboardHook(createServices(load));

    expect(hook.getResult().state).toBe("error");
    await act(async () => { await hook.getResult().reload(); });

    expect(signals).toHaveLength(2);
    expect(signals[1]).not.toBe(signals[0]);
    expect(hook.getResult().state).toBe("ready");
  });

  it("aborts the active request when its consumer unmounts", async () => {
    let receivedSignal: AbortSignal | undefined;
    const load = jest.fn().mockImplementation((_query, signal: AbortSignal) => {
      receivedSignal = signal;
      return new Promise<ReportDashboardLoadResult>(() => undefined);
    });
    const hook = await renderDashboardHook(createServices(load));

    act(() => { hook.unmount(); });

    expect(receivedSignal?.aborted).toBe(true);
  });

  it("disables duplicate rebuild when the service reports another active build", async () => {
    const calculating: ReportDashboardLoadResult = {
      state: "calculating",
      metrics,
      record: record("Calculating"),
    };
    const hook = await renderDashboardHook(createServices(
      undefined,
      jest.fn().mockResolvedValue(calculating),
    ));

    await act(async () => { await hook.getResult().rebuild(); });

    expect(hook.getResult()).toMatchObject({
      state: "calculating",
      metrics,
      canRebuild: false,
      canCancel: false,
    });
  });
});
