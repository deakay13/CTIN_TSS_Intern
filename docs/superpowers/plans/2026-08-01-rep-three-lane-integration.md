# REP Three-Lane Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrate the Lane A REP-2 and Lane B REP-3 entry surfaces into the existing REP-1 Dashboard with one shared service bundle, serialized shell changes, and cross-lane acceptance.

**Architecture:** The integration owner is the only worker that edits the Dashboard page, Dashboard ViewModel, shared page styles, reporting public boundary and platform composition. A dataset adapter converts current summary/REP-2 rows into the Lane B export port. KPI selection and Saved View restore flow through the existing applied-query state; child widgets retain independent loading/error state.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, react-router-dom 6, SharePoint-backed Lane A/B services, Jest 29.

## Global Constraints

- Start only after Lane A and Lane B pass their lane gates and expose the exact factories/components named in their plans.
- Integrate one shared file at a time; do not accept simultaneous lane edits to the same shell file.
- Preserve existing REP-1 draft/applied/displayed query semantics and stale-response protection.
- Summary, drill-down, Saved View restore and export use the same normalized `IReportQuery` semantics.
- Ticket detail navigation carries only `/tickets/<numeric-id>`; no filter/scope/continuation payload enters the URL.
- Personal Saved Views are enabled for the current principal. Share remains disabled until an approved share action/SharedScope mapping is injected.
- Export remains denied before count unless a production authorization port proves `report.export`; synchronous generation remains unavailable unless an approved numeric limit is injected.
- Keep one Dashboard route `/`; do not compose legacy operations dashboard data or a mock fallback.
- UI must pass mobile `<= 768px`, tablet `769-1024px`, desktop `>= 1025px`.
- Preserve all unrelated worktree changes. Do not stage, commit, push, merge, rebase, delete legacy files, or create a PR.
- Design authority: `docs/superpowers/specs/2026-08-01-rep-2-3-4-three-lane-delivery-design.md`.

---

## File Structure

```text
src/features/reporting/
├── repositories/ReportExportDatasetAdapter.ts       # new
├── services/ReportServiceBundle.ts                   # new shared type/factory inputs
├── components/ReportKpiGrid.tsx                      # integration-owned modify
├── pages/ReportDashboardPage.tsx                     # integration-owned modify
├── pages/ReportDashboardPage.module.scss             # integration-owned modify
├── pages/ReportDashboardPage.module.scss.ts          # generated update
├── viewmodels/useReportDashboardVM.ts                # integration-owned modify
└── index.ts                                           # integration-owned modify

src/webparts/tss/composition/modules/platformModule.tsx # integration-owned modify
```

### Task 1: Lock The Integrated Service Bundle And Runtime Gates

**Files:**
- Create: `src/features/reporting/services/ReportServiceBundle.ts`
- Test: `test/features/reporting/services/ReportServiceBundle.test.ts`

**Interfaces:**
- Consumes: existing `IReportDashboardServices`, Lane A `IReportPhase2Services`, Lane B `IReportPhase3Services`.
- Produces: `IReportServices`, `IReportRuntimeAccess`, and explicit unavailable authorization/limit behavior.

- [ ] **Step 1: Write the failing bundle contract test**

```typescript
it("keeps personal Saved Views available while gated actions deny before work", async () => {
  const access = createUnavailableReportRuntimeAccess("reporter@ctin.vn");
  expect(access.savedViews).toEqual({
    principalEmail: "reporter@ctin.vn",
    canShare: false,
    visibleSharedScopes: [],
  });
  await expect(access.assertExportAllowed()).rejects
    .toThrow("REPORT_EXPORT_PERMISSION_UNAVAILABLE");
  expect(access.maximumSynchronousRows).toBeUndefined();
});
```

- [ ] **Step 2: Run the test and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/services/ReportServiceBundle.test.ts`

Expected: FAIL because the bundle module does not exist.

- [ ] **Step 3: Implement the bundle types**

```typescript
export interface IReportRuntimeAccess {
  readonly savedViews: IReportSavedViewAccess;
  readonly maximumSynchronousRows?: number;
  assertExportAllowed(): Promise<void>;
}

export interface IReportServices extends IReportDashboardServices {
  readonly phase2: IReportPhase2Services;
  readonly phase3: IReportPhase3Services;
}

