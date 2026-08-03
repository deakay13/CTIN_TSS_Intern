# REP Lane A — Phase 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver real-SharePoint REP-2A drill-down/SLA Risk, REP-2B Workload, and REP-2C Customer/Project plus SLA Timeline behind a narrow integration surface.

**Architecture:** Lane A creates a dedicated detail repository and focused read models instead of expanding the existing summary repository. Every use case receives the normalized `IReportQuery`, resolves it through the existing filter-option service, and maps SharePoint rows into REP-owned read models. REP-2A stabilizes the drill-down contract before Workload and Customer/Project bind their narrowing populations.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, SharePoint REST through `ListRepository`, Jest 29, `react-test-renderer`.

## Global Constraints

- Follow `Page/Component -> ViewModel -> Service -> Repository`; independently testable calculation rules belong in policies.
- Runtime uses real SharePoint. Tests may stub only the SharePoint boundary.
- Preserve the normalized immutable `IReportQuery`, `Asia/Ho_Chi_Minh`, and `{ all: true }` scope supplied by REP-1.
- Do not use OData `ne`, `$top >= 5000`, `getAllItems`, or unbounded client aggregation.
- Map verified internal field names; do not infer an internal name from a display label.
- Missing duration or actual-time values remain unavailable and never become numeric zero.
- Historical SLA output uses stored Ticket SLA snapshots/events, not current SLA Definition recalculation.
- Responsive checkpoints are mobile `<= 768px`, tablet `769-1024px`, and desktop `>= 1025px`.
- Lane A must not modify `ReportDashboardPage.tsx`, its SCSS files, `useReportDashboardVM.ts`, or `src/features/reporting/index.ts`; the integration owner owns them.
- Preserve all existing worktree changes. Do not run `git add`, `git commit`, `git push`, merge, rebase, or create a PR.
- Design authority: `docs/superpowers/specs/2026-08-01-rep-2-3-4-three-lane-delivery-design.md` plus REP SRS `REP-FR-03` through `REP-FR-07`.

---

## File Structure

Lane A creates the following focused surfaces:

```text
src/features/reporting/
├── components/phase2/
│   ├── ReportPhase2Panel.tsx
│   ├── ReportDrilldownList.tsx
│   ├── ReportSlaRiskWidget.tsx
│   ├── ReportWorkloadReport.tsx
│   ├── ReportCustomerProjectReport.tsx
│   ├── ReportSlaTimelineReport.tsx
│   ├── ReportPhase2.module.scss
│   └── ReportPhase2.module.scss.ts
├── config/reportDetailSharePointSchema.ts
├── domain/models/ReportDetailModels.ts
├── domain/policies/
│   ├── ReportDetailRequestPolicy.ts
│   ├── ReportMetricPopulationPolicy.ts
│   ├── ReportWorkloadPolicy.ts
│   └── ReportCustomerSlaPolicy.ts
├── repositories/
│   ├── interfaces/IReportDetailRepository.ts
│   ├── ReportDetailQueryBuilder.ts
│   ├── ReportDetailSharePointMapper.ts
│   └── SharePointReportDetailRepository.ts
├── services/
│   ├── ReportDrilldownService.ts
│   ├── ReportWorkloadService.ts
│   ├── ReportCustomerProjectService.ts
│   ├── ReportSlaTimelineService.ts
│   └── createReportPhase2Services.ts
└── viewmodels/
    ├── useReportDrilldownVM.ts
    ├── useReportWorkloadVM.ts
    ├── useReportCustomerProjectVM.ts
    └── useReportSlaTimelineVM.ts
```

Tests mirror these responsibilities under `test/features/reporting/`.
Shared Lane A fixtures live in
`test/features/reporting/helpers/reportPhase2Fixtures.ts`; no Lane A test
imports Lane B or integration fixtures.

### Task 1: Lock REP-2 Read Models And Request Policy

**BA Trace:** `REP-FR-03`–`REP-FR-07`, `REP-BR-01`, `REP-BR-04`, `REP-BR-05`, `REP-BR-07`, `REP-BR-08`.

**Files:**
- Create: `src/features/reporting/domain/models/ReportDetailModels.ts`
- Create: `src/features/reporting/domain/policies/ReportDetailRequestPolicy.ts`
- Create: `src/features/reporting/repositories/interfaces/IReportDetailRepository.ts`
- Create: `test/features/reporting/helpers/reportPhase2Fixtures.ts`
- Test: `test/features/reporting/domain/ReportDetailRequestPolicy.test.ts`
- Modify: `docs/superpowers/specs/2026-07-30-rep-phase-2a-drilldown-sla-risk-design.md`
- Modify: `docs/superpowers/specs/2026-07-30-rep-phase-2b-workload-design.md`
- Modify: `docs/superpowers/specs/2026-07-30-rep-phase-2c-customer-sla-design.md`

