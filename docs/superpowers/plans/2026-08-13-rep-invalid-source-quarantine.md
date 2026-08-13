# REP Invalid Source Quarantine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Giữ toàn bộ UI REP hoạt động khi một tỷ lệ nhỏ ticket có dữ liệu nguồn sai bằng cách quarantine trọn ticket và quan hệ của nó, hiển thị/carry metadata dữ liệu một phần, nhưng vẫn fail-fast với lỗi hệ thống, quan hệ không xác định được ticket chủ hoặc khi vượt `1%`/`50` ticket.

**Architecture:** Mapper vẫn nghiêm ngặt và phát sinh lỗi validation có kiểu; repository bắt duy nhất lỗi có kiểu đó, thu thập Ticket ID để quarantine và trả evidence nội bộ. Policy domain hợp nhất evidence, tính ngưỡng theo Ticket ID duy nhất và tạo `dataQuality`; service lọc lần cuối trước khi tính KPI/widget. Metadata đi qua cache, ViewModel, UI và export, còn ID mẫu chỉ dùng cho log quản trị. Seeder master dùng batch result có cấu trúc và reject ngay khi một operation thất bại.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, SharePoint REST/OData, Jest 29, react-test-renderer, ExcelJS, Gulp/SPFx build pipeline.

---

## Ground rules for every task

- Keep `src/core` read-only and reuse its existing UI primitives only.
- Preserve the existing `Page/Component -> ViewModel -> Service -> Repository` dependency direction; React must not inspect SharePoint field names or decide quarantine/RBAC rules.
- Catch only `ReportSourceRowValidationError` for quarantine. Abort, work-budget, timeout, HTTP/OData, RBAC/configuration, continuation and unknown exceptions must keep their existing fail-fast path.
- Never log a full SharePoint row, ticket content, person name/email or stack trace per rejected row. One completed read produces at most one aggregate `TSS_REPORT_SOURCE_QUARANTINE` event with at most 20 numeric Ticket IDs.
- Keep all user-facing labels in Vietnamese. `SLA` remains an allowed project abbreviation.
- Do not edit `.env`, `.env.staging`, `src/config/EnvConfig.ts`, SharePoint schema, dependencies, lockfiles or `src/core` for this change.
- Do not stage or commit. End every task by leaving changes unstaged for user review/commit manually if desired.

## Task 1: Add the data-quality model, collector and threshold policy

**Files:**

- Create: `src/features/reporting/domain/models/ReportDataQuality.ts`
- Create: `src/features/reporting/domain/policies/ReportSourceQualityPolicy.ts`
- Create: `test/features/reporting/domain/ReportSourceQualityPolicy.test.ts`

- [ ] **Step 1: Write the failing policy tests**

Cover all approved boundaries and invariants:

```typescript
describe("ReportSourceQualityPolicy", () => {
  it.each([
    { candidates: 100, excluded: [1], exceeded: false },
    { candidates: 99, excluded: [1], exceeded: true },
    { candidates: 5000, excluded: Array.from({ length: 50 }, (_, index) => index + 1), exceeded: false },
    { candidates: 5100, excluded: Array.from({ length: 51 }, (_, index) => index + 1), exceeded: true },
    { candidates: 0, excluded: [], exceeded: false },
  ])("applies the exact 1 percent and 50-ticket boundaries", ({ candidates, excluded, exceeded }) => {
    const collector = ReportSourceQualityPolicy.fromCandidateCount(candidates);
    excluded.forEach((ticketId) => collector.quarantine(ticketId, "REQUIRED_FIELD_MISSING", "TSS_Tickets"));
    const assertion = () => collector.assertWithinThreshold();
    exceeded
      ? expect(assertion).toThrow("REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED")
      : expect(assertion).not.toThrow();
  });

  it("counts one excluded ticket once while retaining every reason occurrence", () => {
    const collector = ReportSourceQualityPolicy.fromCandidateCount(100);
    collector.quarantine(953, "REQUIRED_FIELD_MISSING", "TSS_Tickets");
    collector.quarantine(953, "INVALID_DATE", "TSS_TicketActivities");

    expect(collector.snapshot()).toMatchObject({
      status: "partial",
      candidateTicketCount: 100,
      excludedTicketCount: 1,
      reasonCounts: { REQUIRED_FIELD_MISSING: 1, INVALID_DATE: 1 },
    });
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails because the model/policy do not exist**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/domain/ReportSourceQualityPolicy.test.ts
```

Expected: FAIL with unresolved `ReportDataQuality`/`ReportSourceQualityPolicy` imports.

- [ ] **Step 3: Implement immutable public metadata and internal quarantine evidence**

Add these exact contracts to `ReportDataQuality.ts`:

```typescript
export const REPORT_SOURCE_VALIDATION_REASONS = [
  "REQUIRED_FIELD_MISSING",
  "INVALID_FIELD_TYPE",
  "UNSUPPORTED_CHOICE",
  "INVALID_DATE",
  "INVALID_LOOKUP",
  "DUPLICATE_RELATION",
] as const;

export type ReportSourceValidationReason = typeof REPORT_SOURCE_VALIDATION_REASONS[number];
export type ReportDataQualityStatus = "complete" | "partial" | "notEvaluated";

export interface IReportDataQuality {
  readonly status: ReportDataQualityStatus;
  readonly candidateTicketCount: number;
  readonly excludedTicketCount: number;
  readonly reasonCounts: Readonly<Partial<Record<ReportSourceValidationReason, number>>>;
}

/** Repository/service-only evidence. Never persist this object or expose it to React. */
export interface IReportQuarantineEvidence {
  readonly ticketIds: readonly number[];
  readonly reasonCounts: Readonly<Partial<Record<ReportSourceValidationReason, number>>>;
  readonly listCounts: Readonly<Record<string, number>>;
}

export interface IReportRowsResult<T> {
  readonly rows: readonly T[];
  readonly dataQuality: IReportDataQuality;
}

export const createNotEvaluatedReportDataQuality = (): IReportDataQuality => ({
  status: "notEvaluated",
  candidateTicketCount: 0,
  excludedTicketCount: 0,
  reasonCounts: {},
});
```

