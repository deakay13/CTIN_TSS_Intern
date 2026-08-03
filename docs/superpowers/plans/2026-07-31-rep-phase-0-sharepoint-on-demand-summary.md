# REP Phase 0 SharePoint On-Demand Summary Implementation Plan

> **For Codex:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to
> implement this plan task-by-task. Use `superpowers:test-driven-development`
> for every source change and `superpowers:verification-before-completion`
> before claiming completion.

**Goal:** Replace only the Dashboard route with a bounded REP feature that reads
real SharePoint Ticket/SLA/history data, loads and rebuilds a query-specific
`TSS_ReportSummary` cache, and never uses the support mock runtime for REP.

**Architecture:** Keep the project flow
`Page/Component → ViewModel → Service → Policy → Repository`. Add an isolated
`src/features/reporting/` feature. Compose it with `WebPartContext` at the
existing platform Dashboard route; do not change `ListRepository` public API
and do not delete `operationsDashboard`.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8,
`SPHttpClient`, Jest 29, `ts-jest`, `react-test-renderer`.

**Approved design:**
[`2026-07-31-rep-phase-0-sharepoint-on-demand-summary-design.md`](../specs/2026-07-31-rep-phase-0-sharepoint-on-demand-summary-design.md)

---

## Execution Constraints

- Runtime REP data must come from SharePoint. Jest fakes are allowed only at
  test boundaries.
- REP may write only `TSS_ReportSummary`.
- Do not import TKT/SLA repository or service implementations into REP.
- Do not change `.env`, `.env.staging`, `package.json`, `package-lock.json`,
  `src/config/EnvConfig.ts`, or the public API of `ListRepository`.
- Use `$top=500`, follow `nextLink`, never use OData `ne`, and stop at the
  approved work budgets.
- Keep all existing `operationsDashboard` files and tests. Only stop composing
  its page after the new page passes focused tests.
- Keep changes unstaged and uncommitted unless the user gives a new explicit Git
  instruction.

## Tenant Preconditions

The user confirmed these source-history fields exist and are indexed:

- `TSS_TicketActivities.TicketId`
- `TSS_TicketActivities.ActivityType`
- `TSS_TicketActivities.OccurredAt`
- `TSS_TicketActivities.PreviousValueJson`
- `TSS_TicketActivities.NewValueJson`
- `TSS_TicketSLAEvents.TicketId`
- `TSS_TicketSLAEvents.TicketSLAId`
- `TSS_TicketSLAEvents.EventType`
- `TSS_TicketSLAEvents.OccurredAt`

The operator must finish the `TSS_ReportSummary` migration before Task 8 route
cutover and Task 9 tenant acceptance. Domain/repository implementation may
proceed against the approved contract first. The implementation must fail
closed if the physical schema or event payload differs from this contract.

## Target File Map

```text
src/features/reporting/
├── domain/
│   ├── models/
│   │   ├── ReportAccess.ts
│   │   ├── ReportFacts.ts
│   │   ├── ReportMetrics.ts
│   │   ├── ReportQuery.ts
│   │   └── ReportSummary.ts
│   └── policies/
│       ├── ReportMetricPolicy.ts
│       └── ReportStateReconstructor.ts
├── repositories/
│   ├── interfaces/IReportRepository.ts
│   ├── reportSharePointSchema.ts
│   ├── ReportSharePointMapper.ts
│   └── SharePointReportRepository.ts
├── services/
│   ├── ReportDashboardService.ts
│   ├── ReportQueryService.ts
│   ├── ReportRebuildService.ts
│   ├── ReportSummarySerializer.ts
│   └── ReportWorkBudget.ts
├── components/
│   ├── ReportBuildStatus.tsx
│   ├── ReportKpiGrid.tsx
│   └── ReportRebuildAction.tsx
├── pages/
│   ├── ReportDashboardPage.module.scss
│   └── ReportDashboardPage.tsx
├── viewmodels/useReportDashboardVM.ts
└── index.ts

test/features/reporting/
├── domain/
│   ├── ReportMetricPolicy.test.ts
│   └── ReportStateReconstructor.test.ts
├── repositories/
│   ├── ReportSharePointMapper.test.ts
│   └── SharePointReportRepository.test.ts
├── services/
│   ├── ReportQueryService.test.ts
│   ├── ReportRebuildService.test.ts
│   ├── ReportSummarySerializer.test.ts
│   └── ReportWorkBudget.test.ts
├── pages/ReportDashboardPage.test.ts
└── viewmodels/useReportDashboardVM.test.ts
```

---

## Task 1: Record The SharePoint Schema Gate And Migration Handoff

**Files:**

- Modify:
  `docs/superpowers/specs/2026-07-31-rep-phase-0-sharepoint-on-demand-summary-design.md`
  only if final tenant metadata differs from the approved names.
- Read:
  `C:\Users\ASUS\Documents\company-project\ctin-tss\.docs\knowledge\sharepoint\tss-sharepoint-schema-current.json`
- Read:
  `C:\Users\ASUS\Documents\company-project\ctin-tss\.docs\knowledge\sharepoint\inspect-tss-sharepoint-schema.js`

### Step 1: Record the required `TSS_ReportSummary` migration

The operator must perform these tenant operations before Task 8:

1. Create `CacheKey` as optional **Single line of text**.
2. Backfill each existing item with `LEGACY:<ItemId>`.
3. Make `CacheKey` indexed and unique.
4. Make `CacheKey` required.
5. Create `BuildStatus` as required **Choice** with values
   `Ready`, `Calculating`, `Failed`, default `Ready`.
6. Backfill existing items with `BuildStatus=Ready`.
7. Create optional DateTime `BuildLeaseUntil`.
8. Create optional Single line of text `BuildOwnerEmail`.

Do not change or delete existing `MetricJson`.

### Step 2: Define the verification evidence

Run the existing browser inspector with:

```javascript
await inspectTssSharePointSchema({
  saveToFile: true,
  saveFormat: "full",
  fileName: "tss-sharepoint-schema-current.json"
});
```

The fresh metadata exported before Task 8 must satisfy:

| List | Field | Type | Required | Indexed | Unique |
| --- | --- | --- | ---: | ---: | ---: |
| `TSS_ReportSummary` | `PeriodKey` | Text | Yes | Yes | No |
| `TSS_ReportSummary` | `MetricJson` | Note | Yes | No | No |
| `TSS_ReportSummary` | `CacheKey` | Text | Yes | Yes | Yes |
| `TSS_ReportSummary` | `BuildStatus` | Choice | Yes | No | No |
| `TSS_ReportSummary` | `BuildLeaseUntil` | DateTime | No | No | No |
| `TSS_ReportSummary` | `BuildOwnerEmail` | Text | No | No | No |

Do not create a constant-only test. Repository behavior tests in Task 4 must
prove that emitted REST queries and summary payloads use the approved internal
names. This avoids a source-text/change-detector test that would not catch a
runtime query defect.

---

## Task 2: Build The Query, Cache-Key And Serializer Contracts

**Files:**

- Create: `src/features/reporting/domain/models/ReportAccess.ts`
- Create: `src/features/reporting/domain/models/ReportQuery.ts`
- Create: `src/features/reporting/domain/models/ReportMetrics.ts`
- Create: `src/features/reporting/domain/models/ReportSummary.ts`
- Create: `src/features/reporting/services/ReportQueryService.ts`
- Create: `src/features/reporting/services/ReportSummarySerializer.ts`
- Test: `test/features/reporting/services/ReportQueryService.test.ts`
- Test: `test/features/reporting/services/ReportSummarySerializer.test.ts`

### Step 1: Write failing query tests

Cover:

- 30 completed local calendar days in UTC+7;
- half-open UTC boundaries;
- empty/duplicate filter removal;
- email lowercasing;
- stable array sorting;
- same normalized query → same key;
- changed range/filter/schema version → different key;
- invalid range rejected before SharePoint.

Use an injected deterministic hasher:

```typescript
const hashProvider = {
  sha256Hex: async (value: string): Promise<string> =>
    value === canonicalExpected ? "a".repeat(64) : "b".repeat(64),
};

expect(await service.createCacheKey(query, hashProvider))
  .toBe(`REP1:${"a".repeat(64)}`);
```

For `now=2026-07-31T07:00:00.000Z` (14:00 UTC+7), the default completed-day
range must be:

```typescript
expect(service.createDefaultQuery(now).dateRange).toEqual({
  fromInclusive: "2026-06-30T17:00:00.000Z",
  toExclusive: "2026-07-30T17:00:00.000Z",
  timeZone: "Asia/Ho_Chi_Minh",
});
```

Run both tests and confirm they fail because the models/services are missing.

### Step 2: Add immutable query models

`ReportAccess.ts`:

```typescript
export interface IReportAccess {
  readonly email: string;
  readonly displayName: string;
  readonly scope: { readonly all: true };
  readonly canRebuild: true;
}
```

`ReportQuery.ts`:

```typescript
export type ReportTimeZone = "Asia/Ho_Chi_Minh";

export interface IReportDateRange {
  readonly fromInclusive: string;
  readonly toExclusive: string;
  readonly timeZone: ReportTimeZone;
}

export interface IReportFilter {
  readonly regionKeys: readonly string[];
  readonly customerCodes: readonly string[];
  readonly projectCodes: readonly string[];
  readonly teamKeys: readonly string[];
  readonly assigneeEmails: readonly string[];
  readonly ticketTypeKeys: readonly string[];
  readonly severityKeys: readonly string[];
  readonly statusKeys: readonly string[];
  readonly slaStatusKeys: readonly string[];
}

export interface IReportQuery {
  readonly dateRange: IReportDateRange;
  readonly scope: { readonly all: true };
  readonly filter: IReportFilter;
}
```

REP-0 composition supplies empty filters. Keep the full normalized contract for
REP-1, but do not silently claim server-side dimension filtering in REP-0.
Every REP-0 load/rebuild must fail closed with `REPORT_FILTER_UNSUPPORTED`
before any repository call when any normalized filter array is non-empty.

### Step 3: Implement query normalization and SHA-256

`ReportQueryService` must:

- convert local UTC+7 midnight boundaries without adding a date dependency;
- use the last 30 completed calendar days for the default query so
  `toExclusive` is never a future instant;
- manually construct the canonical object property order;
- use `crypto.subtle.digest("SHA-256", ...)`;
- accept `IReportHashProvider` injection in tests;
- throw `REPORT_QUERY_INVALID` for invalid or unsupported input.

Production hash contract:

```typescript
export interface IReportHashProvider {
  sha256Hex(value: string): Promise<string>;
}

export class BrowserSha256HashProvider implements IReportHashProvider {
  public async sha256Hex(value: string): Promise<string> {
    const bytes = new TextEncoder().encode(value);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((part) => part.toString(16).padStart(2, "0"))
      .join("");
  }
}
```

### Step 4: Write failing serializer tests

Test:

- valid Ready envelope;
- valid seed envelope with `result:null` and Calculating;
- malformed JSON;
- unsupported schema version;
- negative/non-finite/missing metric;
- query mismatch;
- Ready plus `result:null`;
- calculating/failed record preserving the last valid result.

### Step 5: Implement the versioned summary contract

`ReportMetrics.ts`:

```typescript
export interface IReportMetrics {
  readonly new: number;
  readonly open: number;
  readonly inProgress: number;
  readonly waiting: number;
  readonly resolved: number;
  readonly closed: number;
  readonly critical: number;
  readonly unassigned: number;
  readonly atRisk: number;
  readonly breached: number;
}
```

`ReportSummary.ts` must define:

```typescript
export type ReportBuildStatus = "Ready" | "Calculating" | "Failed";

export interface IReportResult {
  readonly generatedAt: string;
  readonly sourceCounts: {
    readonly tickets: number;
    readonly relatedRows: number;
  };
  readonly metrics: IReportMetrics;
}

export interface IReportSummaryEnvelope {
  readonly schemaVersion: 1;
  readonly query: IReportQuery;
  readonly result: IReportResult | null;
}

export interface IReportSummaryRecord {
  readonly id: number;
  readonly etag: string;
  readonly cacheKey: string;
  readonly periodKey: string;
  readonly buildStatus: ReportBuildStatus;
  readonly buildLeaseUntil?: string;
  readonly buildOwnerEmail?: string;
  readonly modified?: string;
  readonly editorDisplayName?: string;
  readonly envelope: IReportSummaryEnvelope;
}
```

`ReportSummarySerializer.deserialize` must return a typed error result rather
than KPI zero:

```typescript
export type ReportSummaryParseResult =
  | { readonly ok: true; readonly value: IReportSummaryEnvelope }
  | { readonly ok: false; readonly code: "CACHE_INVALID"; readonly message: string };
```

### Step 6: Run focused tests

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services/ReportQueryService.test.ts test/features/reporting/services/ReportSummarySerializer.test.ts
```

Expected: PASS.

Suggested checkpoint commit:

```text
feat(rep): define report query and summary contracts
```

---

## Task 3: Reconstruct Historical State And Calculate KPI

**Files:**

- Create: `src/features/reporting/domain/models/ReportFacts.ts`
- Create:
  `src/features/reporting/domain/policies/ReportStateReconstructor.ts`
- Create: `src/features/reporting/domain/policies/ReportMetricPolicy.ts`
- Test:
  `test/features/reporting/domain/ReportStateReconstructor.test.ts`
- Test: `test/features/reporting/domain/ReportMetricPolicy.test.ts`

### Step 1: Define normalized facts

Use REP-owned types, not TKT/SLA feature types:

```typescript
export type ReportTicketStatus =
  | "New"
  | "Triage"
  | "Assigned"
  | "In Progress"
  | "Waiting"
  | "Resolved"
  | "Pending Approval"
  | "Closed"
  | "Cancelled"
  | "Soft Deleted";

export type ReportSlaStatus = "On Track" | "At Risk" | "Breached" | "Met";

export interface IReportTicketFact {
  readonly id: number;
  readonly ticketCode: string;
  readonly createdAt: string;
  readonly currentStatus: ReportTicketStatus;
  readonly severityCode: string;
  readonly primaryAssigneeEmail?: string;
}

export interface IReportStatusActivityFact {
  readonly id: number;
  readonly ticketId: number;
  readonly occurredAt: string;
  readonly previousStatus: ReportTicketStatus;
  readonly newStatus: ReportTicketStatus;
}

export interface IReportSlaEventFact {
  readonly id: number;
  readonly ticketId: number;
  readonly occurredAt: string;
  readonly eventType: "START" | "WARN" | "PAUSE" | "RESUME" | "BREACH" | "MET";
}
```

Unknown Choice values or malformed status JSON are schema errors. Do not add
aliases based on the mock runtime.

### Step 2: Write failing historical-state tests

Fixtures must include:

1. Ticket was `In Progress` at the cutoff and was closed later.
2. Ticket was closed before cutoff and is excluded from Open.
3. Reopened Ticket is Open at cutoff.
4. Cancelled and Soft Deleted are excluded.
5. Activity chain whose `PreviousValueJson` does not match the next state fails.
6. SLA latest state-changing event before cutoff maps:
   `START→On Track`, `WARN→At Risk`, `BREACH→Breached`, `MET→Met`.
7. `PAUSE`/`RESUME` retain the last state-changing status.
8. Missing SLA history for a historical cutoff fails instead of reading current
   SLA status as history.

The reverse Ticket example:

```typescript
expect(reconstructor.reconstructTicketStatus(
  ticketClosedNow,
  [closedOnAugustSecond],
  "2026-07-31T17:00:00.000Z",
)).toBe("In Progress");
```

Run and confirm FAIL.

### Step 3: Implement deterministic reconstruction

Ticket status:

1. Start with the current Ticket status read at `buildStartedAt`.
2. Select status activities where
   `cutoff <= OccurredAt <= buildStartedAt`.
3. Sort by `OccurredAt desc`, then `Id desc`.
4. Require each event's `newStatus` to match the state currently being reversed.
5. Replace it with `previousStatus`.

SLA status:

1. Select state-changing events strictly before cutoff.
2. Sort by `OccurredAt asc`, then `Id asc`.
3. Apply the mapping above.
4. Ignore `PAUSE`/`RESUME` only for status selection; retain them as source rows.
5. Fail if no state-changing event exists for a Ticket SLA that must be
   reconstructed historically.

This relies on the source-writer contract that `WARN` is appended when
`SlaStatus` becomes `At Risk`.

### Step 4: Write failing metric tests

Assert distinct Ticket counts for:

- New from Ticket `Created`;
- Resolved/Closed from transition activities inside `[from,to)`;
- Breached from `BREACH` events inside `[from,to)`, even when later closed;
- Open/InProgress/Waiting at the cutoff;
- Critical/Unassigned/AtRisk as subsets of Open;
- one Ticket with repeated BREACH events counts once;
- KPI values are never inferred by adding other KPI values.

### Step 5: Implement `ReportMetricPolicy`

Use `Set<number>` for event metrics and filter reconstructed snapshots for
snapshot metrics. The returned object must always contain all ten finite,
non-negative integers.

### Step 6: Run focused tests

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/domain
```

