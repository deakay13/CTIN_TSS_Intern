import { act } from "react-test-renderer";

import type { IReportMetrics } from "../../../../src/features/reporting/domain/models/ReportMetrics";
import type {
  IReportFilterOptionSettledLoad,
  IReportFilterOptionSnapshot,
  ReportFilterOptionLoadGroup,
} from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import type { IReportQuery } from "../../../../src/features/reporting/domain/models/ReportQuery";
import type { IReportSummaryRecord } from "../../../../src/features/reporting/domain/models/ReportSummary";
import type { ReportDashboardLoadResult } from "../../../../src/features/reporting/services/ReportDashboardService";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import {
  useReportDashboardVM,
  type IReportDashboardServices,
} from "../../../../src/features/reporting/viewmodels/useReportDashboardVM";
import { flushPromises, renderHook } from "../../../helpers/renderHook";
import {
  completeDataQuality,
  partialDataQuality,
} from "../helpers/reportDataQualityFixtures";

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
  cacheKey: `REP2:${"a".repeat(64)}`,
  periodKey: "2026-07",
  buildStatus,
  envelope: {
    schemaVersion: 1,
    query,
    result: {
      generatedAt: "2026-07-31T08:20:00.000Z",
      sourceCounts: { tickets: 15, relatedRows: 22 },
      metrics,
      dataQuality: completeDataQuality(15),
    },
  },
});

const ready: ReportDashboardLoadResult = {
  state: "ready",
  metrics,
  dataQuality: completeDataQuality(15),
  record: record("Ready"),
};

const readyWithMetrics = (nextMetrics: IReportMetrics): ReportDashboardLoadResult => ({
  state: "ready",
  metrics: nextMetrics,
  dataQuality: completeDataQuality(15),
  record: {
    ...record("Ready"),
    envelope: {
      ...record("Ready").envelope,
      result: { ...record("Ready").envelope.result!, metrics: nextMetrics },
    },
  },
});

const options: IReportFilterOptionSnapshot = {
  regions: [
    { key: "North", label: "Miền Bắc", customerIds: [11] },
    { key: "South", label: "Miền Nam", customerIds: [12] },
  ],
  customers: [
    { id: 11, key: "CUS-A", label: "Khách A", regionKey: "North" },
    { id: 12, key: "CUS-B", label: "Khách B", regionKey: "South" },
  ],
  projects: [
    { id: 21, key: "PRJ-A", label: "Dự án A", customerId: 11 },
    { id: 22, key: "PRJ-B", label: "Dự án B", customerId: 12 },
  ],
  teams: [
    { id: 31, key: "L1", label: "Đội L1" },
    { id: 32, key: "L2", label: "Đội L2" },
  ],
  assignees: [
    { id: 41, key: "user-a@ctin.vn", label: "Nguyễn Văn A", teamIds: [31] },
    { id: 42, key: "user-b@ctin.vn", label: "Nguyễn Văn B", teamIds: [32] },
  ],
  ticketTypes: [{ key: "Incident", label: "Incident" }],
  severities: [{ id: 51, key: "Critical", label: "Critical" }],
  statuses: [{ key: "Closed", label: "Closed" }],
  slaStatuses: [{ key: "Breached", label: "Breached" }],
};

const optionsWithoutStatuses: Partial<IReportFilterOptionSnapshot> = {
  regions: options.regions,
  customers: options.customers,
  projects: options.projects,
  teams: options.teams,
  assignees: options.assignees,
  ticketTypes: options.ticketTypes,
  severities: options.severities,
  slaStatuses: options.slaStatuses,
};

const createServices = (
  load: jest.Mock = jest.fn().mockResolvedValue(ready),
  rebuild: jest.Mock = jest.fn().mockResolvedValue(ready),
  loadOptions: jest.Mock = jest.fn().mockResolvedValue(options),
  loadSettled?: jest.Mock,
): IReportDashboardServices => {
  const settledLoader = loadSettled ?? jest.fn().mockImplementation(async (
    _groups: readonly ReportFilterOptionLoadGroup[],
    signal?: AbortSignal,
  ): Promise<IReportFilterOptionSettledLoad> => ({
    options: await loadOptions(signal),
    errors: {},
  }));
  return {
    dashboard: { load },
    rebuild: { rebuild },
    query: new ReportQueryService(),
    filterOptions: {
      loadSettled: settledLoader,
      resolve: jest.fn().mockImplementation((filter, snapshot) => ({ filter, snapshot })),
    },
  };
};