- [ ] **Step 4: Implement the policy without floating-point rounding**

`ReportSourceQualityPolicy` must:

- support `fromCandidateIds(ids)` for source reads and `fromCandidateCount(count)` for service merges;
- reject non-positive/non-integer Ticket IDs as `REPORT_SOURCE_RELATION_UNATTRIBUTED`;
- deduplicate excluded Ticket IDs with a `Set<number>`;
- increment `reasonCounts` and `listCounts` for every observed validation failure;
- expose `evidence()`, `snapshot()`, `isQuarantined(ticketId)`, `merge(evidence)` and `sampleTicketIds(20)`;
- implement the ratio test as `excludedTicketCount * 100 > candidateTicketCount`, avoiding rounding drift;
- throw exactly `REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED` when `excludedTicketCount > 50` or the ratio comparison is true;
- return `complete` for a live evaluated read with zero exclusions, never `notEvaluated`.

For a detail read, initialize a fresh collector with the source candidate count, then merge both `source.quarantineEvidence` and every detail evidence object. This retains exact unique-ID semantics and produces one final quality snapshot without double-counting source reasons.

- [ ] **Step 5: Add validation tests for malformed counts/IDs and evidence merging**

Assert that invalid candidate counts reject, an unidentifiable parent rejects, merging duplicate detail IDs is idempotent, list counts are aggregated, and `sampleTicketIds(20)` is sorted and capped.

- [ ] **Step 6: Run the focused test and confirm it passes**

Run the same Jest command from Step 2.

Expected: PASS.

Leave changes unstaged for user review/commit manually if desired.

## Task 2: Introduce typed row-validation errors in both REP mappers

**Files:**

- Create: `src/features/reporting/repositories/ReportSourceRowValidationError.ts`
- Modify: `src/features/reporting/repositories/ReportSharePointMapper.ts:51-171, 332-448`
- Modify: `src/features/reporting/repositories/ReportDetailSharePointMapper.ts:18-120, 121-223`
- Modify: `test/features/reporting/repositories/ReportSharePointMapper.test.ts`
- Modify: `test/features/reporting/repositories/ReportDetailSharePointMapper.test.ts`

- [ ] **Step 1: Write failing mapper tests for safe typed errors**

Add assertions for the real bad-row shape and for related rows:

```typescript
expect(() => mapper.mapTicket({
  Id: 953,
  TicketCode: null,
  TicketType: null,
  Status: "Resolved",
})).toThrow(ReportSourceRowValidationError);

try {
  mapper.mapTicket({ Id: 953, TicketCode: null });
  throw new Error("EXPECTED_VALIDATION_ERROR");
} catch (error) {
  expect(error).toMatchObject({
    code: "REPORT_SOURCE_ROW_INVALID",
    listCode: "TSS_Tickets",
    itemId: 953,
    ticketId: 953,
    fieldCode: "TicketCode",
    reason: "REQUIRED_FIELD_MISSING",
  });
  expect(JSON.stringify(error)).not.toContain("payload");
}
```

Also verify `UNSUPPORTED_CHOICE`, `INVALID_DATE`, `INVALID_LOOKUP`, a detail Worklog with an identifiable parent, and a related row whose Ticket lookup is absent.

- [ ] **Step 2: Run both mapper test files and confirm the new type is missing**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/repositories/ReportSharePointMapper.test.ts test/features/reporting/repositories/ReportDetailSharePointMapper.test.ts
```

Expected: FAIL before implementation.

- [ ] **Step 3: Implement `ReportSourceRowValidationError`**

Use an immutable error with these public fields and a type guard:

```typescript
export class ReportSourceRowValidationError extends Error {
  public readonly code = "REPORT_SOURCE_ROW_INVALID" as const;

  public constructor(
    public readonly listCode: string,
    public readonly fieldCode: string,
    public readonly reason: ReportSourceValidationReason,
    public readonly itemId?: number,
    public readonly ticketId?: number,
  ) {
    super("REPORT_SOURCE_ROW_INVALID");
    this.name = "ReportSourceRowValidationError";
  }

  public withIdentity(itemId: number | undefined, ticketId: number | undefined): ReportSourceRowValidationError {
    return new ReportSourceRowValidationError(
      this.listCode,
      this.fieldCode,
      this.reason,
      this.itemId ?? itemId,
      this.ticketId ?? ticketId,
    );
  }
}