Expected: PASS.

Suggested checkpoint commit:

```text
feat(rep): calculate historical ticket and SLA metrics
```

---

## Task 4: Map And Page Real SharePoint Source Data

**Files:**

- Create:
  `src/features/reporting/repositories/interfaces/IReportRepository.ts`
- Create: `src/features/reporting/repositories/ReportSharePointMapper.ts`
- Create:
  `src/features/reporting/repositories/SharePointReportRepository.ts`
- Modify: `src/features/reporting/domain/models/ReportFacts.ts`
- Modify: `test/__mocks__/core/repositories/ListRepository.ts`
- Test:
  `test/features/reporting/repositories/ReportSharePointMapper.test.ts`
- Test:
  `test/features/reporting/repositories/SharePointReportRepository.test.ts`

### Step 1: Add only the test-mock surface required by the subclass

The Jest mapper replaces `ListRepository`, so add these production-compatible
methods to its test double:

```typescript
public buildListItemsEndpoint(listTitle: string): string {
  return `https://mock.sharepoint.com/_api/web/lists/getByTitle('${listTitle}')/items`;
}

public buildListItemEndpoint(listTitle: string, itemId: number): string {
  return `${this.buildListItemsEndpoint(listTitle)}(${itemId})`;
}

public async ensureListItemEntityType(): Promise<string> {
  return "SP.Data.TSS_x005f_ReportSummaryListItem";
}
```

Do not change behavior used by existing tests.

Add the REP-owned current SLA fact using the verified tenant field
`TSS_TicketSLA.SlaStatus`:

```typescript
export interface IReportTicketSlaFact {
  readonly id: number;
  readonly ticketId: number;
  readonly currentStatus: ReportSlaStatus;
}
```

`IsBreached` is not a field in the approved SRS or exported tenant schema and
must not be queried. Historical `At Risk`/`Breached` calculation continues to
use SLA events; the current SLA fact is retained as bounded source evidence and
for source counts.

### Step 1a: Add schema constants through repository behavior

Do not add a test that merely imports constants and compares their literal
values. First write a failing repository test that proves the exact source-list
title, `$select`, `$expand`, indexed filter and mapped SharePoint field names.
Summary write payloads remain Task 5-owned and must begin there with RED tests.
Then create:

```typescript
// src/features/reporting/config/reportSharePointSchema.ts
import {
  ENV_TSS_REPORT_SUMMARY_LIST_TITLE,
  ENV_TSS_TICKETS_LIST_TITLE,
  ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE,
  ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE,
  ENV_TSS_TICKET_SLA_LIST_TITLE,
} from "@config/EnvConfig";

export const REPORT_LISTS = {
  reportSummary: ENV_TSS_REPORT_SUMMARY_LIST_TITLE,
  tickets: ENV_TSS_TICKETS_LIST_TITLE,
  ticketActivities: ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE,
  ticketSlaEvents: ENV_TSS_TICKET_SLA_EVENTS_LIST_TITLE,
  ticketSla: ENV_TSS_TICKET_SLA_LIST_TITLE,
} as const;

export const REPORT_SUMMARY_FIELDS = {
  periodKey: "PeriodKey",
  metricJson: "MetricJson",
  cacheKey: "CacheKey",
  buildStatus: "BuildStatus",
  buildLeaseUntil: "BuildLeaseUntil",
  buildOwnerEmail: "BuildOwnerEmail",
} as const;

export const REPORT_TICKET_FIELDS = {
  id: "Id",
  ticketCode: "TicketCode",
  status: "Status",
  created: "Created",
  closedAt: "ClosedAt",
  severity: "SeverityId",
  primaryAssignee: "PrimaryAssignee",
} as const;

export const REPORT_TICKET_SLA_FIELDS = {
  id: "Id",
  ticketId: "TicketId",
  slaStatus: "SlaStatus",
} as const;

export const REPORT_SLA_EVENT_FIELDS = {
  id: "Id",
  ticketId: "TicketId",
  ticketSlaId: "TicketSLAId",
  eventType: "EventType",
  occurredAt: "OccurredAt",
} as const;

