# REP Lane C — Phase 4 Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebaseline REP-4 around the existing real-SharePoint runtime and prove adapter readiness, bounded queries, security, cross-report consistency, performance, and unique-route cutover.

**Architecture:** Lane C starts with new contract/evidence tests and read-only audits while Lane A/B develop. After their lane gates, the same test harness runs against summary, detail, Saved View and export adapters. Production changes are limited to a concrete failing contract; route cutover is verification because `platformModule.tsx` already composes `ReportDashboardPage` at `/`.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, SharePoint REST, Jest 29, existing SPFx production build, browser/tenant acceptance for responsive and response-time evidence.

## Global Constraints

- REP-0/1 already own initial real SharePoint read/cache and the production Dashboard binding.
- Lane C must not duplicate Lane A/B repositories, calculations, Saved View services, or export writers.
- Before Lane A/B integration, Lane C may create tests/helpers/evidence files only; it must not edit their production files.
- No unsupported internal field, action code, Data Scope mapping, formula, ratio, export schema, PDF path, background job, or SharedScope encoding may be invented.
- Unknown authorization mappings deny before repository access.
- Query evidence requires indexed narrowing, minimum select, shallow expand, deterministic order, page size below `5000`, no OData `ne`, and no large-list `getAllItems`.
- Raw SharePoint error bodies, scope clauses and tenant values never appear in UI output.
- The existing unique Dashboard path `/` remains unchanged; no mock fallback or second route is added.
- Preserve all worktree changes. Do not stage, commit, push, merge, rebase, delete legacy code, or create a PR.
- Design authority: `docs/superpowers/specs/2026-08-01-rep-2-3-4-three-lane-delivery-design.md` and REP SRS `REP-FR-10`/`REP-BR-01`–`REP-BR-09`.

---

## File Structure

```text
test/features/reporting/contracts/
├── helpers/
│   ├── reportContractFixtures.ts
│   ├── reportQueryEvidence.ts
│   └── runReportRepositoryContract.ts
├── ReportAdapterReadiness.contract.test.ts
├── ReportQueryPerformance.contract.test.ts
├── ReportSecurity.contract.test.ts
├── ReportConsistency.contract.test.ts
└── ReportCutover.contract.test.ts

docs/superpowers/evidence/
└── 2026-08-01-rep-phase-4-verification.md
```

Production code changes are not pre-authorized by this plan. A contract failure must identify an exact Lane A/B/integration task and return there for a test-first fix.

### Task 1: Rebaseline REP-4 And Create Stable Contract Fixtures

**Files:**
- Modify: `docs/superpowers/specs/2026-07-30-rep-phase-4-integration-cutover-design.md`
- Create: `test/features/reporting/contracts/helpers/reportContractFixtures.ts`
- Create: `test/features/reporting/contracts/helpers/runReportRepositoryContract.ts`
- Test: `test/features/reporting/contracts/ReportAdapterReadiness.contract.test.ts`

**Interfaces:**
- Consumes: completed REP-0/1 public types and Lane A/B public ports after their lane gates.
- Produces: reusable normalized query, option snapshot, SharePoint rows, access fixtures, and repository contract runner.

- [ ] **Step 1: Rebaseline the REP-4 spec**

Write these current facts into the spec:

```markdown
- `platformModule.tsx` already binds `ReportDashboardPage` at `/`.
- `SharePointReportRepository` and REP-1 filters already use real SharePoint.
- REP-4A verifies the summary/detail/Saved View/export adapters.
- REP-4B proves query bounds and response-time evidence.
- REP-4C proves denial and cross-report identities.
- REP-4D verifies the unique production binding; it does not create another cutover.
```

- [ ] **Step 2: Write the failing adapter contract**

```typescript
export const runReportRepositoryContract = (
  name: string,
  probe: (signal: AbortSignal) => Promise<unknown>,
): void => {
  describe(name, () => {
    it("propagates AbortSignal and rejects partial invalid rows", async () => {
      const controller = new AbortController();
      controller.abort();
      await expect(probe(controller.signal)).rejects.toMatchObject({
        name: "AbortError",
      });
    });
  });
};
```

Each suite supplies an adapter-specific callback such as
`signal => repository.findSummary(cacheKey, signal)` or `signal =>
repository.listVisible(access, signal)`. The helper does not become production
code.