export const isReportSourceRowValidationError = (
  error: unknown,
): error is ReportSourceRowValidationError => error instanceof ReportSourceRowValidationError;
```

Do not add the raw value to the message or enumerable fields.

- [ ] **Step 4: Convert mapper validation helpers by failure category**

For source-record mapping methods only:

- missing/null/blank required field -> `REQUIRED_FIELD_MISSING`;
- value of the wrong JavaScript type -> `INVALID_FIELD_TYPE`;
- unsupported Choice/status -> `UNSUPPORTED_CHOICE`;
- unparsable/non-canonical DateTime -> `INVALID_DATE`;
- malformed/missing required Lookup ID -> `INVALID_LOOKUP`.

Each public source/detail map method must catch only the typed validation error, enrich it from the raw row (`Id` and ticket lookup), then rethrow it. A malformed or absent parent Ticket ID therefore remains typed but has `ticketId === undefined`; the repository will fail closed. Cache/summary mapping methods in `ReportSharePointMapper` must preserve their current generic cache error behavior.

- [ ] **Step 5: Prove unknown mapper exceptions are not reclassified**

Add a test with a getter that throws `new Error("PROGRAMMER_FAILURE")`; assert the same generic error escapes and is not an instance of `ReportSourceRowValidationError`.

- [ ] **Step 6: Run both mapper suites**

Expected: PASS with no payload/PII in serialized errors.

Leave changes unstaged for user review/commit manually if desired.

## Task 3: Quarantine invalid rows at the main SharePoint repository boundary

**Files:**

- Modify: `src/features/reporting/repositories/interfaces/IReportRepository.ts:66-89`
- Modify: `src/features/reporting/repositories/SharePointReportRepository.ts:178-370, 440-487`
- Modify: `test/features/reporting/repositories/SharePointReportRepository.test.ts`
- Modify: `test/features/reporting/contracts/helpers/reportContractFixtures.ts`
- Modify: `test/features/reporting/contracts/helpers/runReportRepositoryContract.ts`

- [ ] **Step 1: Extend the source contract and failing repository tests**

Add required `dataQuality: IReportDataQuality` and repository-only `quarantineEvidence: IReportQuarantineEvidence` to `IReportSourceData`.

Add tests proving:

- item `953` with a missing `TicketCode` is excluded while valid ticket `954` remains;
- every TicketSLA, SLA Event and status Activity for `953` is removed even when the relation itself mapped successfully;
- an invalid related row with `TicketId/Id: 954` quarantines `954` and all of its relations;
- a related validation error without a positive parent Ticket ID rejects with `REPORT_SOURCE_RELATION_UNATTRIBUTED`;
- duplicate TicketSLA rows quarantine that parent with `DUPLICATE_RELATION` instead of failing the whole read;
- arbitrary mapper, HTTP, abort, timeout, budget and continuation failures still reject;
- a system error on a later page rejects the whole request and returns no partial result;
- `dataQuality` counts unique candidates before quarantine and excludes a ticket only once.

- [ ] **Step 2: Run the repository and repository-contract suites**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/repositories/SharePointReportRepository.test.ts test/features/reporting/contracts/ReportQueryPerformance.contract.test.ts test/features/reporting/contracts/ReportSecurity.contract.test.ts
```

Expected: FAIL because the repository still uses page-level `items.map(map)` and has no quality metadata.

- [ ] **Step 3: Replace page-level mapping with typed row isolation**

Keep pagination/query/budget logic intact. Change the mapping portion of `readPages`/`readTicketPages` to iterate rows and apply this decision table:

```text
map succeeds                                  -> retain row
typed validation + positive parent Ticket ID -> collector.quarantine(parent); continue
typed validation + no parent Ticket ID       -> throw REPORT_SOURCE_RELATION_UNATTRIBUTED
anything else                                 -> rethrow unchanged
```

Read a raw Ticket item ID before mapping and register it as a candidate. An invalid Ticket `Id` is not safely attributable and must fail closed. Remove the existing per-row `console.error` that logs the entire Ticket object.

- [ ] **Step 4: Apply final referential filtering after every source has been read**

Build the final quarantined ID set only after Ticket, TicketSLA, SLA Event and Activity mapping and duplicate detection are complete. Then filter all four arrays by that set. Do not let a relation for an excluded ticket reach `ReportStateReconstructor`.

Call `collector.assertWithinThreshold()` before returning. If it passes, return the filtered arrays plus `collector.snapshot()` and `collector.evidence()` without logging yet; the final service orchestrator owns the one aggregate log for a completed read. If it fails, emit one safe aggregate threshold log and rethrow the threshold code because no result/evidence can reach the caller; do not return a partial source object.

- [ ] **Step 5: Add the aggregate operational log**

Create a reporting-local aggregate logging helper. The repository invokes it only for threshold failure; `ReportRebuildService` and the Phase 2 read services invoke it once after their final source/detail merge for partial success. Its payload is limited to:

```typescript
{
  tag: "TSS_REPORT_SOURCE_QUARANTINE",
  timestamp: new Date().toISOString(),
  outcome: "partial" as const,
  candidateTicketCount,
  excludedTicketCount,
  reasonCounts,
  listCounts,
  sampleTicketIds: collector.sampleTicketIds(20),
}
```

The helper also accepts `outcome: "thresholdExceeded"`. Do not log when the read is `complete`; do not log raw rows. Repository tests must assert zero warnings for a returned partial source object and exactly one warning for a threshold exception. Later service tests assert exactly one warning for a completed partial Dashboard/widget read.

- [ ] **Step 6: Update source fixtures and run the focused suites again**

Every valid `IReportSourceData` fixture must now use an evaluated `complete` metadata object and empty evidence. Do not use `notEvaluated` for live repository fixtures.

Expected: PASS.

Leave changes unstaged for user review/commit manually if desired.

## Task 4: Return quarantine evidence from the detail repository

**Files:**

- Modify: `src/features/reporting/repositories/interfaces/IReportDetailRepository.ts:1-34`
- Modify: `src/features/reporting/repositories/SharePointReportDetailRepository.ts:117-358`
- Modify: `test/features/reporting/repositories/SharePointReportDetailRepository.test.ts`

- [ ] **Step 1: Define a repository-only result wrapper and failing tests**

Add this contract beside `IReportDetailRepository`:

```typescript
export interface IReportDetailRepositoryResult<T> {
  readonly value: T;
  readonly quarantineEvidence: IReportQuarantineEvidence;
}
```