export const REPORT_ACTIVITY_FIELDS = {
  id: "Id",
  ticketId: "TicketId",
  activityType: "ActivityType",
  occurredAt: "OccurredAt",
  previousValueJson: "PreviousValueJson",
  newValueJson: "NewValueJson",
} as const;

export const REPORT_PAGE_SIZE = 500;
export const REPORT_MAX_TICKETS = 5000;
export const REPORT_MAX_RELATED_ROWS = 25000;
export const REPORT_MAX_ELAPSED_MS = 60000;
export const REPORT_LEASE_MS = 120000;
```

### Step 2: Write failing mapper tests

Cover:

- lookup expanded object and numeric `<Field>Id` fallback;
- Person `EMail`;
- DateTime ISO validation;
- exact status/SLA Choice values;
- `PreviousValueJson` and `NewValueJson` containing `{status:string}`;
- missing Ticket relation, OccurredAt or JSON status rejected with list/field
  context;
- `@odata.etag` and `__metadata.etag`.

### Step 3: Implement `ReportSharePointMapper`

Keep SharePoint row shapes private to the repository folder. Example activity
mapping:

```typescript
public mapStatusActivity(row: Record<string, unknown>): IReportStatusActivityFact {
  const previous = this.parseStatusJson(row.PreviousValueJson, "PreviousValueJson");
  const next = this.parseStatusJson(row.NewValueJson, "NewValueJson");
  return {
    id: this.requiredNumber(row.Id, "TSS_TicketActivities.Id"),
    ticketId: this.requiredLookupId(row, "TicketId"),
    occurredAt: this.requiredIsoDate(row.OccurredAt, "TSS_TicketActivities.OccurredAt"),
    previousStatus: previous,
    newStatus: next,
  };
}
```

### Step 4: Define the repository interface

```typescript
export interface IReportSourceData {
  readonly tickets: readonly IReportTicketFact[];
  readonly ticketSla: readonly IReportTicketSlaFact[];
  readonly slaEvents: readonly IReportSlaEventFact[];
  readonly statusActivities: readonly IReportStatusActivityFact[];
}

export interface IReportRepository {
  findSummary(cacheKey: string, signal?: AbortSignal):
    Promise<IReportSummaryRecord | undefined>;
  acquireLease(request: IAcquireReportLeaseRequest):
    Promise<IAcquireReportLeaseResult>;
  loadSourceData(request: ILoadReportSourceRequest):
    Promise<IReportSourceData>;
  commitReady(request: ICommitReportSummaryRequest):
    Promise<IReportSummaryRecord>;
  markFailed(request: IMarkReportFailedRequest): Promise<void>;
}
```

Lease results must be a discriminated union:

```typescript
export type IAcquireReportLeaseResult =
  | { readonly acquired: true; readonly record: IReportSummaryRecord }
  | { readonly acquired: false; readonly reason: "BUILD_IN_PROGRESS" | "ETAG_CONFLICT"; readonly record?: IReportSummaryRecord };
```

### Step 5: Write failing source-query tests

Spy on `getItems` and `getItemsByUrl`. Assert:

- `$top` is 500 for every first page;
- minimal `$select`;
- exact `$expand`;
- indexed date filter begins with `Created` or `OccurredAt`;
- no query contains ` ne `;
- `nextLink` is followed;
- fetching stops at 5,001 Ticket rows or when related rows would exceed 25,000;
- page error discards the partial collection;
- no call to `addItem` or `updateItem` targets a source list.

Expected source selects:

```typescript
const ACTIVITY_SELECT = [
  "Id",
  "TicketId/Id",
  "TicketId/TicketCode",
  "ActivityType",
  "OccurredAt",
  "PreviousValueJson",
  "NewValueJson",
];

const SLA_EVENT_SELECT = [
  "Id",
  "TicketId/Id",
  "TicketId/TicketCode",
  "TicketSLAId/Id",
  "EventType",
  "OccurredAt",
];
```

### Step 6: Implement bounded page traversal

`SharePointReportRepository` extends `ListRepository`. Add a private
`readPages` helper that:

- requests `top: REPORT_PAGE_SIZE`;
- follows `nextLink`;
- maps only after a complete page succeeds;
- calls the work budget after each row batch;
- checks `AbortSignal` and elapsed time between pages;
- never returns partial data on failure.

Source filters:

```text
Tickets:
Created lt '<toExclusiveUtc>'

Activities:
OccurredAt ge '<fromInclusiveUtc>'
and OccurredAt le '<buildStartedAtUtc>'
and ActivityType eq 'Status'

SLA Events:
OccurredAt lt '<buildStartedAtUtc>'
```

The SLA Event query intentionally reads earlier history because historical
`At Risk` state requires the last state-changing event before the cutoff. The
25,000-related-row budget is the safety stop.

Ticket SLA uses indexed ID traversal and the one-record-per-Ticket contract.

### Step 7: Run mapper/repository tests

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/repositories
```

Expected: PASS.

Suggested checkpoint commit:

```text
feat(rep): read bounded report facts from SharePoint
```

---

## Task 5: Implement ETag Lease And Atomic Summary Writes

**Files:**

- Modify:
  `src/features/reporting/repositories/SharePointReportRepository.ts`
- Test:
  `test/features/reporting/repositories/SharePointReportRepository.test.ts`