export const createUnavailableReportRuntimeAccess = (email: string): IReportRuntimeAccess => ({
  savedViews: {
    principalEmail: email.trim().toLowerCase(),
    canShare: false,
    visibleSharedScopes: [],
  },
  maximumSynchronousRows: undefined,
  assertExportAllowed: async () => { throw new Error("REPORT_EXPORT_PERMISSION_UNAVAILABLE"); },
});
```

An approved host may inject a different port; this default is deny-first and never infers report permission from legacy support roles.

- [ ] **Step 4: Run the test and confirm GREEN**

Run the same command.

Expected: PASS.

### Task 2: Build The Export Dataset Adapter From Current Report Services

**Files:**
- Create: `src/features/reporting/repositories/ReportExportDatasetAdapter.ts`
- Test: `test/features/reporting/repositories/ReportExportDatasetAdapter.test.ts`

**Interfaces:**
- Consumes: Dashboard service, Lane A services, filter-option service and Lane B `IReportExportDatasetPort`.
- Produces: Dashboard/Workload/Customer/SLA datasets cached between count and load for the exact query object.

- [ ] **Step 1: Write failing dataset tests**

```typescript
it("reuses the exact prepared dataset for count and load", async () => {
  await expect(adapter.count({ reportType: "Workload", query })).resolves.toBe(2);
  const dataset = await adapter.load({ reportType: "Workload", query });
  expect(workload.load).toHaveBeenCalledTimes(1);
  expect(dataset.rows).toHaveLength(2);
});

it("rejects load when no matching count was prepared", async () => {
  await expect(adapter.load({ reportType: "Customer", query }))
    .rejects.toThrow("REPORT_EXPORT_NOT_PREPARED");
});
```

- [ ] **Step 2: Run the test and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/repositories/ReportExportDatasetAdapter.test.ts`

Expected: FAIL because the adapter does not exist.

- [ ] **Step 3: Implement closed projections**

Dashboard dataset has columns `metric` and `value`, one row for each key in the stable metric order. Workload columns are the six BA metrics plus group identity/duration. Customer columns include volume/SLA/time availability; timeline columns include stored event counts. Missing values are `null`, not zero or `Unknown`.

Dashboard projection accepts only a `ready` summary result. `empty`,
`calculating`, `stale` without metrics, or `error` maps to
`REPORT_EXPORT_DATA_UNAVAILABLE` and produces no cached dataset. Lane A local
source-unavailable results map to the same safe export outcome while preserving
their typed unavailable cells when the report itself returned a valid row.

- [ ] **Step 4: Implement count/load identity cache**

Use a `WeakMap<IReportQuery, Map<ReportType, IReportExportDataset>>`. `count()` loads current options, calls the matching service once, freezes the dataset and stores it. `load()` returns and deletes that exact dataset. Abort/error clears the pending entry. A second count replaces only the same query/report type entry.

- [ ] **Step 5: Run dataset tests and confirm GREEN**

Run the same command.

Expected: PASS; count and file rows cannot drift between queries.

### Task 3: Compose One Real Reporting Service Bundle

**Files:**
- Modify: `src/features/reporting/index.ts`
- Modify: `test/features/reporting/index.test.ts`

**Interfaces:**
- Consumes: Task 1 runtime access, Task 2 dataset adapter and both lane factories.
- Produces: `createReportServices(context, runtimeAccess): IReportServices`.

- [ ] **Step 1: Extend the failing boundary test**

```typescript
const services = createReportServices(context, runtimeAccess);
expect(services.phase2.drilldown).toBeDefined();
expect(services.phase2.workload).toBeDefined();
expect(services.phase3.savedViews).toBeDefined();
expect(services.phase3.export).toBeDefined();
expect((services.phase2.workload as any).optionService).toBe(services.filterOptions);
```

- [ ] **Step 2: Run the boundary test and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/index.test.ts`

Expected: FAIL because the factory accepts one argument and has no phase bundles.

- [ ] **Step 3: Refactor factory construction in dependency order**

Create summary repository, query service, filter-option service and REP-0/1 services first. Create Lane A with the same query/option instances. Create `ReportExportDatasetAdapter` from summary/Lane A/options. Create Lane B with the runtime access, dataset adapter and optional synchronous limit. Return one `IReportServices` object.

Export only public page, models, factories and service types required by platform composition; do not export raw mapper/config internals.

- [ ] **Step 4: Run boundary test and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/index.test.ts`

