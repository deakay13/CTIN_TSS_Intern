import { act } from "react-test-renderer";

import type { IReportWorkloadRow } from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import type ReportWorkloadService from "../../../../src/features/reporting/services/ReportWorkloadService";
import { useReportWorkloadVM } from "../../../../src/features/reporting/viewmodels/useReportWorkloadVM";
import { renderHook } from "../../../helpers/renderHook";
import { completeDataQuality, options } from "../helpers/reportPhase2Fixtures";

class TestAbortSignal {
  public aborted = false;
  public addEventListener(): void { /* test double */ }
}

class TestAbortController {
  public readonly signal = new TestAbortSignal();
  public abort(): void { this.signal.aborted = true; }
}

if (typeof globalThis.AbortController === "undefined") {
  Object.assign(globalThis, { AbortController: TestAbortController, AbortSignal: TestAbortSignal });
}

const query = new ReportQueryService().createDefaultQuery(new Date("2026-08-01T10:00:00.000Z"));
const row: IReportWorkloadRow = {
  groupKind: "Engineer", groupKey: "engineer@ctin.vn", groupLabel: "Nguyễn Văn A",
  assigned: 1, inProgress: 1, waiting: 0, overdue: { kind: "unavailable" },
  closed: 0, worklogDuration: { kind: "minutes", value: 30 },
};

describe("useReportWorkloadVM", () => {
  it("loads independently and opens an engineer drill-down with the unchanged query", async () => {
    const dataQuality = completeDataQuality(1);
    const service: jest.Mocked<Pick<ReportWorkloadService, "load">> = {
      load: jest.fn().mockResolvedValue({ rows: [row], dataQuality }),
    };
    const onOpenEngineer = jest.fn();
    const hook = await renderHook(useReportWorkloadVM, { service, query, options, onOpenEngineer });

    await act(async () => { await hook.getResult().load(); });
    hook.getResult().openEngineer(row);

    expect(hook.getResult().state).toEqual({ kind: "ready", rows: [row], dataQuality });
    expect(onOpenEngineer).toHaveBeenCalledWith(query, {
      kind: "WorkloadEngineer",
      assigneeEmail: "engineer@ctin.vn",
      assigneeName: "Nguyễn Văn A",
    });
  });

  it("aborts and ignores a stale generation when the applied query changes", async () => {
    let completeFirst!: (value: { rows: readonly IReportWorkloadRow[]; dataQuality: ReturnType<typeof completeDataQuality> }) => void;
    const signals: AbortSignal[] = [];
    let callCount = 0;
    const service: jest.Mocked<Pick<ReportWorkloadService, "load">> = {
      load: jest.fn((_query, _options, signal) => {
        if (signal) signals.push(signal);
        callCount += 1;
        if (callCount === 1) return new Promise((resolve) => { completeFirst = resolve; });
        return new Promise(() => undefined);
      }),
    };
    const hook = await renderHook(useReportWorkloadVM, { service, query, options, onOpenEngineer: jest.fn() });
    const changedQuery = { ...query, filter: { ...query.filter, customerCodes: ["CUS-A"] } };

    await act(async () => { await hook.rerender({ service, query: changedQuery, options, onOpenEngineer: jest.fn() }); });
    expect(signals[0].aborted).toBe(true);
    await act(async () => { completeFirst({ rows: [row], dataQuality: completeDataQuality(1) }); });
    expect(hook.getResult().state.kind).toBe("loading");
    hook.unmount();
  });

  it("publishes empty and safe error states, retries, and aborts on unmount", async () => {
    let unmountSignal: AbortSignal | undefined;
    const service: jest.Mocked<Pick<ReportWorkloadService, "load">> = {
      load: jest.fn()
        .mockResolvedValueOnce({ rows: [], dataQuality: completeDataQuality() })
        .mockRejectedValueOnce(new Error("tenant secret"))
        .mockImplementationOnce((_query, _options, signal) => {
          unmountSignal = signal;
          return new Promise(() => undefined);
        }),
    };
    const hook = await renderHook(useReportWorkloadVM, { service, query, options, onOpenEngineer: jest.fn() });
    await act(async () => { await Promise.resolve(); });
    expect(hook.getResult().state).toEqual({ kind: "empty" });

    await act(async () => { await hook.getResult().retry(); });
    expect(hook.getResult().state).toEqual({ kind: "error", message: "REPORT_WORKLOAD_QUERY_FAILED" });

    await act(async () => { void hook.getResult().retry(); await Promise.resolve(); });
    hook.unmount();
    expect(unmountSignal?.aborted).toBe(true);
  });
});