Change each method to return the wrapper around its current array/source-data value. Add tests for invalid drilldown rows, SLA detail rows, Worklogs, SLA events and escalations. Each identifiable invalid row must be omitted and recorded; an unidentifiable relation must reject.

- [ ] **Step 2: Run the detail repository suite and observe type/behavior failures**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/repositories/SharePointReportDetailRepository.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Map detail rows independently without weakening `readPage`**

Keep `readPage` transport/continuation normalization unchanged: it must still convert transport/query failures to the existing safe source errors. Isolate only mapper calls after a page was read successfully. Collect typed validation errors by positive Ticket ID and rethrow all other errors.

For `loadSlaTimelineSource`, map TicketSLA references first. If an SLA definition row is invalid, correlate its raw positive Item ID to mapped TicketSLA `slaDefinitionId` values and quarantine every referencing ticket. If the definition cannot be correlated to a ticket, throw `REPORT_SOURCE_RELATION_UNATTRIBUTED`. Filter events, escalations, TicketSLA references and definitions after the final quarantine set is known.

- [ ] **Step 4: Preserve paging and work-budget guarantees**

Assert in tests that:

- all pages are still consumed where the current method consumes all pages;
- repeated/empty continuation remains an error;
- later-page system failure rejects rather than returning earlier valid rows;
- no raw row is logged;
- evidence IDs are unique while reason counts retain all occurrences.

- [ ] **Step 5: Run the detail repository suite**

Expected: PASS.

Leave changes unstaged for user review/commit manually if desired.

## Task 5: Merge detail quarantine before every Phase 2 calculation

**Files:**

- Modify: `src/features/reporting/domain/models/ReportDetailModels.ts:19-26`
- Modify: `src/features/reporting/services/interfaces/IReportDetailReadService.ts:19-32`
- Modify: `src/features/reporting/services/ReportDetailReadService.ts:48-280, 298-385`
- Modify: `src/features/reporting/services/ReportWorkloadReadService.ts:18-91`
- Modify: `src/features/reporting/services/ReportWorkloadService.ts`
- Modify: `src/features/reporting/services/ReportCustomerProjectService.ts:9-14`
- Modify: `src/features/reporting/services/ReportSlaTimelineService.ts:9-21`
- Modify: `src/features/reporting/services/ReportDrilldownService.ts:42-127`
- Modify: `test/features/reporting/services/ReportDetailReadService.test.ts`
- Modify: `test/features/reporting/services/ReportWorkloadReadService.test.ts`
- Modify: `test/features/reporting/services/ReportWorkloadService.test.ts`
- Modify: `test/features/reporting/services/ReportCustomerProjectService.test.ts`
- Modify: `test/features/reporting/services/ReportSlaTimelineService.test.ts`
- Modify: `test/features/reporting/services/ReportDrilldownService.test.ts`
- Modify: `test/features/reporting/helpers/reportPhase2Fixtures.ts`

- [ ] **Step 1: Change application result contracts in failing tests**

Add required `dataQuality` to `IReportPage<T>` and return `IReportRowsResult<T>` from Workload, Customer/Project, SLA Timeline and aggregated SLA Risk methods. The detail repository wrapper must not cross the service boundary.

Update tests first to expect:

```typescript
expect(result).toEqual({
  rows: expectedRows,
  dataQuality: {
    status: "partial",
    candidateTicketCount: 100,
    excludedTicketCount: 1,
    reasonCounts: { INVALID_DATE: 1 },
  },
});
```

- [ ] **Step 2: Run the six service suites and confirm contract failures**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services/ReportDetailReadService.test.ts test/features/reporting/services/ReportWorkloadReadService.test.ts test/features/reporting/services/ReportWorkloadService.test.ts test/features/reporting/services/ReportCustomerProjectService.test.ts test/features/reporting/services/ReportSlaTimelineService.test.ts test/features/reporting/services/ReportDrilldownService.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Add one shared service-level merge/filter routine**

Implement the routine in `ReportSourceQualityPolicy` rather than in React. Given source metadata, source evidence and one or more detail evidence objects, it must:

1. union the source and detail Ticket IDs;
2. merge reason/list counts;
3. assert the approved threshold against the original source `candidateTicketCount`;
4. return final public `dataQuality` and the new IDs to remove.

The service then filters source tickets and all related source/detail arrays by the new ID set before invoking reconstructors or metric policies. Missing expected rows without typed invalid-row evidence remains `REPORT_DETAIL_SOURCE_INVALID`; do not guess that it is safe to quarantine.

- [ ] **Step 4: Apply the routine to every Phase 2 path**

- Drilldown: advance continuation by the number of source IDs consumed, not the number of valid rows returned, so a quarantined row is not read repeatedly.
- SLA Risk: merge evidence from both Ticket and TicketSLA detail reads before joining/sorting; the service that aggregates pages returns rows plus the most recent evaluated quality snapshot.
- Workload: merge Worklog evidence, filter source and Worklogs, then reconstruct and calculate.
- Customer/Project: merge Ticket/SLA detail evidence before `ReportCustomerSlaPolicy.customerProject`.
- SLA Timeline: merge timeline evidence before indexing definitions and calculating denominators/events.

Each independent completed service read emits at most one aggregate warning if partial. Threshold errors retain `REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED` through service wrappers; do not collapse that code into a generic query error.

- [ ] **Step 5: Add fail-fast regression cases**

For every wrapper that currently catches errors, explicitly preserve:

- `AbortError` unchanged;
- `REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED` unchanged;
- existing budget/timeouts mapped exactly as before;
- all other source failures mapped exactly as before.

Assert no calculation policy is invoked after a threshold failure.

