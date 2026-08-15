import { act } from "react-test-renderer";
import type { IReportSlaTimelineMetrics } from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import { useReportSlaTimelineVM } from "../../../../src/features/reporting/viewmodels/useReportSlaTimelineVM";
import { renderHook } from "../../../helpers/renderHook";
import { completeDataQuality, options, query } from "../helpers/reportPhase2Fixtures";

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

const row: IReportSlaTimelineMetrics = { day: "2026-07-30", bucketStartUtc: "2026-07-29T17:00:00.000Z", bucketEndUtc: "2026-07-30T17:00:00.000Z", severityKey: "Critical", slaDefinitionKey: "SLA-1", eligibleTicketSlaCount: 1, warning: { eventCount: 0, affectedTicketSlaCount: 0, rate: 0, availability: "available" }, breach: { eventCount: 0, affectedTicketSlaCount: 0, rate: 0, availability: "available" }, pause: { eventCount: 0, affectedTicketSlaCount: 0, rate: 0, availability: "available" }, resume: { eventCount: 0, affectedTicketSlaCount: 0, rate: 0, availability: "available" }, escalation: { eventCount: 0, affectedTicketSlaCount: 0, rate: null, availability: "unavailable" } };

it("ignores the stale SLA Timeline generation and accepts the newer empty result", async () => {
  let resolveFirst!: (value: { rows: readonly IReportSlaTimelineMetrics[]; dataQuality: ReturnType<typeof completeDataQuality> }) => void;
  let resolveSecond!: (value: { rows: readonly IReportSlaTimelineMetrics[]; dataQuality: ReturnType<typeof completeDataQuality> }) => void;
  const signals: AbortSignal[] = [];
  let calls = 0;
  const service = { load: jest.fn((_query: unknown, _options: unknown, signal: AbortSignal) => {
    signals.push(signal);
    calls += 1;
    return new Promise<{ rows: readonly IReportSlaTimelineMetrics[]; dataQuality: ReturnType<typeof completeDataQuality> }>((resolve) => { if (calls === 1) resolveFirst = resolve; else resolveSecond = resolve; });
  }) };
  const hook = await renderHook(useReportSlaTimelineVM, { service, query, options });
  expect(service.load).not.toHaveBeenCalled();
  expect(hook.getResult().state).toEqual({ kind: "idle" });
  await act(async () => { void hook.getResult().load(); await Promise.resolve(); });
  const changedQuery = { ...query, filter: { ...query.filter, customerCodes: ["CUS-A"] } };
  await act(async () => { await hook.rerender({ service, query: changedQuery, options }); });
  expect(signals[0].aborted).toBe(true);
  await act(async () => { resolveFirst({ rows: [row], dataQuality: completeDataQuality(1) }); });
  expect(hook.getResult().state.kind).toBe("idle");
  await act(async () => { void hook.getResult().load(); await Promise.resolve(); });
  expect(hook.getResult().state.kind).toBe("loading");
  await act(async () => { resolveSecond({ rows: [], dataQuality: completeDataQuality() }); });
  expect(hook.getResult().state).toEqual({ kind: "empty" });
  hook.unmount();
});

it("keeps SLA Timeline abort, stale, error, retry, and unmount state independent", async () => {
  let signal: AbortSignal | undefined;
  const service = { load: jest.fn().mockRejectedValueOnce(new Error("tenant")).mockImplementationOnce((_q: unknown, _o: unknown, next: AbortSignal) => { signal = next; return new Promise(() => undefined); }) };
  const hook = await renderHook(useReportSlaTimelineVM, { service, query, options });
  expect(service.load).not.toHaveBeenCalled();
  await act(async () => { void hook.getResult().load(); await Promise.resolve(); });
  expect(hook.getResult().state).toMatchObject({ kind: "error", message: "REPORT_SLA_TIMELINE_QUERY_FAILED" });
  await act(async () => { void hook.getResult().retry(); await Promise.resolve(); });
  hook.unmount();
  expect(signal?.aborted).toBe(true);
});