- [ ] **Step 3: Run the contract test and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/contracts/ReportAdapterReadiness.contract.test.ts`

Expected: FAIL until fixture/helper modules and current adapter cases are registered.

- [ ] **Step 4: Implement deterministic fixtures**

Create one normalized query through `ReportQueryService`, one full filter-option snapshot, valid/malformed summary rows, detail rows, Saved View rows, export datasets and a test access object. Freeze every fixture. Do not include production tenant data.

- [ ] **Step 5: Register current REP-0/1 adapters**

Run the applicable contract against `SharePointReportRepository`, `ReportFilterOptionRepository`, `ReportSummarySerializer`, and `ReportCacheRecordInterpreter`. Register Lane A/B adapters only after their factories compile.

- [ ] **Step 6: Run the contract test and confirm GREEN for available adapters**

Run: `npm test -- --runInBand test/features/reporting/contracts/ReportAdapterReadiness.contract.test.ts`

Expected: PASS; no raw SharePoint body appears in thrown public error messages.

### Task 2: Add Query Evidence Capture And REP-4B Static Contracts

**Files:**
- Create: `test/features/reporting/contracts/helpers/reportQueryEvidence.ts`
- Create: `test/features/reporting/contracts/ReportQueryPerformance.contract.test.ts`

**Interfaces:**
- Consumes: spies on `getItems/getItemsByUrl/getAllItems` from summary, detail and Saved View repositories.
- Produces: deterministic assertions for select/expand/filter/order/top and continuation behavior.

- [ ] **Step 1: Write failing evidence tests**

```typescript
it.each(queryCases)("$name stays bounded and scoped", async ({ execute, repository, requiresOrder }) => {
  const evidence = captureReportQueryEvidence(repository);
  await execute(repository);
  expect(evidence.getAllItems).toHaveBeenCalledTimes(0);
  evidence.pages.forEach((page) => {
    expect(page.top).toBeLessThan(5000);
    expect(page.filter).not.toContain(" ne ");
    expect(page.select.length).toBeGreaterThan(0);
    if (requiresOrder) expect(page.orderBy.length).toBeGreaterThan(0);
  });
});
```

Required cases are Dashboard summary/source, filter options, drill-down, SLA Risk, Workload, Customer/Project, SLA Timeline and Saved Views. Export count/data is registered after the integration dataset adapter exists.

- [ ] **Step 2: Run the performance contract and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/contracts/ReportQueryPerformance.contract.test.ts`

Expected: FAIL because evidence helper/cases do not exist.

- [ ] **Step 3: Implement evidence capture**

Capture every first-page query and continuation URL without decoding tokens.
Each `queryCases` entry declares `requiresOrder`; collection reads set it to
`true`, while unique-key reads such as `findSummary(top: 1)` set it to `false`.
Fail when select is empty, expand depth exceeds one lookup, top is absent/out
of range, required deterministic order is absent, or a continuation URL
repeats.

- [ ] **Step 4: Add exact query-family cases**

Use Lane A/B repository public methods and checked-in fixtures. For a query family blocked by an unverified source field, assert the typed `*_SOURCE_UNAVAILABLE` error occurs before `getItems` rather than fabricating a query.

- [ ] **Step 5: Run performance contract and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/contracts/ReportQueryPerformance.contract.test.ts`

Expected: PASS; no full-scan path and every page size is below `5000`.

### Task 3: Prove Denied Paths And Current-Scope Restore

**Files:**
- Create: `test/features/reporting/contracts/ReportSecurity.contract.test.ts`

**Interfaces:**
- Consumes: Lane B access/service contract, export authorization callback, normalized queries, and repository spies.
- Produces: leakage/denial evidence for Dashboard/report/Saved View/export operations supported by the current `{ all: true }` baseline.

- [ ] **Step 1: Write denial tests**

```typescript
it("stops export before count when report.export is denied", async () => {
  assertExportAllowed.mockRejectedValue(new Error("FORBIDDEN"));
  await expect(exportService.prepare(exportRequest)).rejects.toThrow("FORBIDDEN");
  expect(dataset.count).not.toHaveBeenCalled();
  expect(dataset.load).not.toHaveBeenCalled();
});

