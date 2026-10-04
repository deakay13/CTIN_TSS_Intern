import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import { createNotEvaluatedReportDataQuality } from "../../../../src/features/reporting/domain/models/ReportDataQuality";
import type {
  IReportExportArtifact,
  IReportExportRequest,
  IReportPrintPayload,
} from "../../../../src/features/reporting/domain/models/ReportExport";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import type ReportExportService from "../../../../src/features/reporting/services/ReportExportService";
import {
  useReportExportVM,
  type IUseReportExportVMOptions,
} from "../../../../src/features/reporting/viewmodels/useReportExportVM";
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

const query = new ReportQueryService().createDefaultQuery(new Date("2026-08-01T10:00:00.000Z"));
const request: IReportExportRequest = { reportType: "Dashboard", query, format: "xlsx" };
const artifact: IReportExportArtifact = {
  fileName: "rep-dashboard-20260801.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", bytes: new Uint8Array([1]),
};
const printPayload: IReportPrintPayload = {
  dataset: { columns: [], rows: [], dataQuality: createNotEvaluatedReportDataQuality() },
  generatedAtIso: "2026-08-01T10:00:00.000Z",
  query,
  reportType: "Dashboard",
  rowCount: 0,
};

const createService = (): jest.Mocked<Pick<ReportExportService, "prepare" | "export">> => ({
  prepare: jest.fn().mockResolvedValue({ kind: "confirm", rowCount: 1, request }),
  export: jest.fn().mockResolvedValue({ kind: "ready", rowCount: 1, artifact }),
});

const renderExportHook = async (
  service: jest.Mocked<Pick<ReportExportService, "prepare" | "export">>,
  onArtifact = jest.fn(),
  nextRequest = request,
) => renderHook(useReportExportVM, { service, request: nextRequest, onArtifact });