**Interfaces:**
- Consumes: `IReportQuery`, `IResolvedReportFilter`, `ReportTicketStatus`, `ReportSlaStatus`.
- Produces: `ReportDrilldownPopulation`, `IReportPageRequest`, `IReportPage<T>`, REP-2 row models, and `IReportDetailRepository`.

- [ ] **Step 1: Rebaseline the three REP-2 specs**

Replace mock-first prerequisites with the completed REP-0/1 SharePoint baseline. State these exact runtime rules in each spec:

```markdown
- Runtime reads real SharePoint through REP-owned repositories.
- Every operation receives the normalized REP-1 `IReportQuery`.
- Test fixtures stub SharePoint only; no mock runtime is composed.
- Missing BA aggregate/ratio semantics are represented as unavailable values,
  not guessed numeric results.
```

- [ ] **Step 2: Write failing request-policy tests**

```typescript
import ReportDetailRequestPolicy from "../../../../src/features/reporting/domain/policies/ReportDetailRequestPolicy";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";

const query = new ReportQueryService().createDefaultQuery(
  new Date("2026-08-01T10:00:00.000Z"),
);

it("accepts a closed metric population and bounded page", () => {
  const result = new ReportDetailRequestPolicy().normalize({
    query,
    population: { kind: "Metric", metric: "breached" },
    page: { pageSize: 50 },
  });
  expect(result.page).toEqual({ pageSize: 50 });
  expect(result.population).toEqual({ kind: "Metric", metric: "breached" });
});

it.each([0, -1, 201, 1.5])("rejects page size %s", (pageSize) => {
  expect(() => new ReportDetailRequestPolicy().normalize({
    query,
    population: { kind: "Metric", metric: "open" },
    page: { pageSize },
  })).toThrow("REPORT_DETAIL_REQUEST_INVALID");
});
```

- [ ] **Step 3: Run the focused test and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/domain/ReportDetailRequestPolicy.test.ts`

Expected: FAIL because the model and policy modules do not exist.

- [ ] **Step 4: Create the closed read models**

```typescript
import type { IResolvedReportFilter } from "./ReportFilterOptions";
import type { IReportQuery } from "./ReportQuery";
import type { ReportSlaStatus, ReportTicketStatus } from "./ReportFacts";
import type { IReportMetrics } from "./ReportMetrics";

export type ReportMetricKey = keyof IReportMetrics;
export type ReportDrilldownPopulation =
  | { readonly kind: "Metric"; readonly metric: ReportMetricKey }
  | { readonly kind: "WorkloadEngineer"; readonly assigneeEmail: string }
  | { readonly kind: "CustomerProject"; readonly customerCode?: string; readonly projectCode?: string };

export interface IReportPageRequest {
  readonly pageSize: number;
  readonly nextLink?: string;
}

export interface IReportPage<T> {
  readonly rows: readonly T[];
  readonly nextLink?: string;
}

export interface IReportDrilldownRow {
  readonly ticketId: number;
  readonly ticketCode: string;
  readonly status: ReportTicketStatus;
  readonly severityCode: string;
  readonly customerCode: string;
  readonly projectCode: string;
  readonly assigneeEmail?: string;
  readonly slaStatus?: ReportSlaStatus;
}

export interface IReportSlaRiskRow extends IReportDrilldownRow {
  readonly slaStatus: "At Risk" | "Breached";
  readonly resolutionDueAt?: string;
  readonly remainingMinutes?: number;
}

export type ReportDurationValue =
  | { readonly kind: "minutes"; readonly value: number }
  | { readonly kind: "unavailable" };

export type ReportCountValue =
  | { readonly kind: "count"; readonly value: number }
  | { readonly kind: "unavailable" };

export interface IReportWorkloadRow {
  readonly groupKind: "SupportTeam" | "Engineer";
  readonly groupKey: string;
  readonly groupLabel: string;
  readonly assigned: number;
  readonly inProgress: number;
  readonly waiting: number;
  readonly overdue: ReportCountValue;
  readonly closed: number;
  readonly worklogDuration: ReportDurationValue;
}

export interface IReportDimensionCount {
  readonly key: string;
  readonly count: number;
}

export interface IReportCustomerProjectMetrics {
  readonly grain: "Customer" | "Project" | "CustomerProject";
  readonly customerCode?: string;
  readonly projectCode?: string;
  readonly ticketVolume: number;
  readonly slaMetCount: number;
  readonly slaBreachedCount: number;
  readonly slaNotConfiguredCount: number;
  readonly responseTimeMinutes?: number;
  readonly resolutionTimeMinutes?: number;
  readonly topTicketTypes: readonly IReportDimensionCount[];
  readonly topRootCauses: readonly IReportDimensionCount[];
}

