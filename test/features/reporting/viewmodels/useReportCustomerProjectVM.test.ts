import { act } from "react-test-renderer";
import type { IReportCustomerProjectMetrics } from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import { useReportCustomerProjectVM } from "../../../../src/features/reporting/viewmodels/useReportCustomerProjectVM";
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

const row: IReportCustomerProjectMetrics = { grain: "Customer", customerCode: "CUS-A", ticketVolume: 1, slaMetCount: 1, slaBreachedCount: 0, slaNotConfiguredCount: 0, topTicketTypes: [], topRootCauses: [] };

it("ignores the stale Customer/Project generation and accepts the newer query result", async () => {
  let resolveFirst!: (rows: readonly IReportCustomerProjectMetrics[]) => void;
  let resolveSecond!: (rows: readonly IReportCustomerProjectMetrics[]) => void;
  const signals: AbortSignal[] = [];
  let calls = 0;
  const service = { load: jest.fn((_query: unknown, _options: unknown, signal: AbortSignal) => {
    signals.push(signal);
    calls += 1;
    return new Promise<readonly IReportCustomerProjectMetrics[]>((resolve) => { if (calls === 1) resolveFirst = resolve; else resolveSecond = resolve; });
  }) };
  const hook = await renderHook(useReportCustomerProjectVM, { service, query, options });
  const changedQuery = { ...query, filter: { ...query.filter, customerCodes: ["CUS-A"] } };
  await act(async () => { await hook.rerender({ service, query: changedQuery, options }); });
  expect(signals[0].aborted).toBe(true);
  await act(async () => { resolveFirst([row]); });
  expect(hook.getResult().state.kind).toBe("loading");
  await act(async () => { resolveSecond([row]); });
  expect(hook.getResult().state).toEqual({ kind: "ready", rows: [row] });
  hook.unmount();
});

it("keeps Customer/Project abort, stale, error, retry, and unmount state independent", async () => {
  let signal: AbortSignal | undefined;
  const service = { load: jest.fn().mockRejectedValueOnce(new Error("tenant")).mockImplementationOnce((_q: unknown, _o: unknown, next: AbortSignal) => { signal = next; return new Promise(() => undefined); }) };
  const hook = await renderHook(useReportCustomerProjectVM, { service, query, options });
  await act(async () => { await Promise.resolve(); });
  expect(hook.getResult().state).toMatchObject({ kind: "error", message: "REPORT_CUSTOMER_PROJECT_QUERY_FAILED" });
  await act(async () => { void hook.getResult().retry(); await Promise.resolve(); });
  hook.unmount();
  expect(signal?.aborted).toBe(true);
});