### Step 1: Write failing cache and concurrency tests

Cover:

- `CacheKey` apostrophe escaping;
- summary query uses `$top=1`, not `MetricJson`;
- missing cache creates Calculating seed with `result:null`;
- HTTP 409 on seed create reloads the winner;
- active two-minute lease returns `BUILD_IN_PROGRESS`;
- expired/Ready/Failed record is acquired with `IF-MATCH:<etag>`;
- HTTP 412 returns `ETAG_CONFLICT`;
- successful MERGE is reloaded to obtain the new ETag;
- Ready commit updates `MetricJson`, `PeriodKey`, `BuildStatus` and clears lease;
- failed/cancelled build changes only status/lease fields and preserves
  `MetricJson`;
- no write endpoint contains a source-list title.

### Step 2: Implement conditional feature-local POST

Use `fetchWithRetryAndTimeout` directly through the inherited public
`context.spHttpClient`. Do not expose a new core API:

```typescript
private async mergeSummary(
  itemId: number,
  etag: string,
  patch: Record<string, unknown>,
): Promise<"updated" | "conflict"> {
  const entityType = await this.ensureListItemEntityType(REPORT_LISTS.reportSummary);
  const response = await fetchWithRetryAndTimeout(
    this.context.spHttpClient,
    this.buildListItemEndpoint(REPORT_LISTS.reportSummary, itemId),
    "POST",
    {
      headers: {
        Accept: "application/json;odata=verbose",
        "Content-Type": "application/json;odata=verbose",
        "OData-Version": "3.0",
        "IF-MATCH": etag,
        "X-HTTP-Method": "MERGE",
      },
      body: JSON.stringify({
        __metadata: { type: entityType },
        ...patch,
      }),
    },
  );
  if (response.status === 412) return "conflict";
  if (!response.ok) {
    throw new Error(`REPORT_SUMMARY_WRITE_FAILED:${response.status}`);
  }
  return "updated";
}
```

Do not log response bodies because SharePoint errors may contain tenant data.

### Step 3: Implement acquire/commit/fail transitions

Acquire:

- normalize current owner email;
- `leaseUntil = now + 120000`;
- keep existing `MetricJson` when transitioning Ready/Failed → Calculating;
- reload after MERGE and require a fresh ETag.

Commit:

- serialize and validate the complete envelope first;
- conditional MERGE with the lease ETag;
- set Ready and clear owner/expiry;
- reload and validate the stored record.

Fail:

- best-effort conditional MERGE;
- preserve `MetricJson`;
- clear owner/expiry;
- if cleanup conflicts, leave the two-minute lease to expire naturally.

### Step 4: Run repository tests

Expected: PASS.

Suggested checkpoint commit:

```text
feat(rep): protect report rebuilds with ETag leases
```

---

## Task 6: Orchestrate Work Budget, Cache Load And Rebuild

**Files:**

- Create: `src/features/reporting/services/ReportWorkBudget.ts`
- Create: `src/features/reporting/services/ReportDashboardService.ts`
- Create: `src/features/reporting/services/ReportRebuildService.ts`
- Test: `test/features/reporting/services/ReportWorkBudget.test.ts`
- Test: `test/features/reporting/services/ReportRebuildService.test.ts`

### Step 1: Write failing budget tests

Use an injected clock. Test exact boundaries:

```typescript
budget.consumeTickets(5000);
expect(() => budget.consumeTickets(1)).toThrow("REPORT_TICKET_BUDGET_EXCEEDED");

budget.consumeRelated(25000);
expect(() => budget.consumeRelated(1)).toThrow("REPORT_RELATED_BUDGET_EXCEEDED");

clock.advanceBy(60001);
expect(() => budget.assertActive()).toThrow("REPORT_TIMEOUT");
```

An aborted signal must throw an `AbortError`, not retry.

### Step 2: Implement `ReportWorkBudget`

Store:

- Ticket count;
- related count;
- start time;
- injected `now():number`;
- `AbortSignal`.

Check the signal and elapsed time before and after every page and before commit.

The same `ReportWorkBudget` instance must be passed into `loadSourceData` and
consumed by repository page traversal. Add a small structural budget port to
the source-load request/interface (`consumeTickets`, `consumeRelated`,
`assertActive`) so the repository layer does not import a service
implementation. Remove the duplicate repository-local clock/counters.

### Step 3: Write failing Dashboard-load tests

`ReportDashboardService.load(query)` must return:

- `ready` with metrics;
- `calculating` with previous metrics when present;
- `failed-stale` with previous metrics;
- `empty` for missing cache;
- `invalid` for malformed cache, never KPI zero.

### Step 4: Write failing rebuild orchestration tests

Assert the exact progress order:

```typescript
expect(progressStages).toEqual([
  "validate-query",
  "acquire-lease",
  "load-tickets",
  "load-sla",
  "load-activities",
  "reconstruct-state",
  "calculate-metrics",
  "validate-result",
  "save-summary",
]);
```

Also test:

- concurrent request returns existing cache plus calculating state;
- source page failure never calls `commitReady`;
- budget error never calls `commitReady`;
- cancel never calls `commitReady`;
- first failure returns empty/error, not zero metrics;
- failure with old Ready cache returns stale metrics;
- `markFailed` is attempted without reusing the aborted signal;
- ETag conflict reloads state instead of force-writing;
- only fully serialized/validated result is committed.