export interface IReportSlaTimelineMetrics {
  readonly severityKey: string;
  readonly slaDefinitionKey: string;
  readonly ticketCount: number;
  readonly warningCount: number;
  readonly breachCount: number;
  readonly pauseCount: number;
  readonly resumeCount: number;
  readonly escalationCount: number;
}

export interface IReportDetailContext {
  readonly query: IReportQuery;
  readonly resolvedFilter: IResolvedReportFilter;
  readonly signal?: AbortSignal;
}
```

- [ ] **Step 5: Create the repository port and request policy**

```typescript
export interface IReportDetailRepository {
  loadDrilldown(request: IReportDetailContext & {
    readonly population: ReportDrilldownPopulation;
    readonly page: IReportPageRequest;
  }): Promise<IReportPage<IReportDrilldownRow>>;
  loadSlaRisk(request: IReportDetailContext & { readonly asOfUtc: string }): Promise<readonly IReportSlaRiskRow[]>;
  loadWorkload(request: IReportDetailContext): Promise<readonly IReportWorkloadRow[]>;
  loadCustomerProject(request: IReportDetailContext): Promise<readonly IReportCustomerProjectMetrics[]>;
  loadSlaTimeline(request: IReportDetailContext): Promise<readonly IReportSlaTimelineMetrics[]>;
}
```

`ReportDetailRequestPolicy.normalize()` must call `ReportQueryService.normalize()`, accept page sizes `1..200`, trim narrowing keys, reject unknown population kinds, and preserve `nextLink` as an opaque non-empty string.

- [ ] **Step 6: Run the focused test and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/domain/ReportDetailRequestPolicy.test.ts`

Expected: PASS.

- [ ] **Step 7: Review checkpoint**

Create the shared fixture module with one normalized query, a complete option
snapshot and factory functions used by later tests:

```typescript
export const query = new ReportQueryService().createDefaultQuery(
  new Date("2026-08-01T10:00:00.000Z"),
);
export const options: IReportFilterOptionSnapshot = {
  regions: [{ key: "North", label: "Miền Bắc", customerIds: [11] }],
  customers: [{ id: 11, key: "CUS-A", label: "Khách A", regionKey: "North" }],
  projects: [{ id: 21, key: "PRJ-A", label: "Dự án A", customerId: 11 }],
  teams: [{ id: 31, key: "L1", label: "Đội L1" }],
  assignees: [{ id: 41, key: "engineer@ctin.vn", label: "Nguyễn Văn A", teamIds: [31] }],
  ticketTypes: [{ key: "Incident", label: "Incident" }],
  severities: [{ id: 51, key: "Critical", label: "Critical" }],
  statuses: [{ key: "In Progress", label: "In Progress" }],
  slaStatuses: [{ key: "Breached", label: "Breached" }],
};
export const resolvedFilter: IResolvedReportFilter = {
  customerIds: [], projectIds: [], teamIds: [], assigneeIds: [],
  ticketTypes: [], severityIds: [], statuses: [], slaStatuses: [],
};
export const ticket = (overrides: Partial<IReportDrilldownRow> = {}): IReportDrilldownRow => ({
  ticketId: 1, ticketCode: "TKT-0001", status: "In Progress",
  severityCode: "Critical", customerCode: "CUS-A", projectCode: "PRJ-A",
  assigneeEmail: "engineer@ctin.vn", slaStatus: "Breached", ...overrides,
});
```

Confirm the three specs no longer say production mapping belongs to mock
adapters, and confirm no integration-owned source file changed.

### Task 2: Implement Paged Drill-down And SLA Risk Repository

**BA Trace:** `REP-FR-03`, `REP-FR-04`, `REP-BR-01`, `REP-BR-04`, `REP-BR-05`.

**Files:**
- Create: `src/features/reporting/config/reportDetailSharePointSchema.ts`
- Create: `src/features/reporting/repositories/ReportDetailQueryBuilder.ts`
- Create: `src/features/reporting/repositories/ReportDetailSharePointMapper.ts`
- Create: `src/features/reporting/repositories/SharePointReportDetailRepository.ts`
- Create: `src/features/reporting/domain/policies/ReportMetricPopulationPolicy.ts`
- Test: `test/features/reporting/repositories/ReportDetailQueryBuilder.test.ts`
- Test: `test/features/reporting/repositories/ReportDetailSharePointMapper.test.ts`
- Test: `test/features/reporting/repositories/SharePointReportDetailRepository.test.ts`
- Test: `test/features/reporting/domain/ReportMetricPopulationPolicy.test.ts`

**Interfaces:**
- Consumes: Task 1 `IReportDetailRepository` and the existing `ListRepository`/`IResolvedReportFilter`.
- Produces: real `SharePointReportDetailRepository.loadDrilldown()` and `.loadSlaRisk()`.

- [ ] **Step 1: Write failing exact-query tests**