- [ ] **Step 6: Run all six service suites**

Expected: PASS.

Leave changes unstaged for user review/commit manually if desired.

## Task 6: Persist quality metadata and move report cache keys to REP2

**Files:**

- Modify: `src/features/reporting/domain/models/ReportSummary.ts:6-18`
- Modify: `src/features/reporting/services/ReportSummarySerializer.ts:14-84`
- Modify: `src/features/reporting/services/ReportCacheRecordInterpreter.ts:9-131`
- Modify: `src/features/reporting/services/ReportQueryService.ts:80-100`
- Modify: `src/features/reporting/services/ReportDashboardService.ts:25-48`
- Modify: `src/features/reporting/services/ReportRebuildService.ts:100-208, 247-273`
- Modify: `test/features/reporting/services/ReportSummarySerializer.test.ts`
- Modify: `test/features/reporting/services/ReportCacheRecordInterpreter.test.ts`
- Modify: `test/features/reporting/services/ReportQueryService.test.ts`
- Modify: `test/features/reporting/services/ReportDashboardService.test.ts`
- Modify: `test/features/reporting/services/ReportRebuildService.test.ts`
- Modify: `test/features/reporting/contracts/ReportConsistency.contract.test.ts`

- [ ] **Step 1: Write failing cache compatibility and rebuild tests**

Cover:

- a new `Ready` envelope round-trips `dataQuality.partial`;
- an old schema-1 envelope with no `dataQuality` deserializes to `notEvaluated`;
- malformed status/count/reason data is `CACHE_INVALID`;
- Dashboard and rebuild use `REP2:` keys;
- rebuild below threshold commits `Ready` with source metadata;
- rebuild below threshold emits exactly one aggregate partial warning, while a complete rebuild emits none;
- threshold failure never calls `commitReady`, calls `markFailed`, and returns stale metrics when the leased/current v2 record has a valid prior result;
- without a prior result, threshold failure becomes the existing error lifecycle with the exact error code;
- cache JSON contains no `ticketIds`, `sampleTicketIds` or `listCounts`.

- [ ] **Step 2: Run the cache/rebuild suites and confirm failures**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services/ReportSummarySerializer.test.ts test/features/reporting/services/ReportCacheRecordInterpreter.test.ts test/features/reporting/services/ReportQueryService.test.ts test/features/reporting/services/ReportDashboardService.test.ts test/features/reporting/services/ReportRebuildService.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Extend `IReportResult` and normalize old cache records**

Make `IReportResult.dataQuality` required in TypeScript. In `ReportSummarySerializer.readResult`, use `createNotEvaluatedReportDataQuality()` only when the parsed field is absent. When present, validate:

- allowed status;
- finite non-negative integer counts;
- `excludedTicketCount <= candidateTicketCount` for evaluated states;
- reason keys are from `REPORT_SOURCE_VALIDATION_REASONS` and values are non-negative integers;
- `complete` has zero excluded count and `partial` has a positive excluded count.

Keep summary envelope `schemaVersion: 1` unchanged.

- [ ] **Step 4: Propagate metadata through the cache interpreter and ViewModel-facing states**

Every interpreter state that carries metrics (`ready`, cached `calculating`, `failed-stale`) must also carry the matching `dataQuality`. `interpretFailure` must copy stale quality from the same stale result as its metrics.

- [ ] **Step 5: Bump only the cache-key algorithm version**

Export `REPORT_CACHE_KEY_ALGORITHM_VERSION = 2` from `ReportQueryService`, make it the default, and pass/use that constant in Dashboard/rebuild. Update key assertions from `REP1:` to `REP2:`. Do not change the summary envelope schema version.

- [ ] **Step 6: Commit source quality into rebuilt summaries**

Set `result.dataQuality = source.dataQuality` after the repository threshold check and emit the aggregate warning once when it is partial. Ensure the validated serialized envelope, not the unvalidated object, is passed to `commitReady` as today.