### Step 5: Implement `ReportRebuildService`

Constructor dependencies:

```typescript
public constructor(
  private readonly repository: IReportRepository,
  private readonly queryService: ReportQueryService,
  private readonly reconstructor: ReportStateReconstructor,
  private readonly metricPolicy: ReportMetricPolicy,
  private readonly serializer: ReportSummarySerializer,
  private readonly now: () => Date = () => new Date(),
) {}
```

The service must:

1. normalize query and key;
2. acquire lease;
3. create one `ReportWorkBudget`;
4. load complete source data;
5. reconstruct Ticket/SLA cutoff state;
6. calculate metrics;
7. serialize and validate;
8. recheck signal/time;
9. commit Ready conditionally;
10. return the reloaded record.

### Step 6: Run service tests

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services
```

Expected: PASS.

Suggested checkpoint commit:

```text
feat(rep): orchestrate safe on-demand report rebuilds
```

---

## Task 7: Build The Responsive Dashboard Shell And ViewModel

**Files:**

- Create: `src/features/reporting/components/ReportBuildStatus.tsx`
- Create: `src/features/reporting/components/ReportKpiGrid.tsx`
- Create: `src/features/reporting/components/ReportRebuildAction.tsx`
- Create:
  `src/features/reporting/pages/ReportDashboardPage.module.scss`
- Create: `src/features/reporting/pages/ReportDashboardPage.tsx`
- Create: `src/features/reporting/viewmodels/useReportDashboardVM.ts`
- Test: `test/features/reporting/pages/ReportDashboardPage.test.ts`
- Test: `test/features/reporting/viewmodels/useReportDashboardVM.test.ts`

### Step 1: Write failing ViewModel tests

Use `renderHook`. Cover:

- initial cache load;
- ready metrics;
- empty state;
- rebuild calls service with the default query;
- progress stages;
- `AbortController` cancel;
- stale cache retained after failure;
- retry creates a new controller;
- unmount aborts the active request;
- concurrent-build response disables duplicate action.

The returned VM contract must be explicit:

```typescript
interface IReportDashboardVM {
  readonly query: IReportQuery;
  readonly metrics?: IReportMetrics;
  readonly state: "loading" | "empty" | "ready" | "calculating" | "stale" | "error";
  readonly generatedAt?: string;
  readonly progressLabel?: string;
  readonly error?: string;
  readonly canRebuild: boolean;
  reload(): Promise<void>;
  rebuild(): Promise<void>;
  cancel(): void;
}
```

### Step 2: Implement the ViewModel

Keep the last successful metrics when a later refresh fails. Never initialize
metrics with zero. Store services in refs or receive a stable service bundle;
do not recreate repositories during render.

### Step 3: Write failing page tests

Test renderer assertions:

- title `Tổng quan báo cáo` (the project-wide Vietnamese-only label rule
  overrides the earlier mixed-language wording);
- fixed 30-day period label;
- ten KPI cards with `data-metric`;
- Fluent UI `PrimaryButton` labelled `Tính lại báo cáo`;
- Calculating disables rebuild and shows progress/cancel;
- stale warning includes last generated time;
- error/empty exposes retry;
- status badge and action use different semantic elements;
- no nested React component declaration.

### Step 4: Implement page/components with Fluent UI v8

Use:

```typescript
import {
  DefaultButton,
  MessageBar,
  MessageBarType,
  PrimaryButton,
  ProgressIndicator,
} from "@fluentui/react";
```

`ReportRebuildAction`:

```tsx
return isBuilding ? (
  <DefaultButton text="Hủy tính toán" onClick={onCancel} />
) : (
  <PrimaryButton
    text="Tính lại báo cáo"
    iconProps={{ iconName: "Refresh" }}
    disabled={!canRebuild}
    onClick={onRebuild}
  />
);
```

Keep component declarations at module scope.

### Step 5: Add three responsive checkpoints

Desktop base:

```scss
.kpiGrid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 16px;
}
```

Tablet:

```scss
@media (min-width: 769px) and (max-width: 1024px) {
  .kpiGrid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
```

Mobile:

```scss
@media (max-width: 768px) {
  .toolbar { align-items: stretch; flex-direction: column; }
  .action { width: 100%; }
  .kpiGrid { grid-template-columns: 1fr; }
}
```

Do not add a test that reads SCSS source text. Task 9 must exercise the rendered
page at 390 px, 900 px and 1440 px and record visible layout evidence.

### Step 6: Run UI tests

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/pages test/features/reporting/viewmodels
```

Expected: PASS.

Suggested checkpoint commit:

```text
feat(rep): add responsive on-demand report dashboard
```

---

## Task 8: Compose REP With Real SharePoint At The Dashboard Route

**Files:**

- Create: `src/features/reporting/index.ts`
- Modify: `src/webparts/tss/composition/useTssPageModules.tsx`
- Modify: `src/webparts/tss/composition/modules/platformModule.tsx`
- Test: `test/webparts/tss/composition/platformModule.test.ts`

### Step 1: Export only the feature boundary

`src/features/reporting/index.ts` exports:

- `ReportDashboardPage`;
- `IReportAccess`;
- `SharePointReportRepository`;
- `ReportDashboardService`;
- `ReportRebuildService`;
- one `createReportServices(context)` factory.

Do not export SharePoint row shapes or mapper internals.

### Step 2: Write a failing composition test

The test must assert:

- Dashboard element type is `ReportDashboardPage`;
- factory receives the exact `WebPartContext`;
- access is mapped to `{scope:{all:true},canRebuild:true}`;
- no `platform.operationsDashboardDataSource` is passed to Dashboard;
- Ticket/on-call routes still use the existing runtime.

### Step 3: Pass context through the stable module hook

Change:

```typescript
export const useTssPageModules = (
  context: WebPartContext,
  currentUser: ICurrentUser,
) => {
```

Call:

```typescript
usePlatformPageModule(context, currentUser, runtime)
```

Do not change hook order.

### Step 4: Compose stable real REP services

Change the platform signature:

```typescript
export const usePlatformPageModule = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  runtime: TssRuntime,
): ITssPageModule<PlatformRouteKey> => {
```

Create services once:

```typescript
const reporting = React.useMemo(
  () => createReportServices(context),
  [context],
);
```

Replace only the Dashboard element:

```tsx
dashboard: (
  <ReportDashboardPage
    access={{
      email: currentUser.email,
      displayName: currentUser.displayName,
      scope: { all: true },
      canRebuild: true,
    }}
    dashboardService={reporting.dashboardService}
    rebuildService={reporting.rebuildService}
  />
),
```

Keep `runtime` for Tickets/on-call and do not modify
`src/features/supportRuntime/useTssRuntime.ts`.

### Step 5: Run composition and all REP tests

```powershell
npx jest --config jest.config.js --runInBand test/webparts/tss/composition/platformModule.test.ts test/features/reporting
```

Expected: PASS.

Suggested checkpoint commit:

```text
feat(rep): compose real SharePoint reporting dashboard
```

---

## Task 9: Verification And Tenant Acceptance

**Files:**

- No new production files unless verification finds an in-scope defect.
- Do not stage, commit, push, merge or create a PR.

### Step 0: Complete the summary-list tenant gate

Before route cutover or tenant acceptance, finish the approved
`TSS_ReportSummary` migration for `CacheKey`, `BuildStatus`,
`BuildLeaseUntil` and `BuildOwnerEmail`. Export fresh full field metadata and
verify internal names, types, required flags, index/unique settings and the
legacy-item backfill. Block tenant acceptance if the metadata does not match the
approved contract.

### Step 1: Run static diff checks

```powershell
git diff --check
git diff -- package.json package-lock.json .env .env.staging
```

Expected:

- no whitespace errors;
- no dependency, lockfile or environment change.

### Step 2: Run focused REP tests

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting test/webparts/tss/composition/platformModule.test.ts
```

Expected: all focused suites pass.

### Step 3: Run the complete regression suite

```powershell
npm test -- --runInBand
```

Expected: all existing and new tests pass.

### Step 4: Build the SPFx package

```powershell
npm run build
```

Expected: bundle and package-solution complete successfully without changing
the lockfile.

### Step 5: Perform tenant acceptance

Use a clearly prefixed acceptance cache key and an agreed safe tenant:

1. Verify all source and summary field metadata by REST.
2. Load default 30-day cache.
3. Run one real rebuild and observe actual `nextLink` traversal when available.
4. Compare all ten metrics with direct source rows for the same query.
5. Start two rebuild requests for one key; only one must hold the lease.
6. Cancel a rebuild; old `MetricJson` must remain intact.
7. Force a bounded failure; old cache must be shown as stale.
8. Confirm network writes target only `TSS_ReportSummary`.
9. Exercise the rendered page at 390 px, 900 px and 1440 px. Record evidence
   for KPI-card columns, toolbar stacking, action visibility, progress
   readability and absence of horizontal overflow.

Do not delete acceptance data unless the tenant cleanup policy was explicitly
approved. A `LEGACY:` or acceptance item may be retained for audit if required.

### Step 6: Inspect final repository state

```powershell
git status --short
git diff --stat
```

Report:

- every modified/created file;
- focused/full test and build evidence;
- tenant acceptance evidence;
- any remaining schema/data-quality risk;
- confirmation that nothing was staged, committed or pushed.

Suggested final commit only if the user later explicitly requests it:

```text
feat(rep): add SharePoint on-demand report summary foundation
```

---

## Self-Review Checklist

- [ ] Design spec is Approved and the old mock-first plan remains superseded.
- [ ] REP runtime has no import from `supportMock`.
- [ ] Dashboard does not receive `operationsDashboardDataSource`.
- [ ] `ListRepository` public API is unchanged.
- [ ] `$top` is exactly 500 in REP.
- [ ] No OData `ne`.
- [ ] All paging follows `nextLink`.
- [ ] Cache lookup uses only indexed `CacheKey`.
- [ ] `MetricJson` is never filtered/sorted/indexed.
- [ ] Source lists are read-only.
- [ ] Every conditional summary write uses an ETag.
- [ ] Cache failure never renders KPI zero.
- [ ] Ticket/SLA history gaps fail closed.
- [ ] Open excludes Closed, Cancelled and Soft Deleted.
- [ ] Critical, Unassigned and AtRisk are Open subsets.
- [ ] Breached is a distinct event-in-period count.
- [ ] 5,000/25,000/60-second budgets are covered by boundary tests.
- [ ] Mobile/tablet/desktop checkpoints are tested.
- [ ] No dependency, lockfile or environment change.
- [ ] No automatic Git state-changing action.