```typescript
it("builds a scoped metric drill-down without ne or a broad page", () => {
  const filter = builder.ticket(resolvedFilter, query.dateRange.toExclusive);
  expect(filter).toContain("Created lt '2026-07-31T17:00:00.000Z'");
  expect(filter).not.toContain(" ne ");
});

it("accepts only a continuation bound to the same query and population", async () => {
  const first = await repository.loadDrilldown({
    query,
    resolvedFilter,
    population: { kind: "Metric", metric: "open" },
    page: { pageSize: 1 },
  });
  await expect(repository.loadDrilldown({
    query,
    resolvedFilter,
    population: { kind: "Metric", metric: "breached" },
    page: { pageSize: 1, nextLink: first.nextLink },
  })).rejects.toThrow("REPORT_DETAIL_CONTINUATION_INVALID");
});

it.each(["new", "open", "inProgress", "waiting", "resolved", "closed",
  "critical", "unassigned", "atRisk", "breached"] as const)(
  "%s population count equals ReportMetricPolicy", (metric) => {
    const ids = populationPolicy.selectTicketIds(metric, metricInput);
    expect(ids).toHaveLength(new ReportMetricPolicy().calculate(metricInput)[metric]);
  },
);
```

- [ ] **Step 2: Run repository tests and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/domain/ReportMetricPopulationPolicy.test.ts test/features/reporting/repositories/ReportDetailQueryBuilder.test.ts test/features/reporting/repositories/ReportDetailSharePointMapper.test.ts test/features/reporting/repositories/SharePointReportDetailRepository.test.ts`

Expected: FAIL because Lane A repository modules do not exist.

- [ ] **Step 3: Define only verified detail schema constants**

```typescript
export const REPORT_DETAIL_TICKET_FIELDS = {
  id: "Id", ticketCode: "TicketCode", status: "Status",
  customer: "CustomerId", project: "ProjectId", assignedTeam: "AssignedTeamId",
  primaryAssignee: "PrimaryAssignee", severity: "SeverityId", created: "Created",
  closedAt: "ClosedAt", ticketType: "TicketType",
} as const;

export const REPORT_DETAIL_SLA_FIELDS = {
  id: "Id", ticket: "TicketId", status: "SlaStatus",
  responseMinutesActual: "ResponseMinutesActual",
  resolutionMinutesActual: "ResolutionMinutesActual",
  responseDueAt: "ResponseDueAt", resolutionDueAt: "ResolutionDueAt",
} as const;
```

Add activity/event constants only for internal names confirmed by the checked-in schema evidence or an existing passing REP-0 repository test. If a required internal field is absent from both sources, throw `REPORT_DETAIL_SOURCE_UNAVAILABLE` before issuing that query; do not substitute a display name.

- [ ] **Step 4: Implement one shared metric-population policy**

Extract the existing `ReportMetricPolicy` predicates into
`ReportMetricPopulationPolicy.selectTicketIds(metric, input)`. It must use the
same reconstructed cutoff state and event time windows as summary calculation.
Refactor `ReportMetricPolicy.calculate()` to count those returned ID sets so a
future predicate change cannot make KPI and drill-down diverge.

```typescript
export class ReportMetricPopulationPolicy {
  public selectTicketIds(
    metric: ReportMetricKey,
    input: IReportMetricCalculationInput,
  ): readonly number[];
}
```

`new/resolved/closed/breached` use the exact event/range predicates already in
summary. Snapshot metrics use the same cutoff reconstruction, including the
Open intersection for Critical/Unassigned/At Risk. Never replace this with a
current-status-only OData shortcut. WorkloadEngineer and CustomerProject add
only a narrowing predicate after the exact effective query. Never accept raw
OData from the population.

- [ ] **Step 5: Implement mapper validation**

Map shallow lookup projections to REP rows and reject malformed IDs, Ticket codes, status choices, email values, dates and SLA choices with `REPORT_DETAIL_SOURCE_INVALID`. `remainingMinutes` is:

```typescript
const remainingMinutes = resolutionDueAt === undefined
  ? undefined
  : Math.trunc((Date.parse(resolutionDueAt) - Date.parse(asOfUtc)) / 60000);
```

The value uses the stored resolution due instant and never recalculates an SLA policy.

- [ ] **Step 6: Implement bounded exact-population paging**

Compose the existing summary source repository, `ReportStateReconstructor`,
`ReportMetricPopulationPolicy` and `ReportWorkBudget`. Load the exact normalized
query facts under the existing `5000` Ticket/related-row/time budget, reconstruct
cutoff state, select metric IDs, map only those rows, sort by Ticket ID and
slice the requested page. A continuation token contains version, normalized
query cache key, population and next offset; the repository validates every
field against the current request before slicing. Forging an offset may change
position only and can never change query, scope or population. Above the work
budget, return `REPORT_DETAIL_BUDGET_EXCEEDED`; do not switch to a current-state
approximation.

SLA Risk uses the same reconstructed cutoff SLA state and stored due instants.
Its local priority order is `resolutionDueAt asc`, then severity code, project
code and Ticket ID for deterministic output; the spec must label this technical
order so BA can replace it without changing membership semantics.

- [ ] **Step 7: Run the repository tests and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/domain/ReportMetricPopulationPolicy.test.ts test/features/reporting/repositories/ReportDetailQueryBuilder.test.ts test/features/reporting/repositories/ReportDetailSharePointMapper.test.ts test/features/reporting/repositories/SharePointReportDetailRepository.test.ts`