const renderDashboardHook = async (
  services: IReportDashboardServices,
  canLoadData = true,
) => renderHook(
  useReportDashboardVM,
  {
    services,
    buildOwnerEmail: "reporter@ctin.vn",
    canLoadData,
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
      displayedQuery: query,
      metrics,
      state: "ready",
      generatedAt: "2026-07-31T08:20:00.000Z",
      canRebuild: true,
      draftQuery: query,
      appliedQuery: query,
      options,
    });
    expect(services.rebuild.rebuild).toHaveBeenCalledTimes(1);
  });

  it("keeps evaluated partial quality paired with the visible KPI metrics", async () => {
    const dataQuality = partialDataQuality();
    const partialReady: ReportDashboardLoadResult = {
      state: "ready",
      metrics,
      dataQuality,
      record: record("Ready"),
    };
    const hook = await renderDashboardHook(createServices(
      jest.fn().mockResolvedValue(partialReady),
      jest.fn().mockResolvedValue(partialReady),
    ));

    expect(hook.getResult()).toMatchObject({ state: "ready", metrics, dataQuality });
  });

  it("automatically rebuilds the initial ready cache once while retaining cached KPI", async () => {
    const refreshedMetrics: IReportMetrics = { ...metrics, open: 22 };
    let finish!: (result: ReportDashboardLoadResult) => void;
    const pending = new Promise<ReportDashboardLoadResult>((resolve) => { finish = resolve; });
    const rebuild = jest.fn().mockImplementation((request) => {
      request.onProgress("load-tickets");
      return pending;
    });

    const hook = await renderDashboardHook(createServices(undefined, rebuild));

    expect(rebuild).toHaveBeenCalledTimes(1);
    expect(rebuild).toHaveBeenCalledWith(expect.objectContaining({
      query,
      buildOwnerEmail: "reporter@ctin.vn",
      signal: expect.any(AbortSignal),
    }));
    expect(hook.getResult()).toMatchObject({
      state: "calculating",
      metrics,
      progressLabel: "Đang tải phiếu hỗ trợ...",
      canCancel: true,
    });

    await act(async () => {
      finish(readyWithMetrics(refreshedMetrics));
      await flushPromises();
    });

    expect(hook.getResult()).toMatchObject({ state: "ready", metrics: refreshedMetrics });
  });

  it("automatically rebuilds an initial empty cache without fabricating zero KPI", async () => {
    const rebuild = jest.fn().mockResolvedValue(ready);
    const hook = await renderDashboardHook(createServices(
      jest.fn().mockResolvedValue({ state: "empty" }),
      rebuild,
    ));

    expect(rebuild).toHaveBeenCalledTimes(1);
    expect(rebuild).toHaveBeenCalledWith(expect.objectContaining({ query }));
    expect(hook.getResult()).toMatchObject({ state: "ready", metrics });
  });

  it("does not auto-rebuild when another user is already calculating", async () => {
    const calculating: ReportDashboardLoadResult = {
      state: "calculating",
      metrics,
      dataQuality: completeDataQuality(15),
      record: record("Calculating"),
    };
    const rebuild = jest.fn().mockResolvedValue(ready);
    const hook = await renderDashboardHook(createServices(
      jest.fn().mockResolvedValue(calculating),
      rebuild,
    ));

    expect(rebuild).not.toHaveBeenCalled();
    expect(hook.getResult()).toMatchObject({ state: "calculating", canCancel: false });
  });

  it("retries the complete initialization after an initial cache-load error", async () => {
    const load = jest.fn()
      .mockRejectedValueOnce(new Error("Lỗi tải dữ liệu"))
      .mockResolvedValueOnce({ state: "empty" });
    const rebuild = jest.fn().mockResolvedValue(ready);
    const hook = await renderDashboardHook(createServices(load, rebuild));

    expect(hook.getResult().state).toBe("error");
    expect(rebuild).not.toHaveBeenCalled();

    await act(async () => {
      await hook.getResult().retryInitialLoad();
      await flushPromises();
    });

    expect(load).toHaveBeenCalledTimes(2);
    expect(rebuild).toHaveBeenCalledTimes(1);
    expect(hook.getResult()).toMatchObject({ state: "ready", metrics });
  });

  it("does not auto-rebuild when report data is not permitted", async () => {
    const rebuild = jest.fn().mockResolvedValue(ready);
    const hook = await renderDashboardHook(createServices(undefined, rebuild), false);

    expect(rebuild).not.toHaveBeenCalled();
    expect(hook.getResult().state).toBe("empty");
    expect(hook.getResult().metrics).toBeUndefined();
  });

  it("does not let an obsolete initial load rebuild after a newer filter Apply", async () => {
    let finishInitial!: (result: ReportDashboardLoadResult) => void;
    const initialLoad = new Promise<ReportDashboardLoadResult>((resolve) => { finishInitial = resolve; });
    const load = jest.fn()
      .mockReturnValueOnce(initialLoad)
      .mockResolvedValueOnce(ready);
    const rebuild = jest.fn().mockResolvedValue(ready);
    const hook = await renderDashboardHook(createServices(load, rebuild));

    act(() => {
      hook.getResult().updateDraftFilter({
        ...hook.getResult().draftQuery.filter,
        customerCodes: ["CUS-A"],
      });
    });
    await act(async () => { await hook.getResult().apply(); });
    await act(async () => {
      finishInitial(ready);
      await flushPromises();
    });

    expect(rebuild).toHaveBeenCalledTimes(1);
    expect(rebuild).toHaveBeenCalledWith(expect.objectContaining({
      query: expect.objectContaining({
        filter: expect.objectContaining({ customerCodes: ["CUS-A"] }),
      }),
    }));
    expect(hook.getResult().appliedQuery.filter.customerCodes).toEqual(["CUS-A"]);
  });

  it("rebuilds once with the selected filter when Apply changes the query", async () => {
    const services = createServices();
    const hook = await renderDashboardHook(services);
    (services.dashboard.load as jest.Mock).mockClear();
    (services.rebuild.rebuild as jest.Mock).mockClear();

    act(() => {
      hook.getResult().updateDraftFilter({
        ...hook.getResult().draftQuery.filter,
        customerCodes: ["CUS-A"],
      });
    });

    expect(hook.getResult().draftQuery.filter.customerCodes).toEqual(["CUS-A"]);
    expect(hook.getResult().appliedQuery.filter.customerCodes).toEqual([]);

    await act(async () => { await hook.getResult().apply(); });

    expect(services.dashboard.load).not.toHaveBeenCalled();
    expect(services.rebuild.rebuild).toHaveBeenCalledTimes(1);
    expect(services.rebuild.rebuild).toHaveBeenCalledWith(expect.objectContaining({
      query: expect.objectContaining({
        filter: expect.objectContaining({ customerCodes: ["CUS-A"] }),
      }),
    }));
    expect(hook.getResult().appliedQuery.filter.customerCodes).toEqual(["CUS-A"]);
    expect(hook.getResult().displayedQuery.filter.customerCodes).toEqual(["CUS-A"]);
  });

  it("does not reload or rebuild when Apply keeps the normalized query unchanged", async () => {
    const services = createServices();
    const hook = await renderDashboardHook(services);
    (services.dashboard.load as jest.Mock).mockClear();
    (services.rebuild.rebuild as jest.Mock).mockClear();

    await act(async () => { await hook.getResult().apply(); });

    expect(services.dashboard.load).not.toHaveBeenCalled();
    expect(services.rebuild.rebuild).not.toHaveBeenCalled();
    expect(hook.getResult()).toMatchObject({
      appliedQuery: query,
      displayedQuery: query,
      state: "ready",
    });
  });

  it("keeps draft dates separate until Apply loads the selected period", async () => {
    const services = createServices();
    const hook = await renderDashboardHook(services);
    const dateRange = {
      fromInclusive: "2026-06-14T17:00:00.000Z",
      toExclusive: "2026-07-14T17:00:00.000Z",
      timeZone: "Asia/Ho_Chi_Minh" as const,
    };

    act(() => { hook.getResult().updateDraftDateRange(dateRange); });

    expect(hook.getResult().draftQuery.dateRange).toEqual(dateRange);
    expect(hook.getResult().appliedQuery.dateRange).toEqual(query.dateRange);
    (services.dashboard.load as jest.Mock).mockClear();
    (services.rebuild.rebuild as jest.Mock).mockClear();

    await act(async () => { await hook.getResult().apply(); });

    expect(services.dashboard.load).not.toHaveBeenCalled();
    expect(services.rebuild.rebuild).toHaveBeenCalledTimes(1);
    expect(services.rebuild.rebuild).toHaveBeenCalledWith(expect.objectContaining({
      query: expect.objectContaining({ dateRange }),
    }));
    expect(hook.getResult().displayedQuery.dateRange).toEqual(dateRange);
  });

  it("restores one sanitized query into draft, applied and displayed state", async () => {
    const services = createServices();
    const hook = await renderDashboardHook(services);
    const savedQuery: IReportQuery = {
      ...query,
      filter: {
        ...query.filter,
        customerCodes: [" CUS-A ", "CUS-A"],
        teamKeys: [" L1 "],
        assigneeEmails: [" USER-A@CTIN.VN "],
      },
    };
    const sanitizedQuery: IReportQuery = {
      ...query,
      filter: {
        ...query.filter,
        customerCodes: ["CUS-A"],
        teamKeys: ["L1"],
        assigneeEmails: ["user-a@ctin.vn"],
      },
    };

    await act(async () => { await hook.getResult().restoreAndApply(savedQuery); });

    expect(hook.getResult()).toMatchObject({
      draftQuery: sanitizedQuery,
      appliedQuery: sanitizedQuery,
      displayedQuery: sanitizedQuery,
      state: "ready",
    });
    expect(services.dashboard.load).toHaveBeenLastCalledWith(
      sanitizedQuery,
      expect.any(AbortSignal),
    );
  });

  it("commits one normalized restore object to draft and applied while keeping displayed KPI affinity pending", async () => {
    let finishRestore!: (value: ReportDashboardLoadResult) => void;
    const pendingRestore = new Promise<ReportDashboardLoadResult>((resolve) => {
      finishRestore = resolve;
    });
    const load = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockReturnValueOnce(pendingRestore);
    const hook = await renderDashboardHook(createServices(load));
    const initialDisplayedQuery = hook.getResult().displayedQuery;
    const savedQuery: IReportQuery = {
      ...query,
      filter: { ...query.filter, customerCodes: [" CUS-A ", "CUS-A"] },
    };

    let restoreOperation!: Promise<void>;
    await act(async () => {
      restoreOperation = hook.getResult().restoreAndApply(savedQuery);
      await Promise.resolve();
    });

    const normalizedLoadQuery = load.mock.calls[1][0] as IReportQuery;
    expect(hook.getResult().draftQuery).toBe(normalizedLoadQuery);
    expect(hook.getResult().appliedQuery).toBe(normalizedLoadQuery);
    expect(hook.getResult().displayedQuery).toBe(initialDisplayedQuery);
    expect(hook.getResult()).toMatchObject({ state: "loading", metrics, isApplying: true });

    await act(async () => {
      finishRestore(ready);
      await restoreOperation;
    });
    expect(hook.getResult().displayedQuery).toBe(normalizedLoadQuery);
  });

  it("does not let an older restore completion overwrite a newer restored query", async () => {
    let finishA!: (value: ReportDashboardLoadResult) => void;
    let finishB!: (value: ReportDashboardLoadResult) => void;
    const pendingA = new Promise<ReportDashboardLoadResult>((resolve) => { finishA = resolve; });
    const pendingB = new Promise<ReportDashboardLoadResult>((resolve) => { finishB = resolve; });
    const load = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockReturnValueOnce(pendingA)
      .mockReturnValueOnce(pendingB);
    const hook = await renderDashboardHook(createServices(load));
    const initialDisplayedQuery = hook.getResult().displayedQuery;
    const restoredA: IReportQuery = {
      ...query,
      filter: { ...query.filter, customerCodes: ["CUS-A"] },
    };
    const restoredB: IReportQuery = {
      ...query,
      filter: { ...query.filter, customerCodes: ["CUS-B"] },
    };

    let operationA!: Promise<void>;
    let operationB!: Promise<void>;
    await act(async () => {
      operationA = hook.getResult().restoreAndApply(restoredA);
      await Promise.resolve();
      operationB = hook.getResult().restoreAndApply(restoredB);
      await Promise.resolve();
    });
    expect((load.mock.calls[1][1] as AbortSignal).aborted).toBe(true);

    await act(async () => {
      finishA(ready);
      await operationA;
    });
    expect(hook.getResult().appliedQuery.filter.customerCodes).toEqual(["CUS-B"]);
    expect(hook.getResult().displayedQuery).toBe(initialDisplayedQuery);
    expect(hook.getResult().isApplying).toBe(true);

    await act(async () => {
      finishB(ready);
      await operationB;
    });
    expect(hook.getResult().appliedQuery.filter.customerCodes).toEqual(["CUS-B"]);
    expect(hook.getResult().displayedQuery.filter.customerCodes).toEqual(["CUS-B"]);
    expect(hook.getResult().isApplying).toBe(false);
  });

  it("keeps the restored intent applied but the previous KPI query displayed when restore load fails", async () => {
    const load = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockRejectedValueOnce(new Error("REPORT_CACHE_RELOAD_MISSING"));
    const hook = await renderDashboardHook(createServices(load));
    const savedQuery: IReportQuery = {
      ...query,
      filter: { ...query.filter, customerCodes: ["CUS-A"] },
    };

    await act(async () => { await hook.getResult().restoreAndApply(savedQuery); });

    expect(hook.getResult()).toMatchObject({
      draftQuery: savedQuery,
      appliedQuery: savedQuery,
      displayedQuery: query,
      state: "stale",
      metrics,
      error: "REPORT_CACHE_RELOAD_MISSING",
      isApplying: false,
    });
  });

  it("does not commit or load a restored query rejected by current options", async () => {
    const services = createServices();
    const resolve = services.filterOptions.resolve as jest.Mock;
    resolve.mockImplementation(() => { throw new Error("REPORT_FILTER_OPTION_INVALID"); });
    const hook = await renderDashboardHook(services);
    const savedQuery: IReportQuery = {
      ...query,
      filter: { ...query.filter, customerCodes: ["CUS-A"] },
    };

    await act(async () => { await hook.getResult().restoreAndApply(savedQuery); });

    expect(services.dashboard.load).toHaveBeenCalledTimes(1);
    expect(hook.getResult()).toMatchObject({
      draftQuery: query,
      appliedQuery: query,
      displayedQuery: query,
      state: "stale",
      metrics,
      error: "REPORT_FILTER_OPTION_INVALID",
      isApplying: false,
    });
  });

  it("keeps a valid pending restore authoritative when a later restore fails validation", async () => {
    const restoredMetrics: IReportMetrics = { ...metrics, open: 404 };
    let finishRestore!: (value: ReportDashboardLoadResult) => void;
    const pendingRestore = new Promise<ReportDashboardLoadResult>((resolve) => {
      finishRestore = resolve;
    });
    const load = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockReturnValueOnce(pendingRestore);
    const services = createServices(load);
    const resolve = services.filterOptions.resolve as jest.Mock;
    const hook = await renderDashboardHook(services);
    const validRestore: IReportQuery = {
      ...query,
      filter: { ...query.filter, customerCodes: ["CUS-A"] },
    };
    const invalidRestore: IReportQuery = {
      ...query,
      filter: { ...query.filter, customerCodes: ["CUS-B"] },
    };

    let validOperation!: Promise<void>;
    await act(async () => {
      validOperation = hook.getResult().restoreAndApply(validRestore);
      await Promise.resolve();
    });
    const validSignal = load.mock.calls[1][1] as AbortSignal;
    resolve.mockImplementation(() => { throw new Error("REPORT_FILTER_OPTION_INVALID"); });

    await act(async () => { await hook.getResult().restoreAndApply(invalidRestore); });

    expect(validSignal.aborted).toBe(false);
    expect(load).toHaveBeenCalledTimes(2);
    expect(hook.getResult()).toMatchObject({
      state: "loading",
      isApplying: true,
      canRebuild: false,
      appliedQuery: validRestore,
    });

    await act(async () => {
      finishRestore(readyWithMetrics(restoredMetrics));
      await validOperation;
    });
    expect(hook.getResult()).toMatchObject({
      state: "ready",
      metrics: restoredMetrics,
      isApplying: false,
      appliedQuery: validRestore,
      displayedQuery: validRestore,
    });
  });

  it("keeps an active rebuild and its progress authoritative when restore validation fails", async () => {
    const rebuiltMetrics: IReportMetrics = { ...metrics, resolved: 505 };
    let finishRebuild!: (value: ReportDashboardLoadResult) => void;
    let rebuildRequest!: Parameters<IReportDashboardServices["rebuild"]["rebuild"]>[0];
    const pendingRebuild = new Promise<ReportDashboardLoadResult>((resolve) => {
      finishRebuild = resolve;
    });
    const rebuild = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockImplementation((request) => {
        rebuildRequest = request;
        return pendingRebuild;
      });
    const services = createServices(undefined, rebuild);
    const resolve = services.filterOptions.resolve as jest.Mock;
    const hook = await renderDashboardHook(services);
    const invalidRestore: IReportQuery = {
      ...query,
      filter: { ...query.filter, customerCodes: ["CUS-A"] },
    };

    let rebuildOperation!: Promise<void>;
    await act(async () => {
      rebuildOperation = hook.getResult().rebuild();
      await Promise.resolve();
    });
    resolve.mockImplementation(() => { throw new Error("REPORT_FILTER_OPTION_INVALID"); });

    await act(async () => { await hook.getResult().restoreAndApply(invalidRestore); });

    expect(rebuildRequest.signal?.aborted).toBe(false);
    expect(hook.getResult()).toMatchObject({
      state: "calculating",
      progressLabel: "Đang chuẩn bị tính báo cáo...",
      canCancel: true,
      canRebuild: false,
      appliedQuery: query,
    });
    act(() => { rebuildRequest.onProgress("save-summary"); });
    expect(hook.getResult().progressLabel).toBe("Đang lưu báo cáo...");

    await act(async () => {
      finishRebuild(readyWithMetrics(rebuiltMetrics));
      await rebuildOperation;
    });
    expect(hook.getResult()).toMatchObject({
      state: "ready",
      metrics: rebuiltMetrics,
      canCancel: false,
      appliedQuery: query,
      displayedQuery: query,
    });
  });

  it("invalidates an active rebuild before applying a restored query", async () => {
    const restoredMetrics: IReportMetrics = { ...metrics, breached: 303 };
    let finishRebuild!: (value: ReportDashboardLoadResult) => void;
    let rebuildRequest!: Parameters<IReportDashboardServices["rebuild"]["rebuild"]>[0];
    const pendingRebuild = new Promise<ReportDashboardLoadResult>((resolve) => {
      finishRebuild = resolve;
    });
    const rebuild = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockImplementation((request) => {
        rebuildRequest = request;
        return pendingRebuild;
      });
    const load = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockResolvedValueOnce(readyWithMetrics(restoredMetrics));
    const hook = await renderDashboardHook(createServices(load, rebuild));
    const savedQuery: IReportQuery = {
      ...query,
      filter: { ...query.filter, customerCodes: ["CUS-B"] },
    };

    let rebuildOperation!: Promise<void>;
    await act(async () => {
      rebuildOperation = hook.getResult().rebuild();
      await Promise.resolve();
    });
    await act(async () => { await hook.getResult().restoreAndApply(savedQuery); });

    expect(rebuildRequest.signal?.aborted).toBe(true);
    act(() => { rebuildRequest.onProgress("save-summary"); });
    expect(hook.getResult()).toMatchObject({ state: "ready", metrics: restoredMetrics });
    await act(async () => {
      finishRebuild(ready);
      await rebuildOperation;
    });
    expect(hook.getResult()).toMatchObject({
      draftQuery: savedQuery,
      appliedQuery: savedQuery,
      displayedQuery: savedQuery,
      state: "ready",
      metrics: restoredMetrics,
    });
  });

  it("always rebuilds the currently applied query", async () => {
    const services = createServices();
    const hook = await renderDashboardHook(services);

    act(() => {
      hook.getResult().updateDraftFilter({
        ...hook.getResult().draftQuery.filter,
        customerCodes: ["CUS-A"],
      });
    });
    await act(async () => { await hook.getResult().apply(); });

    expect(services.rebuild.rebuild).toHaveBeenCalledWith(expect.objectContaining({
      query: expect.objectContaining({
        filter: expect.objectContaining({ customerCodes: ["CUS-A"] }),
      }),
    }));
  });

  it("rebuilds an applied year-to-date range through the current instant", async () => {
    const services = createServices();
    const hook = await renderDashboardHook(services);
    const yearToDateRange = {
      fromInclusive: "2025-12-31T17:00:00.000Z",
      toExclusive: "2026-08-12T10:12:00.000Z",
      timeZone: "Asia/Ho_Chi_Minh" as const,
    };
    (services.rebuild.rebuild as jest.Mock).mockClear();

    act(() => {
      hook.getResult().updateDraftDateRange(yearToDateRange);
    });
    await act(async () => { await hook.getResult().apply(); });

    expect(Date.parse(yearToDateRange.toExclusive)).toBeLessThanOrEqual(
      Date.parse("2026-08-12T10:12:00.000Z"),
    );
    expect(services.rebuild.rebuild).toHaveBeenCalledTimes(1);
    expect(services.rebuild.rebuild).toHaveBeenCalledWith(expect.objectContaining({
      query: expect.objectContaining({ dateRange: yearToDateRange }),
    }));
  });

  it("does not commit or load a draft rejected by option resolution", async () => {
    const services = createServices();
    const resolve = services.filterOptions.resolve as jest.Mock;
    resolve.mockImplementation(() => { throw new Error("REPORT_FILTER_OPTION_INVALID"); });
    const hook = await renderDashboardHook(services);

    act(() => {
      hook.getResult().updateDraftFilter({
        ...hook.getResult().draftQuery.filter,
        customerCodes: ["CUS-A"],
      });
    });
    await act(async () => { await hook.getResult().apply(); });

    expect(services.dashboard.load).toHaveBeenCalledTimes(1);
    expect(hook.getResult().appliedQuery.filter.customerCodes).toEqual([]);
    expect(hook.getResult()).toMatchObject({
      state: "stale",
      metrics,
      error: "REPORT_FILTER_OPTION_INVALID",
      isApplying: false,
    });
  });

  it("keeps KPI query A displayed after Apply B rebuild fails, then moves display affinity on reload B success", async () => {
    const load = jest.fn().mockResolvedValue(ready);
    const rebuild = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockRejectedValueOnce(new Error("REPORT_CACHE_RELOAD_MISSING"));
    const services = createServices(load, rebuild);
    const hook = await renderDashboardHook(services);

    act(() => {
      hook.getResult().updateDraftFilter({
        ...hook.getResult().draftQuery.filter,
        customerCodes: ["CUS-B"],
      });
    });
    await act(async () => { await hook.getResult().apply(); });

    expect(hook.getResult()).toMatchObject({
      state: "stale",
      metrics,
      error: "REPORT_CACHE_RELOAD_MISSING",
    });
    expect(hook.getResult().appliedQuery.filter.customerCodes).toEqual(["CUS-B"]);
    expect(hook.getResult().displayedQuery.filter.customerCodes).toEqual([]);

    await act(async () => { await hook.getResult().reload(); });

    expect(hook.getResult().displayedQuery.filter.customerCodes).toEqual(["CUS-B"]);

    expect(load).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filter: expect.objectContaining({ customerCodes: ["CUS-B"] }),
      }),
      expect.any(AbortSignal),
    );
  });

  it("moves display affinity to applied query B when rebuild B supplies current metrics", async () => {
    const metricsB: IReportMetrics = { ...metrics, closed: 206 };
    const rebuild = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockResolvedValue(readyWithMetrics(metricsB));
    const hook = await renderDashboardHook(createServices(undefined, rebuild));

    act(() => {
      hook.getResult().updateDraftFilter({
        ...hook.getResult().draftQuery.filter,
        customerCodes: ["CUS-B"],
      });
    });
    await act(async () => { await hook.getResult().apply(); });

    expect(hook.getResult()).toMatchObject({ state: "ready", metrics: metricsB });
    expect(hook.getResult().displayedQuery.filter.customerCodes).toEqual(["CUS-B"]);
  });

  it("removes a project draft that no longer belongs to the changed customer", async () => {
    const hook = await renderDashboardHook(createServices());

    act(() => {
      hook.getResult().updateDraftFilter({
        ...hook.getResult().draftQuery.filter,
        customerCodes: ["CUS-A"],
        projectCodes: ["PRJ-A"],
      });
      hook.getResult().updateDraftFilter({
        ...hook.getResult().draftQuery.filter,
        customerCodes: ["CUS-B"],
        projectCodes: ["PRJ-A"],
      });
    });

    expect(hook.getResult().draftQuery.filter.customerCodes).toEqual(["CUS-B"]);
    expect(hook.getResult().draftQuery.filter.projectCodes).toEqual([]);
  });

  it("removes an assignee draft that no longer belongs to the changed team", async () => {
    const hook = await renderDashboardHook(createServices());

    act(() => {
      hook.getResult().updateDraftFilter({
        ...hook.getResult().draftQuery.filter,
        teamKeys: ["L1"],
        assigneeEmails: ["user-a@ctin.vn"],
      });
      hook.getResult().updateDraftFilter({
        ...hook.getResult().draftQuery.filter,
        teamKeys: ["L2"],
        assigneeEmails: ["user-a@ctin.vn"],
      });
    });

    expect(hook.getResult().draftQuery.filter.teamKeys).toEqual(["L2"]);
    expect(hook.getResult().draftQuery.filter.assigneeEmails).toEqual([]);
  });

  it("does not let an older Apply rebuild overwrite a newer Apply", async () => {
    let finishA!: (value: ReportDashboardLoadResult) => void;
    const pendingA = new Promise<ReportDashboardLoadResult>((resolve) => { finishA = resolve; });
    const rebuild = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockReturnValueOnce(pendingA)
      .mockResolvedValueOnce(ready);
    const hook = await renderDashboardHook(createServices(undefined, rebuild));

    let applyA!: Promise<void>;
    let applyB!: Promise<void>;
    act(() => {
      hook.getResult().updateDraftFilter({
        ...hook.getResult().draftQuery.filter,
        customerCodes: ["CUS-A"],
      });
    });
    await act(async () => {
      applyA = hook.getResult().apply();
      await Promise.resolve();
    });
    expect(hook.getResult().isApplying).toBe(true);
    expect(hook.getResult().appliedQuery.filter.customerCodes).toEqual(["CUS-A"]);
    act(() => {
      hook.getResult().updateDraftFilter({
        ...hook.getResult().draftQuery.filter,
        customerCodes: ["CUS-B"],
      });
    });
    await act(async () => {
      applyB = hook.getResult().apply();
      await Promise.resolve();
    });

    await act(async () => { await applyB; });
    await act(async () => {
      finishA(ready);
      await applyA;
    });

    expect(hook.getResult().appliedQuery.filter.customerCodes).toEqual(["CUS-B"]);
    expect(hook.getResult().isApplying).toBe(false);
  });

  it("invalidates an older rebuild so its progress and success cannot overwrite applied cache B", async () => {
    const metricsB: IReportMetrics = { ...metrics, new: 101 };
    let finishRebuild!: (value: ReportDashboardLoadResult) => void;
    let rebuildRequest!: Parameters<IReportDashboardServices["rebuild"]["rebuild"]>[0];
    const pendingRebuild = new Promise<ReportDashboardLoadResult>((resolve) => {
      finishRebuild = resolve;
    });
    const rebuild = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockImplementationOnce((request) => {
        rebuildRequest = request;
        return pendingRebuild;
      })
      .mockResolvedValueOnce(readyWithMetrics(metricsB));
    const hook = await renderDashboardHook(createServices(undefined, rebuild));

    let rebuildOperation!: Promise<void>;
    await act(async () => {
      rebuildOperation = hook.getResult().rebuild();
      await Promise.resolve();
    });
    act(() => {
      hook.getResult().updateDraftFilter({
        ...hook.getResult().draftQuery.filter,
        customerCodes: ["CUS-B"],
      });
    });
    await act(async () => { await hook.getResult().apply(); });

    expect(rebuildRequest.signal?.aborted).toBe(true);
    act(() => { rebuildRequest.onProgress("save-summary"); });
    await act(async () => {
      finishRebuild(ready);
      await rebuildOperation;
    });

    expect(hook.getResult()).toMatchObject({ state: "ready", metrics: metricsB });
    expect(hook.getResult().appliedQuery.filter.customerCodes).toEqual(["CUS-B"]);
  });

  it("invalidates an older rebuild before reloading the applied query", async () => {
    const reloadedMetrics: IReportMetrics = { ...metrics, open: 202 };
    let finishRebuild!: (value: ReportDashboardLoadResult) => void;
    let rebuildSignal: AbortSignal | undefined;
    const pendingRebuild = new Promise<ReportDashboardLoadResult>((resolve) => {
      finishRebuild = resolve;
    });
    const rebuild = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockImplementation(({ signal }) => {
        rebuildSignal = signal;
        return pendingRebuild;
      });
    const load = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockResolvedValueOnce(readyWithMetrics(reloadedMetrics));
    const hook = await renderDashboardHook(createServices(load, rebuild));

    let rebuildOperation!: Promise<void>;
    await act(async () => {
      rebuildOperation = hook.getResult().rebuild();
      await Promise.resolve();
    });
    await act(async () => { await hook.getResult().reload(); });

    expect(rebuildSignal?.aborted).toBe(true);
    await act(async () => {
      finishRebuild(ready);
      await rebuildOperation;
    });
    expect(hook.getResult()).toMatchObject({ state: "ready", metrics: reloadedMetrics });
  });

  it("publishes healthy first-load groups and retries only the failed source group", async () => {
    const loadSettled = jest.fn()
      .mockResolvedValueOnce({
        options: optionsWithoutStatuses,
        errors: { statuses: "REPORT_FILTER_OPTION_SOURCE_INVALID" },
      })
      .mockResolvedValueOnce({
        options: { statuses: options.statuses },
        errors: {},
      });
    const hook = await renderDashboardHook(createServices(
      undefined,
      undefined,
      undefined,
      loadSettled,
    ));

    expect(hook.getResult().options).toMatchObject({
      customers: options.customers,
      teams: options.teams,
      statuses: [],
    });
    expect(hook.getResult().optionErrors).toEqual({
      statuses: "REPORT_FILTER_OPTION_SOURCE_INVALID",
    });

    await act(async () => { await hook.getResult().retryOptions(); });

    expect(loadSettled).toHaveBeenNthCalledWith(2, ["statuses"], expect.any(AbortSignal));
    expect(hook.getResult().options).toMatchObject({
      customers: options.customers,
      teams: options.teams,
      statuses: options.statuses,
    });
    expect(hook.getResult().optionErrors).toEqual({});
  });

  it("preserves healthy groups and replaces raw failed-group messages with safe errors", async () => {
    const loadSettled = jest.fn().mockResolvedValue({
      options: optionsWithoutStatuses,
      errors: { statuses: "SharePoint 500: confidential response body" },
    });
    const hook = await renderDashboardHook(createServices(
      undefined,
      undefined,
      undefined,
      loadSettled,
    ));

    const previousCustomers = hook.getResult().options?.customers;
    await act(async () => { await hook.getResult().retryOptions(); });

    expect(hook.getResult().options?.customers).toBe(previousCustomers);
    expect(hook.getResult().optionErrors).toEqual({
      statuses: "REPORT_FILTER_OPTION_SOURCE_INVALID",
    });
    expect(JSON.stringify(hook.getResult().optionErrors)).not.toContain("confidential");
  });

  it("keeps option retry pending until the current failed group settles", async () => {
    let finish!: (value: IReportFilterOptionSettledLoad) => void;
    const pending = new Promise<IReportFilterOptionSettledLoad>((resolve) => { finish = resolve; });
    const loadSettled = jest.fn()
      .mockResolvedValueOnce({
        options: optionsWithoutStatuses,
        errors: { statuses: "REPORT_FILTER_OPTION_SOURCE_INVALID" },
      })
      .mockReturnValueOnce(pending);
    const hook = await renderDashboardHook(createServices(
      undefined,
      undefined,
      undefined,
      loadSettled,
    ));

    let retry!: Promise<void>;
    await act(async () => {
      retry = hook.getResult().retryOptions();
      await Promise.resolve();
    });
    expect(hook.getResult().isLoadingOptions).toBe(true);

    await act(async () => {
      finish({ options: {}, errors: { statuses: "REPORT_FILTER_OPTION_SOURCE_INVALID" } });
      await retry;
    });

    expect(hook.getResult().isLoadingOptions).toBe(false);
    expect(hook.getResult().optionErrors.statuses).toBe("REPORT_FILTER_OPTION_SOURCE_INVALID");
  });

  it("does not let an older failed-group retry overwrite a newer generation", async () => {
    let finishA!: (value: IReportFilterOptionSettledLoad) => void;
    let finishB!: (value: IReportFilterOptionSettledLoad) => void;
    const pendingA = new Promise<IReportFilterOptionSettledLoad>((resolve) => { finishA = resolve; });
    const pendingB = new Promise<IReportFilterOptionSettledLoad>((resolve) => { finishB = resolve; });
    const loadSettled = jest.fn()
      .mockResolvedValueOnce({
        options: optionsWithoutStatuses,
        errors: { statuses: "REPORT_FILTER_OPTION_SOURCE_INVALID" },
      })
      .mockReturnValueOnce(pendingA)
      .mockReturnValueOnce(pendingB);
    const hook = await renderDashboardHook(createServices(
      undefined,
      undefined,
      undefined,
      loadSettled,
    ));

    let retryA!: Promise<void>;
    let retryB!: Promise<void>;
    await act(async () => {
      retryA = hook.getResult().retryOptions();
      await Promise.resolve();
      retryB = hook.getResult().retryOptions();
      await Promise.resolve();
    });
    await act(async () => {
      finishA({ options: { statuses: [{ key: "Open", label: "Open" }] }, errors: {} });
      await retryA;
    });

    expect(hook.getResult().isLoadingOptions).toBe(true);
    expect(hook.getResult().options?.statuses).toEqual([]);

    await act(async () => {
      finishB({ options: { statuses: [{ key: "Closed", label: "Closed" }] }, errors: {} });
      await retryB;
    });

    expect(hook.getResult().options?.statuses).toEqual([{ key: "Closed", label: "Closed" }]);
    expect(hook.getResult().isLoadingOptions).toBe(false);
  });

  it("does not manufacture zero metrics while an empty cache is rebuilding", async () => {
    let finish!: (result: ReportDashboardLoadResult) => void;
    const pending = new Promise<ReportDashboardLoadResult>((resolve) => { finish = resolve; });
    const rebuild = jest.fn().mockReturnValue(pending);
    const hook = await renderDashboardHook(createServices(
      jest.fn().mockResolvedValue({ state: "empty" }),
      rebuild,
    ));

    expect(hook.getResult().state).toBe("calculating");
    expect(hook.getResult().metrics).toBeUndefined();
    expect(hook.getResult().canRebuild).toBe(false);

    await act(async () => {
      finish(ready);
      await flushPromises();
    });

    expect(hook.getResult()).toMatchObject({ state: "ready", metrics });
  });

  it("rebuilds with the same default query and publishes progress feedback", async () => {
    let finish!: (value: ReportDashboardLoadResult) => void;
    const pending = new Promise<ReportDashboardLoadResult>((resolve) => { finish = resolve; });
    const rebuild = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockImplementation(async (request) => {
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
    const rebuild = jest.fn()
      .mockResolvedValueOnce(ready)
      .mockImplementation(({ signal }) => {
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
      dataQuality: completeDataQuality(15),
      error: "AbortError",
      record: record("Failed"),
    };
    const hook = await renderDashboardHook(createServices(
      undefined,
      jest.fn().mockResolvedValueOnce(ready).mockResolvedValue(cancelled),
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

  it("aborts all outstanding dashboard and option work when its consumer unmounts", async () => {
    let receivedSignal: AbortSignal | undefined;
    let optionSignal: AbortSignal | undefined;
    const load = jest.fn().mockImplementation((_query, signal: AbortSignal) => {
      receivedSignal = signal;
      return new Promise<ReportDashboardLoadResult>(() => undefined);
    });
    const loadOptions = jest.fn().mockImplementation((signal: AbortSignal) => {
      optionSignal = signal;
      return new Promise<IReportFilterOptionSnapshot>(() => undefined);
    });
    const hook = await renderDashboardHook(createServices(load, undefined, loadOptions));

    act(() => { hook.unmount(); });

    expect(receivedSignal?.aborted).toBe(true);
    expect(optionSignal?.aborted).toBe(true);
  });

  it("aborts an automatic rebuild when its consumer unmounts", async () => {
    let rebuildSignal: AbortSignal | undefined;
    const rebuild = jest.fn().mockImplementation(({ signal }) => {
      rebuildSignal = signal;
      return new Promise<ReportDashboardLoadResult>(() => undefined);
    });
    const hook = await renderDashboardHook(createServices(undefined, rebuild));

    expect(rebuild).toHaveBeenCalledTimes(1);
    act(() => { hook.unmount(); });

    expect(rebuildSignal?.aborted).toBe(true);
  });

  it("disables duplicate rebuild when the service reports another active build", async () => {
    const calculating: ReportDashboardLoadResult = {
      state: "calculating",
      metrics,
      dataQuality: completeDataQuality(15),
      record: record("Calculating"),
    };
    const hook = await renderDashboardHook(createServices(
      undefined,
      jest.fn().mockResolvedValue(calculating),
    ));

    expect(hook.getResult()).toMatchObject({
      state: "calculating",
      metrics,
      canRebuild: false,
      canCancel: false,
    });
  });
});