Expected: PASS; all services share the supplied context and common query/options instances.

### Task 4: Add Saved View Restore To The Existing Dashboard ViewModel

**Files:**
- Modify: `src/features/reporting/viewmodels/useReportDashboardVM.ts`
- Modify: `test/features/reporting/viewmodels/useReportDashboardVM.test.ts`

**Interfaces:**
- Consumes: a normalized query produced by Lane B restore.
- Produces: `restoreAndApply(query): Promise<void>` while preserving current apply/rebuild state rules.

- [ ] **Step 1: Write failing restore tests**

```typescript
it("restores one sanitized query into draft, applied and displayed state", async () => {
  const hook = await renderDashboardHook(services);
  await act(async () => { await hook.getResult().restoreAndApply(savedQuery); });
  expect(hook.getResult()).toMatchObject({
    draftQuery: savedQuery,
    appliedQuery: savedQuery,
    displayedQuery: savedQuery,
  });
  expect(services.dashboard.load).toHaveBeenLastCalledWith(savedQuery, expect.any(AbortSignal));
});
```

Add stale restore, invalid options and restore-during-rebuild cases.

- [ ] **Step 2: Run ViewModel tests and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/viewmodels/useReportDashboardVM.test.ts`

Expected: FAIL because `restoreAndApply` is absent.

- [ ] **Step 3: Extract one internal apply-query function**

Refactor existing `apply()` and new `restoreAndApply(query)` to call one callback that normalizes, resolves current options, invalidates rebuild, aborts prior load, advances the generation, updates draft/applied refs and loads summary. Existing `apply()` passes `draftQueryRef.current`; restore passes the supplied sanitized query.

- [ ] **Step 4: Run ViewModel tests and confirm GREEN**

Run the same command.

Expected: all existing REP-1 tests and new restore tests pass; stale responses do not overwrite visible data.

### Task 5: Add KPI Trigger And Serialize Dashboard Page Integration

**Files:**
- Modify: `src/features/reporting/components/ReportKpiGrid.tsx`
- Modify: `src/features/reporting/pages/ReportDashboardPage.tsx`
- Modify: `src/features/reporting/pages/ReportDashboardPage.module.scss`
- Generate: `src/features/reporting/pages/ReportDashboardPage.module.scss.ts`
- Modify: `test/features/reporting/pages/ReportDashboardPage.test.ts`
- Modify: `test/features/reporting/components/ReportKpiGrid.test.ts` if present; otherwise create it.

**Interfaces:**
- Consumes: integrated services/access, Lane A/B entry components and Dashboard VM.
- Produces: clickable KPI drill-down, phase panels, Ticket navigation and artifact download seam.

- [ ] **Step 1: Write failing composition tests**

```typescript
it("opens breached drill-down with the displayed query", () => {
  const onMetricSelect = jest.fn();
  const renderer = create(React.createElement(ReportKpiGrid, { metrics, onMetricSelect }));
  renderer.root.findByProps({ "data-metric": "breached" }).props.onClick();
  expect(onMetricSelect).toHaveBeenCalledWith("breached");
});

it("renders one phase-2 and one phase-3 entry region", () => {
  const renderer = create(React.createElement(ReportDashboardView, viewProps));
  expect(renderer.root.findAllByProps({ "data-report-region": "phase2" })).toHaveLength(1);
  expect(renderer.root.findAllByProps({ "data-report-region": "phase3" })).toHaveLength(1);
});
```

- [ ] **Step 2: Run page/KPI tests and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/pages/ReportDashboardPage.test.ts test/features/reporting/components/ReportKpiGrid.test.ts`

Expected: FAIL because KPI callback and phase regions are absent.

- [ ] **Step 3: Make KPI cards accessible actions**

When `onMetricSelect` is supplied, render KPI content inside a Fluent UI `DefaultButton` or semantic button with `aria-label="Mở danh sách <metric label>"`. Preserve non-interactive rendering when the callback is absent for backwards-compatible tests.

- [ ] **Step 4: Integrate child panels**

Extend the view contract explicitly:

```typescript
export interface IReportDashboardViewProps {
  readonly vm: IReportDashboardVM;
  readonly phase2: React.ReactNode;
  readonly phase3: React.ReactNode;
  readonly onMetricSelect(metric: ReportMetricKey): void;
}
```

