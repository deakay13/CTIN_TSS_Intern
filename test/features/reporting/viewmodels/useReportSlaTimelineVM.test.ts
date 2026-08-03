import { act } from "react-test-renderer";
import type { IReportSlaTimelineMetrics } from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import { useReportSlaTimelineVM } from "../../../../src/features/reporting/viewmodels/useReportSlaTimelineVM";
import { renderHook } from "../../../helpers/renderHook";
import { options, query } from "../helpers/reportPhase2Fixtures";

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

const row: IReportSlaTimelineMetrics = { severityKey: "Critical", slaDefinitionKey: "SLA-1", ticketCount: 1, warningCount: 0, breachCount: 0, pauseCount: 0, resumeCount: 0, escalationCount: 0 };

it("ignores the stale SLA Timeline generation and accepts the newer empty result", async () => {
  let resolveFirst!: (rows: readonly IReportSlaTimelineMetrics[]) => void;
  let resolveSecond!: (rows: readonly IReportSlaTimelineMetrics[]) => void;
  const signals: AbortSignal[] = [];
  let calls = 0;
  const service = { load: jest.fn((_query: unknown, _options: unknown, signal: AbortSignal) => {
    signals.push(signal);
    calls += 1;
    return new Promise<readonly IReportSlaTimelineMetrics[]>((resolve) => { if (calls === 1) resolveFirst = resolve; else resolveSecond = resolve; });
  }) };
  const hook = await renderHook(useReportSlaTimelineVM, { service, query, options });
  const changedQuery = { ...query, filter: { ...query.filter, customerCodes: ["CUS-A"] } };
  await act(async () => { await hook.rerender({ service, query: changedQuery, options }); });
  expect(signals[0].aborted).toBe(true);
  await act(async () => { resolveFirst([row]); });
  expect(hook.getResult().state.kind).toBe("loading");
  await act(async () => { resolveSecond([]); });
  expect(hook.getResult().state).toEqual({ kind: "empty" });
  hook.unmount();
});

it("keeps SLA Timeline abort, stale, error, retry, and unmount state independent", async () => {
  let signal: AbortSignal | undefined;
  const service = { load: jest.fn().mockRejectedValueOnce(new Error("tenant")).mockImplementationOnce((_q: unknown, _o: unknown, next: AbortSignal) => { signal = next; return new Promise(() => undefined); }) };
  const hook = await renderHook(useReportSlaTimelineVM, { service, query, options });
  await act(async () => { await Promise.resolve(); });
  expect(hook.getResult().state).toMatchObject({ kind: "error", message: "REPORT_SLA_TIMELINE_QUERY_FAILED" });
  await act(async () => { void hook.getResult().retry(); await Promise.resolve(); });
  hook.unmount();
  expect(signal?.aborted).toBe(true);
});