Expected: PASS; spies show page sizes at most `200`, no `getAllItems`, no `ne`, and no source write.

### Task 3: Deliver Drill-down Service And Stale-Safe ViewModel

**Files:**
- Create: `src/features/reporting/services/ReportDrilldownService.ts`
- Create: `src/features/reporting/viewmodels/useReportDrilldownVM.ts`
- Test: `test/features/reporting/services/ReportDrilldownService.test.ts`
- Test: `test/features/reporting/viewmodels/useReportDrilldownVM.test.ts`

**Interfaces:**
- Consumes: `IReportDetailRepository.loadDrilldown/loadSlaRisk`, `ReportFilterOptionService.resolve`, Task 1 models.
- Produces: `IReportDrilldownState`, `open`, `next`, `previous`, `retry`, `close`, and independent SLA Risk state.

- [ ] **Step 1: Write failing service tests**

```typescript
it("normalizes and resolves the exact query before repository access", async () => {
  await service.loadPage({
    query,
    options,
    population: { kind: "Metric", metric: "breached" },
    page: { pageSize: 50 },
  });
  expect(repository.loadDrilldown).toHaveBeenCalledWith(expect.objectContaining({
    query,
    population: { kind: "Metric", metric: "breached" },
    resolvedFilter,
  }));
});
```

- [ ] **Step 2: Run focused tests and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/services/ReportDrilldownService.test.ts test/features/reporting/viewmodels/useReportDrilldownVM.test.ts`

Expected: FAIL because service and hook do not exist.

- [ ] **Step 3: Implement the service contract**

```typescript
export interface IReportDrilldownRequest {
  readonly query: IReportQuery;
  readonly options: IReportFilterOptionSnapshot;
  readonly population: ReportDrilldownPopulation;
  readonly page: IReportPageRequest;
  readonly signal?: AbortSignal;
}

export class ReportDrilldownService {
  public async loadPage(request: IReportDrilldownRequest): Promise<IReportPage<IReportDrilldownRow>>;
  public async loadSlaRisk(query: IReportQuery, options: IReportFilterOptionSnapshot,
    asOfUtc: string, signal?: AbortSignal): Promise<readonly IReportSlaRiskRow[]>;
}
```

Normalize with `ReportQueryService`, resolve options with `ReportFilterOptionService`, validate request with `ReportDetailRequestPolicy`, and map non-abort repository errors to `REPORT_DETAIL_QUERY_FAILED`.

- [ ] **Step 4: Implement the hook state machine**

```typescript
export type IReportDrilldownState =
  | { readonly kind: "closed" }
  | { readonly kind: "loading"; readonly population: ReportDrilldownPopulation }
  | { readonly kind: "ready"; readonly population: ReportDrilldownPopulation;
      readonly page: IReportPage<IReportDrilldownRow> }
  | { readonly kind: "empty" | "error"; readonly population: ReportDrilldownPopulation;
      readonly message?: string };
```

Use an `AbortController` and generation counter. `open()` resets the token stack; `next()` pushes the current token; `previous()` loads the previous token; `close()` aborts and returns to `closed`; a new query closes the current drill-down.

- [ ] **Step 5: Run focused tests and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/services/ReportDrilldownService.test.ts test/features/reporting/viewmodels/useReportDrilldownVM.test.ts`

Expected: PASS, including stale response ignored, abort not rendered as error, and local retry.

### Task 4: Build Drill-down And SLA Risk UI Entry Surface

**Files:**
- Create: `src/features/reporting/components/phase2/ReportPhase2Panel.tsx`
- Create: `src/features/reporting/components/phase2/ReportDrilldownList.tsx`
- Create: `src/features/reporting/components/phase2/ReportSlaRiskWidget.tsx`
- Create: `src/features/reporting/components/phase2/ReportPhase2.module.scss`
- Generate: `src/features/reporting/components/phase2/ReportPhase2.module.scss.ts`
- Test: `test/features/reporting/components/ReportPhase2Panel.test.ts`
- Test: `test/features/reporting/components/ReportDrilldownList.test.ts`
- Test: `test/features/reporting/components/ReportSlaRiskWidget.test.ts`

**Interfaces:**
- Consumes: the Task 3 hook/service, applied query/options, and `onOpenTicket(ticketId)`.
- Produces: `IReportPhase2PanelProps` and `openMetric(metric)` integration handle.