it("never restores stored scope from FilterJson", () => {
  const injected = JSON.stringify({ schemaVersion: 1, dateRange, filter, scope: { all: true } });
  expect(() => savedViewService.restore({ ...view, filterJson: injected }, options))
    .toThrow("INVALID_SAVED_VIEW");
});
```

- [ ] **Step 2: Run the security contract and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/contracts/ReportSecurity.contract.test.ts`

Expected: FAIL until all Lane B/integration denial seams are registered.

- [ ] **Step 3: Add positive and negative cases**

Cover invalid filter option, forged project/assignee narrowing, non-owner Saved View update, denied share, unknown SharedScope, denied export, malformed continuation, and Ticket detail identity-only navigation. The current project contract has only `{ all: true }`; do not claim Region/Team/Project/Customer/Own/Assigned/Participating support until ADM provides and REP implements those types.

- [ ] **Step 4: Run the security contract and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/contracts/ReportSecurity.contract.test.ts`

Expected: PASS; denied operations show zero protected repository/file-writer calls.

### Task 4: Prove Summary/Drill-down/Export Consistency

**Files:**
- Create: `test/features/reporting/contracts/ReportConsistency.contract.test.ts`

**Interfaces:**
- Consumes: integrated summary service, Lane A detail service, Lane B export dataset adapter and Saved View serializer.
- Produces: end-to-end identity evidence for the same query object.

- [ ] **Step 1: Write failing consistency identities**

```typescript
it.each(["new", "open", "inProgress", "waiting", "resolved", "closed", "critical", "unassigned", "atRisk", "breached"] as const)(
  "%s KPI equals complete fixture drill-down", async (metric) => {
    const summary = await dashboard.load(query);
    const pages = await readFixturePages(drilldown, query, { kind: "Metric", metric });
    expect(pages.flatMap((page) => page.rows)).toHaveLength(summary.metrics[metric]);
  },
);

it("export count equals artifact dataset rows", async () => {
  const prepared = await exportService.prepare(request);
  if (prepared.kind !== "confirm") throw new Error("EXPECTED_EXPORT_CONFIRM");
  const result = await exportService.export(prepared.request);
  expect(result.rowCount).toBe(exportDataset.rows.length);
});
```

- [ ] **Step 2: Run consistency contract and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/contracts/ReportConsistency.contract.test.ts`

Expected: FAIL until Lane A/B and integration dataset adapter are available.

- [ ] **Step 3: Add Saved View and history identities**

Assert restore equals stored sanitized intent plus current query scope; SLA timeline uses stored event instants; changing a current SLA Definition fixture does not change historical rows; missing SLA is NotConfigured; missing Worklog duration remains unavailable.

- [ ] **Step 4: Run consistency contract and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/contracts/ReportConsistency.contract.test.ts`

Expected: PASS for supported metrics/projections. Metrics explicitly unavailable because of a source/BA gate must produce their typed unavailable state in both report and export, not unequal numeric values.

### Task 5: Verify Failure Isolation And Responsive State Contracts

**Files:**
- Modify: `test/features/reporting/pages/ReportDashboardPage.test.ts`
- Modify: `test/features/reporting/components/ReportPhase2Panel.test.ts`
- Modify: `test/features/reporting/components/ReportPhase3Actions.test.ts`

**Interfaces:**
- Consumes: integrated view composition after the integration-owner Gate 2 merge.
- Produces: proof that one widget failure does not remove other regions and all breakpoint structures remain accessible.

- [ ] **Step 1: Add failing local-failure tests**

```typescript
it("keeps summary, Saved Views and export visible when Workload fails", () => {
  const renderer = renderIntegratedDashboard({ workload: { kind: "error", message: "QUERY_FAILED" } });
  expect(renderer.root.findByProps({ "data-report-region": "summary" })).toBeDefined();
  expect(renderer.root.findByProps({ "data-report-region": "saved-views" })).toBeDefined();
  expect(renderer.root.findByProps({ "data-report-action": "export" })).toBeDefined();
});
```

- [ ] **Step 2: Run page/component tests and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/pages/ReportDashboardPage.test.ts test/features/reporting/components/ReportPhase2Panel.test.ts test/features/reporting/components/ReportPhase3Actions.test.ts`

Expected: FAIL until integrated regions expose the agreed test hooks.

- [ ] **Step 3: Add breakpoint and accessibility assertions**