`ReportDashboardPage` owns selected metric state, constructs the two child
nodes, and passes `vm.displayedQuery` to Lane A so a visible KPI always drills
into the query that produced it. Lane B receives `vm.appliedQuery`, current
options/access and `vm.restoreAndApply`. `ReportDashboardView` renders each
node inside an independently labelled section; one child's error must not
alter the Dashboard VM state.

Use `useNavigate()` to pass `ticketId => navigate(`/tickets/${ticketId}`)` to Lane A. Convert artifact bytes to `Blob` and call `saveAs` only after Lane B returns a ready artifact.

- [ ] **Step 5: Add responsive shell styles**

Desktop uses a bounded report grid; tablet collapses dense regions; mobile stacks every section and action group. Avoid fixed widths and page-level horizontal scrolling. Do not style status badges as action buttons or actions as status badges.

- [ ] **Step 6: Generate SCSS types and run focused tests**

Run: `npx gulp build`

Expected: SCSS type module updated and compilation succeeds.

Run: `npm test -- --runInBand test/features/reporting/pages/ReportDashboardPage.test.ts test/features/reporting/components/ReportKpiGrid.test.ts`

Expected: PASS.

### Task 6: Wire Platform Composition Without A Second Route

**Files:**
- Modify: `src/webparts/tss/composition/modules/platformModule.tsx`
- Modify: `test/webparts/tss/composition/platformModule.test.ts`

**Interfaces:**
- Consumes: integrated `createReportServices(context, runtimeAccess)` and current user.
- Produces: one Dashboard page with deny-first runtime gates until approved ADM mappings are provided.

- [ ] **Step 1: Update the failing platform test**

```typescript
expect(createReportServices).toHaveBeenCalledWith(
  context,
  expect.objectContaining({
    savedViews: expect.objectContaining({ principalEmail: currentUser.email.toLowerCase() }),
  }),
);
expect(PLATFORM_ROUTE_MODULE.routes.filter((route) => route.path === "/"))
  .toHaveLength(1);
```

- [ ] **Step 2: Run platform test and confirm RED**

Run: `npm test -- --runInBand test/webparts/tss/composition/platformModule.test.ts`

Expected: FAIL because the service factory now requires runtime access.

- [ ] **Step 3: Compose deny-first access**

Memoize `createUnavailableReportRuntimeAccess(currentUser.email)` and pass it into `createReportServices`. Do not translate `adm.access.roles` into REP action permission. Keep other ticket/intake/on-call wiring unchanged.

- [ ] **Step 4: Run platform test and confirm GREEN**

Run the same command.

Expected: PASS; one service bundle per context/access identity, one `/` route, no legacy dashboard dataSource prop.

### Task 7: Run Cross-Lane Acceptance And Hand Off To Lane C

**Files:**
- Modify: `test/features/reporting/pages/ReportDashboardPage.test.ts`
- Verify: all Lane A/B/integration tests.

- [ ] **Step 1: Add integrated acceptance tests**

Cover:

```typescript
- KPI click -> Lane A metric population uses displayedQuery.
- Saved View restore -> draft/applied/displayed query updates after load.
- Workload/Customer export -> count/load receives the same query object.
- Workload failure -> summary/Saved Views/export actions remain mounted.
- Filter change -> open drill-down closes and stale child response is ignored.
- Ticket open -> navigate('/tickets/<id>') with no extra state.
- Denied export -> dataset count and writer are not called.
```

- [ ] **Step 2: Run all reporting and composition tests**

Run: `npm test -- --runInBand test/features/reporting test/webparts/tss/composition/platformModule.test.ts`

Expected: PASS.

- [ ] **Step 3: Run production build**

Run: `npm run build`

Expected: exit code `0`.

- [ ] **Step 4: Run mechanical isolation/safety checks**

Run: `rg -n "operationsDashboardDataSource|Mock.*Report|supportMock" src/features/reporting src/webparts/tss/composition/modules/platformModule.tsx`

Expected: no production REP mock/legacy dashboard binding.

Run: `git diff --check`

Expected: no whitespace errors.

- [ ] **Step 5: Hand off to Lane C**

Provide Lane C the final public bundle types, repository/service instances for contract registration, automated test/build output, and the explicit disabled gates (`report.export` authorization, share mapping, synchronous row limit, PDF/background). Leave changes unstaged.