- [ ] **Step 1: Write failing component tests**

```typescript
it("renders SLA Risk local error without hiding another REP-2 region", () => {
  const renderer = create(React.createElement(ReportPhase2Panel, {
    query, options, services, onOpenTicket: jest.fn(),
    slaRiskState: { kind: "error", message: "Không thể tải SLA Risk." },
  }));
  expect(textContent(renderer)).toContain("Không thể tải SLA Risk.");
  expect(renderer.root.findByProps({ "data-report-region": "workload" })).toBeDefined();
});
```

- [ ] **Step 2: Run component tests and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/components/ReportPhase2Panel.test.ts test/features/reporting/components/ReportDrilldownList.test.ts test/features/reporting/components/ReportSlaRiskWidget.test.ts`

Expected: FAIL because components do not exist.

- [ ] **Step 3: Implement accessible components**

Use Fluent UI v8 `DetailsList`, `MessageBar`, `ProgressIndicator`, `DefaultButton`, and `PrimaryButton`. Ticket actions call only `onOpenTicket(row.ticketId)`. Do not put scope, OData, or continuation values in the route.

`ReportPhase2Panel` exposes:

```typescript
export interface IReportPhase2PanelProps {
  readonly query: IReportQuery;
  readonly options: IReportFilterOptionSnapshot;
  readonly services: IReportPhase2Services;
  readonly onOpenTicket(ticketId: number): void;
  readonly metricSelection?: ReportMetricKey;
}
```

- [ ] **Step 4: Implement three responsive layouts**

Desktop/tablet use a bounded table region; mobile replaces row columns with semantic cards. Keep paging and retry buttons reachable without horizontal page overflow. Add CSS checkpoint selectors `data-layout="phase2-desktop"` and `data-layout="phase2-mobile"` for tests.

- [ ] **Step 5: Generate SCSS typings and run tests**

Run: `npx gulp build`

Expected: the SCSS type module is generated and TypeScript compilation succeeds.

Run: `npm test -- --runInBand test/features/reporting/components/ReportPhase2Panel.test.ts test/features/reporting/components/ReportDrilldownList.test.ts test/features/reporting/components/ReportSlaRiskWidget.test.ts`

Expected: PASS.

### Task 5: Deliver Workload Policy, Service, ViewModel And UI

**Files:**
- Create: `src/features/reporting/domain/policies/ReportWorkloadPolicy.ts`
- Create: `src/features/reporting/services/ReportWorkloadService.ts`
- Create: `src/features/reporting/viewmodels/useReportWorkloadVM.ts`
- Create: `src/features/reporting/components/phase2/ReportWorkloadReport.tsx`
- Modify: `src/features/reporting/repositories/SharePointReportDetailRepository.ts`
- Test: `test/features/reporting/domain/ReportWorkloadPolicy.test.ts`
- Test: `test/features/reporting/services/ReportWorkloadService.test.ts`
- Test: `test/features/reporting/viewmodels/useReportWorkloadVM.test.ts`
- Test: `test/features/reporting/components/ReportWorkloadReport.test.ts`

**Interfaces:**
- Consumes: REP-2A drill-down population and Lane A detail repository.
- Produces: support-team/engineer workload rows and engineer drill-down narrowing.

- [ ] **Step 1: Write failing workload policy tests**

```typescript
it("keeps unresolved overdue and incomplete Worklog unavailable", () => {
  const rows = policy.calculate({
    tickets: [{
      ticketId: 1, status: "In Progress", teamKey: "L1",
      teamLabel: "Đội L1", assigneeEmail: "engineer@ctin.vn",
      assigneeLabel: "Nguyễn Văn A",
    }],
    ticketSla: [{ ticketId: 1, slaStatus: "Breached" }],
    worklogs: [{ ticketId: 1, durationMinutes: undefined }],
  });
  expect(rows[0]).toMatchObject({ inProgress: 1,
    overdue: { kind: "unavailable" },
    worklogDuration: { kind: "unavailable" } });
});
```

The Workload overdue formula remains an explicit product gate. Stored Ticket SLA
`Breached` is available to REP-2A but is not silently re-labelled as Workload
overdue. The UI renders the typed unavailable state as `N/A` until an approved
predicate is added through a reviewed contract change.

- [ ] **Step 2: Run Workload tests and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/domain/ReportWorkloadPolicy.test.ts test/features/reporting/services/ReportWorkloadService.test.ts test/features/reporting/viewmodels/useReportWorkloadVM.test.ts test/features/reporting/components/ReportWorkloadReport.test.ts`

Expected: FAIL because Workload modules do not exist.

- [ ] **Step 3: Implement policy and repository source reads**

Read bounded Ticket, Ticket SLA and `ActivityType eq 'Worklog'` pages. Count distinct Ticket IDs. Return `{ kind: "unavailable" }` for overdue. Sum duration only when every included Worklog has a finite non-negative `DurationMinutes`; otherwise return `{ kind: "unavailable" }` for that group. Group by stable Team ID and normalized Engineer email.