- [ ] **Step 7: Run the focused suites and the consistency contract**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services/ReportSummarySerializer.test.ts test/features/reporting/services/ReportCacheRecordInterpreter.test.ts test/features/reporting/services/ReportQueryService.test.ts test/features/reporting/services/ReportDashboardService.test.ts test/features/reporting/services/ReportRebuildService.test.ts test/features/reporting/contracts/ReportConsistency.contract.test.ts
```

Expected: PASS.

Leave changes unstaged for user review/commit manually if desired.

## Task 7: Show partial quality on the Dashboard without replacing ready/stale data

**Files:**

- Create: `src/features/reporting/components/ReportDataQualityNotice.tsx`
- Modify: `src/features/reporting/viewmodels/useReportDashboardVM.ts:35-71, 190-243`
- Modify: `src/features/reporting/pages/ReportDashboardPage.tsx:95-135, 200-260`
- Create: `test/features/reporting/components/ReportDataQualityNotice.test.ts`
- Modify: `test/features/reporting/viewmodels/useReportDashboardVM.test.ts`
- Modify: `test/features/reporting/pages/ReportDashboardPage.test.ts`

- [ ] **Step 1: Write failing component, ViewModel and page tests**

The notice must render nothing for `complete`/`notEvaluated`, and for partial render exactly:

```text
Báo cáo đang hiển thị dữ liệu một phần. Đã loại 1 phiếu có dữ liệu không hợp lệ.
```

Use the plural-neutral `N phiếu` form for all counts. Assert a Fluent warning `MessageBar`, `role="status"`, visible text and no Ticket ID/reason code.

Dashboard tests must assert KPI cards remain visible alongside one notice for `ready + partial`; `stale` preserves the quality metadata belonging to the cached metrics; `REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED` maps to a Vietnamese data-quality message and keeps the existing retry action when no stale result exists.

- [ ] **Step 2: Run the three suites and confirm failures**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/components/ReportDataQualityNotice.test.ts test/features/reporting/viewmodels/useReportDashboardVM.test.ts test/features/reporting/pages/ReportDashboardPage.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement the shared warning component**

Use Fluent UI v8 only:

```tsx
export const ReportDataQualityNotice: React.FC<{
  readonly dataQuality?: IReportDataQuality;
  readonly compact?: boolean;
}> = ({ dataQuality, compact = false }) => {
  if (!dataQuality || dataQuality.status !== "partial") return null;
  return (
    <MessageBar
      data-report-quality="partial"
      isMultiline={!compact}
      messageBarType={MessageBarType.warning}
      role="status"
    >
      Báo cáo đang hiển thị dữ liệu một phần. Đã loại {dataQuality.excludedTicketCount} phiếu có dữ liệu không hợp lệ.
    </MessageBar>
  );
};
```

Do not add an action or badge styling. This complies with the project action-vs-status rule and needs no new design system or `src/core` component.

- [ ] **Step 4: Preserve quality in every Dashboard ViewModel transition**

Add optional `dataQuality` to `IReportDashboardVM` and its internal state. `applyResult` copies it for every metric-bearing result. Loading/calculating/cancel/error transitions that preserve previous metrics must preserve the paired `dataQuality`; transitions that clear metrics must clear it.

- [ ] **Step 5: Render the notice above visible KPI data**

Render one `ReportDataQualityNotice` before the KPI grid whenever `vm.metrics` and partial quality coexist. Do not duplicate it inside the stale warning. Add the threshold error code to `errorMessage()` with a Vietnamese instruction to contact the administrator or retry; do not expose the code.

- [ ] **Step 6: Verify mobile, tablet and desktop render checkpoints**

Extend the existing responsive page test matrix (`ResponsiveMode.small`, medium-equivalent layout, large) to assert the warning and KPI region coexist at `<=768`, `769-1024`, and `>=1025` behavior. The MessageBar should wrap naturally; no horizontal fixed width is introduced.

- [ ] **Step 7: Run the three suites**

Expected: PASS.

Leave changes unstaged for user review/commit manually if desired.

## Task 8: Carry and display quality in all Phase 2 widgets

**Files:**

- Modify: `src/features/reporting/viewmodels/useReportWorkloadVM.ts`
- Modify: `src/features/reporting/viewmodels/useReportCustomerProjectVM.ts`
- Modify: `src/features/reporting/viewmodels/useReportSlaTimelineVM.ts`
- Modify: `src/features/reporting/viewmodels/useReportDrilldownVM.ts`
- Modify: `src/features/reporting/components/phase2/ReportWorkloadReport.tsx:72-113`
- Modify: `src/features/reporting/components/phase2/ReportCustomerProjectReport.tsx:35-118`
- Modify: `src/features/reporting/components/phase2/ReportSlaTimelineReport.tsx:45-130`
- Modify: `src/features/reporting/components/phase2/ReportSlaRiskWidget.tsx:101-244`
- Modify: `src/features/reporting/components/phase2/ReportDrilldownList.tsx:108-201`
- Modify: `test/features/reporting/viewmodels/useReportWorkloadVM.test.ts`
- Modify: `test/features/reporting/viewmodels/useReportCustomerProjectVM.test.ts`
- Modify: `test/features/reporting/viewmodels/useReportSlaTimelineVM.test.ts`
- Modify: `test/features/reporting/viewmodels/useReportDrilldownVM.test.ts`
- Modify: `test/features/reporting/components/ReportWorkloadReport.test.ts`
- Modify: `test/features/reporting/components/ReportCustomerProjectReport.test.ts`
- Modify: `test/features/reporting/components/ReportSlaTimelineReport.test.ts`
- Modify: `test/features/reporting/components/ReportSlaRiskWidget.test.ts`
- Modify: `test/features/reporting/components/ReportDrilldownList.test.ts`
- Modify: `test/features/reporting/components/ReportPhase2Panel.test.ts`

- [ ] **Step 1: Change ready-state expectations before production code**

Every Phase 2 `ready` state must carry `dataQuality` beside rows/page. Update fixture builders with a reusable `completeDataQuality` value. Add one partial case to each component suite and assert the compact notice plus valid rows/table/chart still render.

- [ ] **Step 2: Run the Phase 2 VM/component suites and confirm failures**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/viewmodels/useReportWorkloadVM.test.ts test/features/reporting/viewmodels/useReportCustomerProjectVM.test.ts test/features/reporting/viewmodels/useReportSlaTimelineVM.test.ts test/features/reporting/viewmodels/useReportDrilldownVM.test.ts test/features/reporting/components/ReportWorkloadReport.test.ts test/features/reporting/components/ReportCustomerProjectReport.test.ts test/features/reporting/components/ReportSlaTimelineReport.test.ts test/features/reporting/components/ReportSlaRiskWidget.test.ts test/features/reporting/components/ReportDrilldownList.test.ts test/features/reporting/components/ReportPhase2Panel.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Adapt ViewModels to service result objects**

For Workload, Customer/Project and SLA Timeline, read `result.rows` and `result.dataQuality`. For drilldown use `page.dataQuality`; for SLA Risk use the `IReportRowsResult`. Store quality only in `ready` state, keep lifecycle and retry behavior unchanged, and ensure stale async generations cannot overwrite a newer state.

- [ ] **Step 4: Render the shared compact warning in every ready widget**

Place `<ReportDataQualityNotice compact dataQuality={state.dataQuality} />` before the first chart/table/card region in:

1. Workload;
2. Customer/Project;
3. SLA Timeline;
4. SLA Risk;
5. Drilldown.

Do not replace loading/error/empty states. Do not show IDs, reason codes or raw errors.

- [ ] **Step 5: Test all three layout modes**

Use each component's existing `mobile | tablet | desktop` matrix. Assert the warning exists once, mobile cards remain semantic, and tablet/desktop tables remain accessible. No new SCSS is required unless a real overflow is demonstrated; if spacing is needed, modify only `ReportPhase2.module.scss` and regenerate its `.scss.ts` through the existing Gulp pipeline.

- [ ] **Step 6: Run the Phase 2 suites**

Expected: PASS.

Leave changes unstaged for user review/commit manually if desired.

## Task 9: Preserve the same quality metadata in XLSX and print export

**Files:**

- Modify: `src/features/reporting/domain/models/ReportExport.ts:15-32`
- Modify: `src/features/reporting/domain/policies/ReportExportPolicy.ts:6-29`
- Modify: `src/features/reporting/repositories/ReportExportDatasetAdapter.ts:138-305`
- Modify: `src/features/reporting/services/ReportExcelStyleBuilder.ts:50-74`
- Modify: `src/features/reporting/viewmodels/useReportDrilldownVM.ts:225-258`
- Modify: `src/features/reporting/components/phase3/ReportPrintPreview.tsx:75-181`
- Modify: `test/features/reporting/helpers/reportPhase3Fixtures.ts`
- Modify: `test/features/reporting/domain/ReportExportPolicy.test.ts`
- Modify: `test/features/reporting/repositories/ReportExportDatasetAdapter.test.ts`
- Create: `test/features/reporting/services/ReportExcelStyleBuilder.test.ts`
- Modify: `test/features/reporting/services/ReportExcelWriter.test.ts`
- Modify: `test/features/reporting/services/ReportCsvWriter.test.ts`
- Modify: `test/features/reporting/services/ReportExportService.test.ts`
- Modify: `test/features/reporting/components/ReportPrintPreview.test.ts`
- Modify: `test/features/reporting/viewmodels/useReportDrilldownVM.test.ts`
- Modify: `test/features/reporting/contracts/ReportConsistency.contract.test.ts`
- Modify: `test/features/reporting/contracts/ReportSecurity.contract.test.ts`

- [ ] **Step 1: Write failing export propagation tests**

Assert:

- adapter datasets carry the quality returned by Dashboard/Workload/Customer/SLA services;
- `ReportExportPolicy.project()` validates and preserves immutable quality metadata;
- invalid quality metadata causes `INVALID_REPORT_EXPORT_DATASET`;
- XLSX metadata row includes `Dữ liệu một phần: đã loại N phiếu có dữ liệu không hợp lệ` only for partial datasets;
- print preview renders the same warning and valid rows;
- direct SLA Risk export in `useReportDrilldownVM` carries its ready-state quality;
- no export content contains ticket IDs or reason codes from evidence.

- [ ] **Step 2: Run focused export tests and confirm failures**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/domain/ReportExportPolicy.test.ts test/features/reporting/repositories/ReportExportDatasetAdapter.test.ts test/features/reporting/services/ReportExcelStyleBuilder.test.ts test/features/reporting/services/ReportExcelWriter.test.ts test/features/reporting/services/ReportExportService.test.ts test/features/reporting/components/ReportPrintPreview.test.ts test/features/reporting/viewmodels/useReportDrilldownVM.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Make export datasets carry required public quality metadata**

Add `readonly dataQuality: IReportDataQuality` to `IReportExportDataset`. Update `frozenDataset` to clone/freeze that object and its `reasonCounts`. Adapt each dataset method to accept the new service result object, not just rows. `count()` and `load()` must keep returning the exact same prepared dataset instance semantics they have now.

- [ ] **Step 4: Validate and retain metadata through export policy**

Reuse a reporting-domain validation helper from Task 6 rather than duplicating looser rules. `ReportExportPolicy.project()` must return sanitized columns/rows and the validated public quality object; formula-neutralization behavior stays unchanged.

- [ ] **Step 5: Add the XLSX metadata note**

In `ReportExcelStyleBuilder.applyStyles`, append this text to row 2 only for `partial`:

```typescript
const qualityNote = projected.dataQuality.status === "partial"
  ? ` | Dữ liệu một phần: đã loại ${projected.dataQuality.excludedTicketCount} phiếu có dữ liệu không hợp lệ`
  : "";