describe("useReportExportVM", () => {
  it("prepares a confirmation before it exports", async () => {
    const service = createService();
    const hook = await renderExportHook(service);

    await act(async () => { await hook.getResult().prepare(); });

    expect(hook.getResult()).toMatchObject({ state: "confirm", rowCount: 1 });
    expect(service.export).not.toHaveBeenCalled();
  });

  it("makes confirm idempotent while an export is pending", async () => {
    let finish!: (result: { kind: "ready"; rowCount: number; artifact: IReportExportArtifact }) => void;
    const service = createService();
    service.export.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const hook = await renderExportHook(service);
    await act(async () => { await hook.getResult().prepare(); });

    let first!: Promise<void>;
    await act(async () => {
      first = hook.getResult().confirm();
      await Promise.resolve();
      await hook.getResult().confirm();
    });
    expect(service.export).toHaveBeenCalledTimes(1);

    await act(async () => { finish({ kind: "ready", rowCount: 1, artifact }); await first; });
    expect(hook.getResult().state).toBe("ready");
  });

  it("cancels confirmation without loading data", async () => {
    const service = createService();
    const hook = await renderExportHook(service);
    await act(async () => { await hook.getResult().prepare(); });

    act(() => { hook.getResult().cancel(); });
    expect(hook.getResult().state).toBe("idle");
    expect(service.export).not.toHaveBeenCalled();
  });

  it("aborts a stale preparation and returns to idle for a changed query", async () => {
    let staleSignal: AbortSignal | undefined;
    let resolveStale!: (value: { kind: "confirm"; rowCount: number; request: IReportExportRequest }) => void;
    const service = createService();
    service.prepare.mockImplementation((_request, signal) => {
      staleSignal = signal;
      return new Promise((resolve) => { resolveStale = resolve; });
    });
    const hook = await renderExportHook(service);
    let preparing!: Promise<void>;
    await act(async () => { preparing = hook.getResult().prepare(); await Promise.resolve(); });
    const changedRequest: IReportExportRequest = {
      ...request,
      query: { ...query, filter: { ...query.filter, customerCodes: ["CUS-A"] } },
    };

    await hook.rerender({ service, request: changedRequest, onArtifact: jest.fn() });
    expect(staleSignal?.aborted).toBe(true);
    expect(hook.getResult().state).toBe("idle");

    await act(async () => { resolveStale({ kind: "confirm", rowCount: 1, request }); await preparing; });
    expect(hook.getResult().state).toBe("idle");
  });

  it("maps forbidden and arbitrary count failures to safe messages", async () => {
    const service = createService();
    service.prepare
      .mockRejectedValueOnce(new Error("FORBIDDEN"))
      .mockRejectedValueOnce(new Error("SharePoint secret response"));
    const hook = await renderExportHook(service);

    await act(async () => { await hook.getResult().prepare(); });
    expect(hook.getResult()).toMatchObject({ state: "error", error: "Bạn không có quyền truy cập vào Tổng quan & Báo cáo của hệ thống TSS." });

    await act(async () => { await hook.getResult().prepare(); });
    expect(hook.getResult()).toMatchObject({ state: "error", error: "Không thể xuất báo cáo. Vui lòng thử lại." });
    expect(hook.getResult().error).not.toContain("secret");
  });

  it("maps configured export errors safely and exposes a print preview without downloading", async () => {
    const service = createService();
    service.prepare
      .mockRejectedValueOnce(new Error("REPORT_EXPORT_LIMIT_UNAVAILABLE"))
      .mockRejectedValueOnce(new Error("REPORT_EXPORT_LOAD_FAILED"));
    const onArtifact = jest.fn();
    const hook = await renderExportHook(service, onArtifact);

    await act(async () => { await hook.getResult().prepare(); });
    expect(hook.getResult().error).toBe("Xuất báo cáo tạm thời chưa được cấu hình.");
    await act(async () => { await hook.getResult().prepare(); });
    expect(hook.getResult().error).toBe("Dữ liệu báo cáo hiện không khả dụng. Vui lòng thử lại.");

    service.prepare.mockResolvedValue({ kind: "confirm", rowCount: 0, request: { ...request, format: "print" } });
    service.export.mockResolvedValue({ kind: "print-ready", rowCount: 0, payload: printPayload });
    await act(async () => { await hook.getResult().prepare(); });
    await act(async () => { await hook.getResult().confirm(); });
    expect(hook.getResult()).toMatchObject({ state: "print-ready", printPayload });
    expect(onArtifact).not.toHaveBeenCalled();

    act(() => { hook.getResult().dismissPrint(); });
    expect(hook.getResult().state).toBe("idle");
  });

  it("aborts a stale export without emitting its artifact", async () => {
    let exportSignal: AbortSignal | undefined;
    let finish!: (value: { kind: "ready"; rowCount: number; artifact: IReportExportArtifact }) => void;
    const service = createService();
    service.export.mockImplementation((_request, signal) => {
      exportSignal = signal;
      return new Promise((resolve) => { finish = resolve; });
    });
    const onArtifact = jest.fn();
    const hook = await renderExportHook(service, onArtifact);
    await act(async () => { await hook.getResult().prepare(); });
    let exporting!: Promise<void>;
    await act(async () => { exporting = hook.getResult().confirm(); await Promise.resolve(); });
    const changedRequest: IReportExportRequest = {
      ...request,
      query: { ...query, filter: { ...query.filter, customerCodes: ["CUS-B"] } },
    };

    await hook.rerender({ service, request: changedRequest, onArtifact });
    expect(exportSignal?.aborted).toBe(true);
    await act(async () => { finish({ kind: "ready", rowCount: 1, artifact }); await exporting; });

    expect(hook.getResult().state).toBe("idle");
    expect(onArtifact).not.toHaveBeenCalled();
  });

  it("does not publish ready when onArtifact synchronously changes the request", async () => {
    const service = createService();
    const changedRequest: IReportExportRequest = {
      ...request,
      query: { ...query, filter: { ...query.filter, customerCodes: ["CUS-C"] } },
    };
    type HookProps = IUseReportExportVMOptions;
    let result!: ReturnType<typeof useReportExportVM>;
    let renderer!: ReactTestRenderer;
    const TestComponent = (props: HookProps): null => {
      result = useReportExportVM(props);
      return null;
    };
    const onArtifact = jest.fn(() => {
      renderer.update(React.createElement(TestComponent, { service, request: changedRequest, onArtifact }));
    });
    await act(async () => {
      renderer = create(React.createElement(TestComponent, { service, request, onArtifact }));
      await Promise.resolve();
    });
    await act(async () => { await result.prepare(); });

    await act(async () => { await result.confirm(); });

    expect(onArtifact).toHaveBeenCalledWith(artifact);
    expect(result.state).toBe("idle");
    expect(result.artifact).toBeUndefined();
    renderer.unmount();
  });

  it("publishes only complete atomic snapshots across async transitions", async () => {
    let finishPrepare!: (value: { kind: "confirm"; rowCount: number; request: IReportExportRequest }) => void;
    const service = createService();
    service.prepare.mockReturnValue(new Promise((resolve) => { finishPrepare = resolve; }));
    const snapshots: Array<ReturnType<typeof useReportExportVM>> = [];
    let result!: ReturnType<typeof useReportExportVM>;
    const TestComponent = (): null => {
      result = useReportExportVM({ service, request, onArtifact: jest.fn() });
      snapshots.push(result);
      return null;
    };
    let renderer!: ReactTestRenderer;
    await act(async () => { renderer = create(React.createElement(TestComponent)); });
    let preparing!: Promise<void>;
    await act(async () => { preparing = result.prepare(); await Promise.resolve(); });
    await act(async () => { finishPrepare({ kind: "confirm", rowCount: 7, request }); await preparing; });

    expect(snapshots.every((snapshot) => {
      if (snapshot.state === "idle" || snapshot.state === "counting") {
        return snapshot.rowCount === undefined && snapshot.maximumSynchronousRows === undefined &&
          snapshot.artifact === undefined && snapshot.error === undefined;
      }
      if (snapshot.state === "confirm") {
        return snapshot.rowCount === 7 && snapshot.maximumSynchronousRows === undefined &&
          snapshot.artifact === undefined && snapshot.error === undefined;
      }
      return true;
    })).toBe(true);
    renderer.unmount();
  });

  it("does not emit an artifact when unmounted before a resolved export continuation", async () => {
    let finish!: (value: { kind: "ready"; rowCount: number; artifact: IReportExportArtifact }) => void;
    const service = createService();
    service.export.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const onArtifact = jest.fn();
    let result!: ReturnType<typeof useReportExportVM>;
    const TestComponent = (): null => {
      result = useReportExportVM({ service, request, onArtifact });
      return null;
    };
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(React.createElement(TestComponent));
      await Promise.resolve();
    });
    await act(async () => { await result.prepare(); });
    let exporting!: Promise<void>;
    await act(async () => { exporting = result.confirm(); await Promise.resolve(); });

    finish({ kind: "ready", rowCount: 1, artifact });
    renderer.unmount();
    await exporting;

    expect(onArtifact).not.toHaveBeenCalled();
  });
});