- [ ] **Step 4: Implement service and ViewModel**

```typescript
export class ReportWorkloadService {
  public load(query: IReportQuery, options: IReportFilterOptionSnapshot,
    signal?: AbortSignal): Promise<readonly IReportWorkloadRow[]>;
}
```

The hook state is `idle | loading | empty | ready | error`, uses generation/abort protection, and calls REP-2A with `{ kind: "WorkloadEngineer", assigneeEmail }` without broadening the applied query.

- [ ] **Step 5: Implement Workload UI**

Render exactly Assigned, In Progress, Waiting, Overdue, Closed and Worklog duration. Display unavailable overdue or duration as `N/A`. Mobile rows become cards; no staffing score, ranking, chart, edit or assignment action is added.

- [ ] **Step 6: Run Workload tests and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/domain/ReportWorkloadPolicy.test.ts test/features/reporting/services/ReportWorkloadService.test.ts test/features/reporting/viewmodels/useReportWorkloadVM.test.ts test/features/reporting/components/ReportWorkloadReport.test.ts`

Expected: PASS; local errors do not change drill-down or SLA Risk state.

### Task 6: Deliver Customer/Project And SLA Timeline

**Files:**
- Create: `src/features/reporting/domain/policies/ReportCustomerSlaPolicy.ts`
- Create: `src/features/reporting/services/ReportCustomerProjectService.ts`
- Create: `src/features/reporting/services/ReportSlaTimelineService.ts`
- Create: `src/features/reporting/viewmodels/useReportCustomerProjectVM.ts`
- Create: `src/features/reporting/viewmodels/useReportSlaTimelineVM.ts`
- Create: `src/features/reporting/components/phase2/ReportCustomerProjectReport.tsx`
- Create: `src/features/reporting/components/phase2/ReportSlaTimelineReport.tsx`
- Modify: `src/features/reporting/repositories/SharePointReportDetailRepository.ts`
- Test: `test/features/reporting/domain/ReportCustomerSlaPolicy.test.ts`
- Test: `test/features/reporting/services/ReportCustomerProjectService.test.ts`
- Test: `test/features/reporting/services/ReportSlaTimelineService.test.ts`
- Test: `test/features/reporting/components/ReportCustomerProjectReport.test.ts`
- Test: `test/features/reporting/components/ReportSlaTimelineReport.test.ts`

**Interfaces:**
- Consumes: stored Ticket/Ticket SLA/Event/Activity facts and REP-2A CustomerProject population.
- Produces: immutable Customer/Project and SLA timeline rows; an export request seam containing only report type and query.

- [ ] **Step 1: Write failing policy tests**

```typescript
it("keeps NotConfigured and missing actual times separate", () => {
  const tickets = [{
    ticketId: 1, customerCode: "CUS-A", projectCode: "PRJ-A",
    ticketType: "Incident", severityKey: "Critical",
  }];
  const rows = policy.customerProject({ tickets, ticketSla: [] });
  expect(rows[0]).toMatchObject({
    ticketVolume: tickets.length,
    slaMetCount: 0,
    slaBreachedCount: 0,
    slaNotConfiguredCount: tickets.length,
    responseTimeMinutes: undefined,
    resolutionTimeMinutes: undefined,
  });
});

it("counts only stored event types and exposes no invented ratio", () => {
  const events = ["WARN", "BREACH", "PAUSE", "RESUME"].map((eventType, index) => ({
    id: index + 1, ticketId: 1, severityKey: "Critical",
    slaDefinitionKey: "SLA-01:v1", eventType,
  }));
  const escalations = [{ ticketId: 1, severityKey: "Critical",
    slaDefinitionKey: "SLA-01:v1" }];
  const row = policy.timeline(events, escalations)[0];
  expect(row).toMatchObject({ warningCount: 1, breachCount: 1,
    pauseCount: 1, resumeCount: 1, escalationCount: 1 });
  expect(row).not.toHaveProperty("ratio");
});
```

- [ ] **Step 2: Run focused tests and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/domain/ReportCustomerSlaPolicy.test.ts test/features/reporting/services/ReportCustomerProjectService.test.ts test/features/reporting/services/ReportSlaTimelineService.test.ts`

Expected: FAIL because the policy/services do not exist.

- [ ] **Step 3: Implement bounded source projections**

Customer/Project uses the selected Customer/Project filter grain from the normalized query. Preserve stored Ticket SLA `Met`/`Breached`/missing. Expose response/resolution minutes only when a single unambiguous stored value is represented; multi-row aggregate values remain `undefined` until an approved aggregate exists. TicketType counts use verified TicketType. RootCause remains an empty ordered collection when no verified source field exists; no `Unknown` bucket is fabricated.