metaCell.value = `Thời gian xuất báo cáo: ${timeStamp} | Hệ thống CTIN-TSS${qualityNote}`;
```

Use a real in-memory ExcelJS worksheet test to assert cell `A2`; do not inspect binary strings.

- [ ] **Step 6: Add the print warning**

Render `ReportDataQualityNotice` near the print metadata block before the table. It must remain present in print markup and use the same Vietnamese wording as Dashboard/widgets.

- [ ] **Step 7: Update all dataset fixtures, including CSV-only compile fixtures**

Although CSV is not an approved UI export format here, its writer shares `IReportExportDataset`; update its tests with `completeDataQuality` and verify no CSV behavior changes.

- [ ] **Step 8: Run export and contract suites**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/domain/ReportExportPolicy.test.ts test/features/reporting/repositories/ReportExportDatasetAdapter.test.ts test/features/reporting/services/ReportExcelStyleBuilder.test.ts test/features/reporting/services/ReportExcelWriter.test.ts test/features/reporting/services/ReportCsvWriter.test.ts test/features/reporting/services/ReportExportService.test.ts test/features/reporting/components/ReportPrintPreview.test.ts test/features/reporting/viewmodels/useReportDrilldownVM.test.ts test/features/reporting/contracts/ReportConsistency.contract.test.ts test/features/reporting/contracts/ReportSecurity.contract.test.ts
```