At Fluent UI small/medium/large responsive modes, assert tables/cards/actions match the approved layout, action buttons have accessible names, focusable controls remain in DOM order, and error messages never contain stack traces, URLs, list titles or raw field names.

- [ ] **Step 4: Run tests and confirm GREEN**

Run the same command.

Expected: PASS.

### Task 6: Verify Existing Production Cutover And Unique Route

**Files:**
- Create: `test/features/reporting/contracts/ReportCutover.contract.test.ts`
- Modify: `test/webparts/tss/composition/platformModule.test.ts`

**Interfaces:**
- Consumes: `PLATFORM_ROUTE_MODULE`, `usePlatformPageModule`, integrated `createReportServices`.
- Produces: REP-4D evidence; no production code change is expected.

- [ ] **Step 1: Write cutover assertions**

```typescript
it("has one dashboard path and one real reporting page binding", () => {
  expect(PLATFORM_ROUTE_MODULE.routes.filter((route) => route.path === "/"))
    .toHaveLength(1);
  expect((module.pages.dashboard as React.ReactElement).type).toBe(ReportDashboardPage);
  expect((module.pages.dashboard as React.ReactElement).props.dataSource).toBeUndefined();
});
```

Also inspect the integrated service bundle and assert no constructor/class name contains `Mock` and no production import originates in `src/features/supportMock` or `src/features/operationsDashboard`.

- [ ] **Step 2: Run cutover tests**

Run: `npm test -- --runInBand test/features/reporting/contracts/ReportCutover.contract.test.ts test/webparts/tss/composition/platformModule.test.ts`

Expected: PASS. If it fails because the route is not unique or mock-backed, return the failure to the integration plan; do not add a second route or silent fallback.

- [ ] **Step 3: Confirm legacy code remains unmodified**

Run: `git diff --name-only -- src/features/operationsDashboard src/features/supportMock src/features/supportRuntime/modules/useMockPlatformRuntime.ts`

Expected: no Lane C deletion or modification.

### Task 7: Capture Production-like Performance And Tenant Evidence

**Files:**
- Create: `docs/superpowers/evidence/2026-08-01-rep-phase-4-verification.md`

- [ ] **Step 1: Run complete automated verification**

Run: `npm test -- --runInBand test/features/reporting test/webparts/tss/composition/platformModule.test.ts`

Expected: PASS.

Run: `npm run build`

Expected: exit code `0`.

- [ ] **Step 2: Exercise the default tenant Dashboard**

Using the approved signed-in tenant test session, record the start/end of initial default-query load and confirm completion within the BA target of 5 seconds in the production-like environment. Capture sanitized timing, row-count range, filter used, and whether the result came from ready cache or a rebuild. Do not paste tenant rows, emails, URLs with tokens, or raw response bodies.

- [ ] **Step 3: Exercise responsive checkpoints**

Verify `390x844`, `820x1180`, and `1440x900` for summary, drill-down, SLA Risk, Workload, Customer/Project, timeline, Saved Views and export confirmation. Record pass/fail per region, keyboard reachability and horizontal-overflow result.

- [ ] **Step 4: Write the evidence document**

Use exactly these sections:

```markdown
# REP Phase 4 Verification Evidence
## Automated Commands
## Adapter Readiness
## Query And Pagination
## Security And Consistency
## Production-like Timing
## Responsive And Accessibility
## Cutover
## Remaining Disabled Gates
```

List only observed results. Disabled gates must name the typed unavailable/denied behavior that remains active.

### Task 8: Lane C Completion Gate

- [ ] **Step 1: Run placeholder and diff checks**

Run: `rg -n "TBD|TODO|FIXME|PLACEHOLDER" docs/superpowers/evidence/2026-08-01-rep-phase-4-verification.md test/features/reporting/contracts`

Expected: no matches.

Run: `git diff --check`

Expected: no whitespace errors.

- [ ] **Step 2: Confirm all four REP-4 gates**

4A requires all available adapters registered and passing. 4B requires bounded query evidence and recorded production-like timing. 4C requires security/consistency suites passing. 4D requires one real Dashboard route and no runtime mock dependency.

- [ ] **Step 3: Record the handoff**

Report automated commands, tenant evidence path, disabled gates, and any feature task returned for a concrete test-first fix. Leave all changes unstaged.