Timeline reads stored `WARN`, `BREACH`, `PAUSE`, `RESUME` events and `ActivityType eq 'Escalation'`, grouped by verified Severity and SLA snapshot/reference keys. If the source lacks a verified SLA definition snapshot key, fail locally with `REPORT_SLA_TIMELINE_SOURCE_UNAVAILABLE` rather than group by current definition.

- [ ] **Step 4: Implement services, hooks and UI**

Both services normalize/resolve the query and map repository errors to safe local error codes. Hooks use independent abort/generation state. UI renders `Not Configured` and `N/A` explicitly, uses tables/cards, exposes drill-down/export request callbacks, and adds no chart or ratio.

- [ ] **Step 5: Run service/component tests and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/domain/ReportCustomerSlaPolicy.test.ts test/features/reporting/services/ReportCustomerProjectService.test.ts test/features/reporting/services/ReportSlaTimelineService.test.ts test/features/reporting/components/ReportCustomerProjectReport.test.ts test/features/reporting/components/ReportSlaTimelineReport.test.ts`

Expected: PASS, including out-of-scope Project rejection, historical event stability, independent retry, and mobile/tablet/desktop structure.

### Task 7: Create The Lane A Service Bundle Without Touching Public Composition

**Files:**
- Create: `src/features/reporting/services/createReportPhase2Services.ts`
- Modify: `src/features/reporting/components/phase2/ReportPhase2Panel.tsx`
- Test: `test/features/reporting/services/createReportPhase2Services.test.ts`
- Test: `test/features/reporting/components/ReportPhase2Panel.test.ts`

**Interfaces:**
- Consumes: all Lane A services and existing query/filter option services.
- Produces: `IReportPhase2Services` plus `createReportPhase2Services(context, query, filterOptions)` for the integration owner.

- [ ] **Step 1: Write the failing bundle test**

```typescript
it("shares one real detail repository across all REP-2 services", () => {
  const bundle = createReportPhase2Services(context, queryService, optionService);
  expect((bundle.drilldown as any).repository).toBe((bundle.workload as any).repository);
  expect((bundle.workload as any).repository).toBe((bundle.customerProject as any).repository);
  expect((bundle.customerProject as any).repository).toBe((bundle.slaTimeline as any).repository);
});
```

- [ ] **Step 2: Run the test and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/services/createReportPhase2Services.test.ts`

Expected: FAIL because the factory does not exist.

- [ ] **Step 3: Implement the bundle**

```typescript
export interface IReportPhase2Services {
  readonly drilldown: ReportDrilldownService;
  readonly workload: ReportWorkloadService;
  readonly customerProject: ReportCustomerProjectService;
  readonly slaTimeline: ReportSlaTimelineService;
}
```

Construct one `SharePointReportDetailRepository(context)` and inject the existing `ReportQueryService` and `ReportFilterOptionService` instances supplied by the integration owner. Do not instantiate a second filter-option repository.

- [ ] **Step 4: Run bundle and panel tests**

Run: `npm test -- --runInBand test/features/reporting/services/createReportPhase2Services.test.ts test/features/reporting/components/ReportPhase2Panel.test.ts`

Expected: PASS.

### Task 8: Lane A Verification Gate

**Files:**
- Test: all new `test/features/reporting/{domain,repositories,services,viewmodels,components}` files from this plan.
- Verify: `docs/superpowers/specs/2026-07-30-rep-phase-2a-drilldown-sla-risk-design.md`
- Verify: `docs/superpowers/specs/2026-07-30-rep-phase-2b-workload-design.md`
- Verify: `docs/superpowers/specs/2026-07-30-rep-phase-2c-customer-sla-design.md`

- [ ] **Step 1: Run all reporting tests**

Run: `npm test -- --runInBand test/features/reporting`

Expected: PASS with no open handles.

- [ ] **Step 2: Run production build**

Run: `npm run build`

Expected: exit code `0`; SPFx bundle and package complete.

- [ ] **Step 3: Verify query safety mechanically**

Run: `rg -n "getAllItems| top: 5000| ne |\$top=5000" src/features/reporting/repositories/SharePointReportDetailRepository.ts src/features/reporting/repositories/ReportDetailQueryBuilder.ts`

Expected: no matches.

- [ ] **Step 4: Verify shared-file isolation**

Run: `git diff --name-only -- src/features/reporting/pages/ReportDashboardPage.tsx src/features/reporting/pages/ReportDashboardPage.module.scss src/features/reporting/pages/ReportDashboardPage.module.scss.ts src/features/reporting/viewmodels/useReportDashboardVM.ts src/features/reporting/index.ts`

Expected: no Lane A diff in these integration-owned files.

- [ ] **Step 5: Record the lane handoff**

Report the new service factory, component entry point, test/build results, any source-unavailable error gates, and the exact files the integration owner must import. Leave all changes unstaged.