Expected: PASS.

Leave changes unstaged for user review/commit manually if desired.

## Task 10: Make the REP master seeder fail closed on operation errors

**Files:**

- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js:99-160, 489-625`
- Create: `test/docs/sharepoint/rep/SeedRepMasterData.test.ts`

- [ ] **Step 1: Add failing parser and stage-orchestration tests**

Load the script through its guarded CommonJS test exports. Cover a multipart response containing `HTTP/1.1 410 Gone`, multiple `4xx/5xx` responses, a fully successful response and an outer runner failure.

Required assertions:

- any failed Ticket operation rejects with `REP_SEED_BATCH_OPERATION_FAILED` and structured `failedCount`, `operationCount`, and status counts;
- the TicketSLA builder/sender is never called after a Ticket chunk fails;
- cleanup deletion failure also rejects;
- the outer `runRepMasterSeeder()` Promise rejects after logging one final error;
- `Master data seeding complete` is absent on failure;
- the success path runs TicketSLA, verification/statistics, then emits completion exactly once.

- [ ] **Step 2: Run the seeder test and confirm current false-success behavior**

```powershell
npx jest --config jest.config.js --runInBand test/docs/sharepoint/rep/SeedRepMasterData.test.ts
```

Expected: FAIL because `sendBatch()` only warns and the outer catch swallows the error.

- [ ] **Step 3: Parse batch results into a safe structure and throw**

Extract a pure response parser that returns only counts/status lines, never operation payloads. Make `sendBatch()` return the success summary or throw an `Error("REP_SEED_BATCH_OPERATION_FAILED")` enriched with non-sensitive numeric properties when `failedCount > 0`.

Preserve independent changesets so one operation does not prevent SharePoint from attempting the others in that HTTP batch, but treat the overall seeder run as failed.

- [ ] **Step 4: Extract and test batch-stage ordering**

Move the Ticket-chunk then TicketSLA-chunk sequence into an async helper receiving the sender and SLA-operation builder. Await each Ticket chunk. Only call the SLA builder after all Ticket chunks succeed.

Also extract `runRepMasterSeederCore(dependencies)`. Its dependency object must provide the existing digest, cleanup, lookup seed, Ticket planning, batch-stage, read-back/statistics and logger functions. The browser wrapper calls it with the real closures; tests call it with fakes, making terminal rejection and success-log ordering deterministic without a live SharePoint site. Keep the public browser function zero-argument compatible.

Reuse both helpers from the browser entry point and export test seams only under:

```javascript
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    parseBatchResult: parseBatchResult,
    runBatchStages: runBatchStages,
    runRepMasterSeederCore: runRepMasterSeederCore,
  };
}
```

The browser global `runRepMasterSeeder` remains available exactly as today.

- [ ] **Step 5: Stop swallowing terminal errors and move success logging**

After `console.error` in the outer catch, rethrow the original error so the DevTools caller sees a rejected Promise. Move `Master data seeding complete` to after the final read-back statistics have succeeded. Remove the misleading cleanup success line when a delete batch rejects naturally.

- [ ] **Step 6: Run the new and existing REP seeder tests**

```powershell
npx jest --config jest.config.js --runInBand test/docs/sharepoint/rep/SeedRepMasterData.test.ts test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts
```

Expected: PASS.

Leave changes unstaged for user review/commit manually if desired.

## Task 11: Full regression, responsive and build verification

**Files:**

- Verify only: all modified files above
- Verify unchanged: `src/core/**`, `.env`, `.env.staging`, `src/config/EnvConfig.ts`, `package.json`, lockfiles

- [ ] **Step 1: Run the complete reporting and REP seeder test scope**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting test/docs/sharepoint/rep/SeedRepMasterData.test.ts test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts
```

Expected: all suites PASS, no open handles, no unhandled rejected Promise.

- [ ] **Step 2: Run the production SPFx build**

```powershell
npm run build
```

Expected: Gulp clean, ship bundle and package-solution complete successfully with no TypeScript/SCSS errors.

- [ ] **Step 3: Inspect the final diff for scope and sensitive logging**

Run:

```powershell
git status --short
git diff --check
git diff -- src/features/reporting .docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js test/features/reporting test/docs/sharepoint/rep/SeedRepMasterData.test.ts
rg -n "console\.(warn|error)|sampleTicketIds|quarantineEvidence|TicketCode|Account/Title|ensureUser" src/features/reporting .docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js
```

Verify manually:

- only typed record validation is quarantined;
- all source and detail relations are filtered before calculation/export;
- threshold boundaries are exactly as approved;
- no internal evidence is serialized or rendered;
- aggregate logs contain no full row/person/ticket payload;
- UI text is Vietnamese and warning is not styled as an action;
- all existing Lookup/User `$select` child fields and `$expand` declarations remain intact;
- unrelated pre-existing worktree changes were not overwritten.

- [ ] **Step 4: Perform three responsive checkpoints**

At representative widths `375px`, `900px`, and `1440px`, verify Dashboard, Workload, Customer/Project, SLA Timeline, SLA Risk, drilldown and print preview with partial fixtures. The warning must wrap, stay before the data region, preserve visible focus on existing actions and introduce no horizontal overflow beyond the table's existing scroll behavior.

- [ ] **Step 5: Record the final handoff**

Report the exact modified files, focused/full test results, build result and remaining known risk: independent Phase 2 requests are not a transaction snapshot and may briefly report different quarantine counts while SharePoint data is changing.

Leave changes unstaged for user review/commit manually if desired.
