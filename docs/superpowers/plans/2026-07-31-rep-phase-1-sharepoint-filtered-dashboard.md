# REP Phase 1 SharePoint Filtered Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the approved SharePoint-backed global filters to the REP Dashboard so Apply reads an exact-query cache and Rebuild alone aggregates source data into `TSS_ReportSummary`.

**Architecture:** Keep `IReportQuery` as the cache identity and introduce a separate option repository/service that reads verified SharePoint master lists and resolves public filter keys to indexed source IDs. Extend the existing Page → ViewModel → Service → Repository flow without adding mock adapters, a second route, or phase-later widgets.

**Tech Stack:** SPFx 1.20.2, React 17, TypeScript 4.7, Fluent UI v8, SharePoint REST through `ListRepository`, Jest/ts-jest, Gulp/SPFx packaging.

> **Execution / acceptance status (2026-08-01):** Completed and accepted for
> delivery under the user's acceptance override. Local evidence and operator
> attestation support delivery; independent tenant/browser checks were waived.
> Any unchecked live-only procedure retained below is historical procedure, not
> independently executed evidence.

## Global Constraints

- Runtime data is SharePoint-only; no REP mock, fixture fallback, or full-list fallback.
- Scope remains exactly `{ all: true }`; UI filter values only narrow that scope.
- Default range is the latest 30 completed calendar days in `Asia/Ho_Chi_Minh`.
- Apply reads `TSS_ReportSummary` only; Rebuild alone reads source facts and writes only `TSS_ReportSummary`.
- Use verified internal names; page size is 500; follow `nextLink`; never use OData `ne` or `$top >= 5000`.
- Preserve the 5,000 Ticket, 25,000 related-row, 60-second and 120-second lease boundaries.
- Keep React 17 and Fluent UI v8; add no dependency; do not edit generated `src/config/EnvConfig.ts` directly.
- Mobile is `<=768px`, tablet is `769–1024px`, desktop is `>=1025px`.
- Do not expose REP-2/REP-3 placeholder widgets.
- Implementation agents do not stage or commit. A commit step is controller-only and runs only while explicit user Git authorization remains in force.
- GitNexus has no index for this repository; use direct source/diff inspection and record this limitation in final review.

---

### Task 1: TicketType Tenant Schema Gate

**BA Trace:** `REP-FR-02`, `REP-FR-06`, approved REP-1 design §5.

**Files:**
- Read: `.docs/knowledge/sharepoint/tss-sharepoint-schema-current.json`
- Read: `.env`
- Read: `.env.staging`
- Create after tenant change: `.superpowers/sdd/2026-07-31-rep-phase-1-sharepoint-filtered-dashboard/task-1-schema-gate.md`

**Interfaces:**
- Consumes: SharePoint list `TSS_Tickets` and the existing inspector workflow.
- Produces: verified field contract `TicketType: Choice, Required, Indexed`, choices `Incident | Service Request`, and proof that legacy rows are backfilled.

- [ ] **Step 1: Record the pre-migration red evidence**

Run:

```powershell
$schema = @(Get-Content -Raw '.docs/knowledge/sharepoint/tss-sharepoint-schema-current.json' | ConvertFrom-Json)
$schema | Where-Object { $_.listTitle -eq 'TSS_Tickets' -and $_.internalName -eq 'TicketType' }
```

Expected: no row, proving implementation must remain blocked.

- [ ] **Step 2: Apply the tenant migration outside application source**

Create `TicketType` as Choice with `Incident` and `Service Request`, initially
not Required but already Indexed. Backfill every existing Ticket with an
approved value, verify no null/out-of-choice row remains, then set Required to
true. Do not make application code create or mutate schema.

- [ ] **Step 3: Refresh and assert the schema snapshot**

Run the existing inspector and then:

```powershell
$schema = @(Get-Content -Raw '.docs/knowledge/sharepoint/tss-sharepoint-schema-current.json' | ConvertFrom-Json)
$field = $schema | Where-Object { $_.listTitle -eq 'TSS_Tickets' -and $_.internalName -eq 'TicketType' }
$field | Select-Object listTitle,internalName,typeAsString,required,indexed
```

Expected: exactly one row with `Choice`, `True`, `True`. Verify Choice values
and legacy row backfill with REST/item evidence because the current inspector
does not serialize Choice values or list items.

- [ ] **Step 4: Write the schema-gate report**

Record exact field metadata, REST/item evidence source, timestamp, operator and
the statement that no application source was changed for migration.

- [ ] **Step 5: Controller-only commit checkpoint**

Do not stage `.docs`. If the refreshed snapshot is ignored/local, record it in
the SDD report only. Continue to Task 2 only after the gate is PASS.

---

### Task 2: Filter Option Contracts And Validation Policy

**BA Trace:** `REP-FR-02`, `REP-BR-01`, `REP-BR-07`, `REP-FL-02`.

**Files:**
- Create: `src/features/reporting/domain/models/ReportFilterOptions.ts`
- Create: `src/features/reporting/services/ReportFilterOptionService.ts`
- Create: `test/features/reporting/services/ReportFilterOptionService.test.ts`
- Modify: `src/features/reporting/index.ts`

**Interfaces:**
- Consumes: `IReportFilter` from `domain/models/ReportQuery.ts`.
- Produces: `IReportFilterOptionSnapshot`, `IResolvedReportFilter`, `IReportFilterOptionRepository`, and `ReportFilterOptionService.resolve()`.

- [ ] **Step 1: Write the failing service tests**

Use this contract in the test:

```typescript
const snapshot: IReportFilterOptionSnapshot = {
  regions: [{ key: "North", label: "Miền Bắc", customerIds: [11] }],
  customers: [{ id: 11, key: "CUS-A", label: "Khách A", regionKey: "North" }],
  projects: [{ id: 21, key: "PRJ-A", label: "Dự án A", customerId: 11 }],
  teams: [{ id: 31, key: "L1", label: "Đội L1" }],
  assignees: [{ id: 41, key: "user@ctin.vn", label: "Nguyễn Văn A", teamIds: [31] }],
  ticketTypes: [{ key: "Incident", label: "Incident" }, { key: "Service Request", label: "Service Request" }],
  severities: [{ id: 51, key: "Critical", label: "Critical" }],
  statuses: [{ key: "Closed", label: "Closed" }],
  slaStatuses: [{ key: "Breached", label: "Breached" }],
};
```

Assert that `resolve()` intersects Region with Customer, Customer with Project,
Team with Assignee, normalizes assignee email, returns indexed numeric IDs, and
throws `REPORT_FILTER_OPTION_INVALID` before source reads for an unknown key.

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services/ReportFilterOptionService.test.ts
```

Expected: FAIL because the model/service files do not exist.

- [ ] **Step 3: Define the exact contracts**

Implement:

```typescript
export interface IReportDimensionOption {
  readonly key: string;
  readonly label: string;
}

export interface IReportFilterOptionSnapshot {
  readonly regions: readonly (IReportDimensionOption & { readonly customerIds: readonly number[] })[];
  readonly customers: readonly (IReportDimensionOption & { readonly id: number; readonly regionKey: string })[];
  readonly projects: readonly (IReportDimensionOption & { readonly id: number; readonly customerId: number })[];
  readonly teams: readonly (IReportDimensionOption & { readonly id: number })[];
  readonly assignees: readonly (IReportDimensionOption & { readonly id: number; readonly teamIds: readonly number[] })[];
  readonly ticketTypes: readonly IReportDimensionOption[];
  readonly severities: readonly (IReportDimensionOption & { readonly id: number })[];
  readonly statuses: readonly IReportDimensionOption[];
  readonly slaStatuses: readonly IReportDimensionOption[];
}

export interface IResolvedReportFilter {
  readonly customerIds: readonly number[];
  readonly projectIds: readonly number[];
  readonly teamIds: readonly number[];
  readonly assigneeIds: readonly number[];
  readonly ticketTypes: readonly string[];
  readonly severityIds: readonly number[];
  readonly statuses: readonly string[];
  readonly slaStatuses: readonly string[];
}

export interface IReportFilterOptionRepository {
  load(signal?: AbortSignal): Promise<IReportFilterOptionSnapshot>;
}
```

- [ ] **Step 4: Implement validation/resolution**

`ReportFilterOptionService.load()` delegates to the repository.
`resolve(filter, snapshot)` performs exact-key membership checks, parent-child
intersection and returns frozen/sorted arrays. It throws only stable codes:
`REPORT_FILTER_OPTION_INVALID` or `REPORT_FILTER_OPTION_SOURCE_INVALID`.

- [ ] **Step 5: Run focused and query regression tests**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services/ReportFilterOptionService.test.ts test/features/reporting/services/ReportQueryService.test.ts
```

Expected: PASS.

- [ ] **Step 6: Controller-only commit checkpoint**

Suggested message: `feat(rep): add filter option contracts`.

---

### Task 3: SharePoint Filter Option Repository

**BA Trace:** `REP-FR-02`, `REP-FR-10`, `REP-BR-01`, `REP-BR-08`.

**Files:**
- Create: `src/features/reporting/config/reportFilterSharePointSchema.ts`
- Create: `src/features/reporting/repositories/ReportFilterOptionRepository.ts`
- Create: `test/features/reporting/repositories/ReportFilterOptionRepository.test.ts`
- Modify: `test/__mocks__/core/repositories/ListRepository.ts`

**Interfaces:**
- Consumes: `ListRepository.getItems`, `getItemsByUrl`, `getFieldChoices` and `IReportFilterOptionRepository`.
- Produces: one verified, deduplicated `IReportFilterOptionSnapshot`; never reads `TSS_Tickets` items for option discovery.

- [ ] **Step 1: Write repository query tests**

Assert exact calls for:

```typescript
expect(getItems).toHaveBeenCalledWith("TSS_Customers", expect.objectContaining({
  select: ["Id", "CustomerCode", "CustomerName", "Region", "IsActive"],
  filter: "IsActive eq 1",
  top: 500,
}), signal);
expect(getFieldChoices).toHaveBeenCalledWith("TSS_Tickets", "TicketType");
expect(getFieldChoices).toHaveBeenCalledWith("TSS_Tickets", "Status");
expect(getFieldChoices).toHaveBeenCalledWith("TSS_TicketSLA", "SlaStatus");
```

Also assert pagination follows every `nextLink`, inactive rows are excluded,
TeamMember Person fields map `Id`, `EMail`, `Title`, duplicate people merge
their `teamIds`, malformed required rows fail closed, and no call uses the
`TSS_Tickets` list through `getItems`.

- [ ] **Step 2: Run the focused test and verify RED**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/repositories/ReportFilterOptionRepository.test.ts
```

Expected: FAIL because the repository is absent.

- [ ] **Step 3: Declare verified list/field constants**

Import existing generated environment exports for Customers, Projects,
SupportTeams, TeamMembers, Severity, Tickets and TicketSLA. Define internal
names exactly as verified: `CustomerCode`, `CustomerName`, `Region`, `IsActive`,
`ProjectCode`, `ProjectName`, `CustomerId`, `Status`, `ServiceStartDate`,
`ServiceEndDate`, `TeamCode`, `TeamName`, `TeamId`, `EmployeeId`,
`SeverityCode`, `Level`, `TicketType`, `SlaStatus`.

- [ ] **Step 4: Implement bounded repository reads and mapping**

Use a private generic page walker with `top: 500` and `nextLink`. Use
half-open service-window checks against an injected `now` for Projects. Map
only active Customers/Teams, preserve stable labels, normalize email lowercase
and sort by label then key. Reject unknown TicketType metadata rather than
silently accepting choices outside `Incident | Service Request`.

- [ ] **Step 5: Run focused tests and TypeScript**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/repositories/ReportFilterOptionRepository.test.ts test/core/repositories/ListRepository.test.ts
npx tsc --noEmit --project tsconfig.json
```

Expected: PASS.

- [ ] **Step 6: Controller-only commit checkpoint**

Suggested message: `feat(rep): load filter options from SharePoint masters`.

---

### Task 4: Indexed Source Filter Query Builder

**BA Trace:** `REP-FR-01`, `REP-FR-02`, `REP-FR-10`, `REP-BR-04`, `REP-BR-08`.

**Files:**
- Create: `src/features/reporting/repositories/ReportSourceFilterQueryBuilder.ts`
- Create: `test/features/reporting/repositories/ReportSourceFilterQueryBuilder.test.ts`
- Modify: `src/features/reporting/domain/models/ReportFacts.ts`
- Modify: `src/features/reporting/config/reportSharePointSchema.ts`
- Modify: `src/features/reporting/repositories/ReportSharePointMapper.ts`
- Modify: `src/features/reporting/repositories/interfaces/IReportRepository.ts`
- Modify: `src/features/reporting/repositories/SharePointReportRepository.ts`
- Modify: `test/features/reporting/repositories/ReportSharePointMapper.test.ts`
- Modify: `test/features/reporting/repositories/SharePointReportRepository.test.ts`

**Interfaces:**
- Consumes: `IResolvedReportFilter` from Task 2.
- Produces: deterministic OData clauses over indexed Ticket/TicketSLA fields and filtered `IReportSourceData`.

- [ ] **Step 1: Write query-builder RED tests**

Assert these exact properties:

```typescript
expect(builder.ticket({
  customerIds: [11], projectIds: [21], teamIds: [31], assigneeIds: [41],
  ticketTypes: ["Incident"], severityIds: [51], statuses: ["Closed"], slaStatuses: [],
}, "2026-08-01T00:00:00.000Z")).toContain("CustomerId eq 11");
expect(clause).toContain("ProjectId eq 21");
expect(clause).toContain("AssignedTeamId eq 31");
expect(clause).toContain("PrimaryAssigneeId eq 41");
expect(clause).toContain("TicketType eq 'Incident'");
expect(clause).toContain("SeverityId eq 51");
expect(clause).toContain("Status eq 'Closed'");
expect(clause).not.toContain(" ne ");
```

Test OR grouping within a dimension, AND grouping across dimensions, numeric ID
validation, OData quote escaping, empty dimensions and deterministic ordering.

- [ ] **Step 2: Write mapper/repository RED tests**

Extend the Ticket fact with:

```typescript
readonly customerId: number;
readonly projectId: number;
readonly assignedTeamId?: number;
readonly ticketType: "Incident" | "Service Request";
readonly primaryAssigneeId?: number;
```

Assert Ticket `$select/$expand` includes verified fields, first pages use
`top: 500`, related page budget is shared, SLA Status applies to the indexed
`TSS_TicketSLA.SlaStatus`, and returned Tickets are intersected with matching
TicketSLA relations when that filter is non-empty.

- [ ] **Step 3: Run focused tests and verify RED**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/repositories/ReportSourceFilterQueryBuilder.test.ts test/features/reporting/repositories/ReportSharePointMapper.test.ts test/features/reporting/repositories/SharePointReportRepository.test.ts
```

Expected: FAIL on missing builder/fact fields/request filter.

- [ ] **Step 4: Implement the builder and request contract**

Add `readonly filter: IResolvedReportFilter` to
`ILoadReportSourceRequest`. Keep query construction outside the repository
class. Builder methods return a complete Ticket clause and optional TicketSLA
clause. They never emit `ne`, unescaped text, invalid numeric IDs or an empty
parenthesized group.

- [ ] **Step 5: Implement mapping and bounded reads**

Add verified Ticket fields `CustomerId`, `ProjectId`, `AssignedTeamId`,
`PrimaryAssignee`, `TicketType`. Preserve the current historical activity/SLA
load and failure semantics. When SLA Status is selected, intersect all returned
fact collections by the matching Ticket IDs before returning; never return a
partial first page after a later-page error.

- [ ] **Step 6: Run focused and regression tests**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/repositories/ReportSourceFilterQueryBuilder.test.ts test/features/reporting/repositories/ReportSharePointMapper.test.ts test/features/reporting/repositories/SharePointReportRepository.test.ts test/features/reporting/domain/ReportStateReconstructor.test.ts test/features/reporting/domain/ReportMetricPolicy.test.ts
npx tsc --noEmit --project tsconfig.json
```

Expected: PASS.

- [ ] **Step 7: Controller-only commit checkpoint**

Suggested message: `feat(rep): apply indexed SharePoint report filters`.

---

### Task 5: Filter-Aware Rebuild And Cache Services

**BA Trace:** `REP-FR-01`, `REP-FR-02`, `REP-BR-02`, `REP-BR-03`, `REP-FL-01/02`.

**Files:**
- Modify: `src/features/reporting/services/ReportRebuildService.ts`
- Modify: `src/features/reporting/services/ReportDashboardService.ts`
- Modify: `src/features/reporting/index.ts`
- Modify: `test/features/reporting/services/ReportRebuildService.test.ts`
- Modify: `test/features/reporting/services/ReportDashboardService.test.ts`
- Modify: `test/features/reporting/index.test.ts`

**Interfaces:**
- Consumes: `ReportFilterOptionService.resolve()` and filter-aware `IReportRepository.loadSourceData()`.
- Produces: cache-only `load(query)` and source-reading `rebuild({ query })` for every validated filter.

- [ ] **Step 1: Replace unsupported-filter tests with RED behavior tests**

Delete expectations that non-empty filters throw `REPORT_FILTER_UNSUPPORTED`.
For each dimension, assert:

```typescript
expect(optionService.resolve).toHaveBeenCalledWith(query.filter, snapshot);
expect(repository.loadSourceData).toHaveBeenCalledWith(expect.objectContaining({
  filter: resolvedFilter,
  fromInclusiveUtc: query.dateRange.fromInclusive,
  toExclusiveUtc: query.dateRange.toExclusive,
}));
```

Add a test proving invalid/outdated options stop before lease acquisition and
source reads. Keep existing future-cutoff, progress, budget, cancel, ETag and
stale-cache tests.

- [ ] **Step 2: Run focused service tests and verify RED**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services/ReportRebuildService.test.ts test/features/reporting/services/ReportDashboardService.test.ts test/features/reporting/index.test.ts
```

Expected: FAIL because rebuild still rejects all filters and composition lacks
the option service.

- [ ] **Step 3: Inject and use the option service**

Before lease acquisition, normalize the public query, load one option snapshot,
resolve the filter and pass the result to `loadSourceData`. Keep the original
public query in `MetricJson`/cache identity. `ReportDashboardService.load()`
continues to call only `findSummary(cacheKey)` and never loads options or
source facts.

- [ ] **Step 4: Preserve safe error and atomic-cache semantics**

Map option-source/validation failures to stable safe outcomes. Once a lease is
acquired, failure still marks the build Failed best-effort and retains the
previous valid envelope. No invalid filter may create or acquire a summary row.

- [ ] **Step 5: Run all reporting service tests**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/services test/features/reporting/domain
npx tsc --noEmit --project tsconfig.json
```

Expected: PASS.

- [ ] **Step 6: Controller-only commit checkpoint**

Suggested message: `feat(rep): rebuild exact filtered report caches`.

---

### Task 6: Draft/Applied Filter ViewModel

**BA Trace:** `REP-FR-02`, `REP-FL-01/02`, `REP-BR-01`, NFR widget isolation.

**Files:**
- Modify: `src/features/reporting/viewmodels/useReportDashboardVM.ts`
- Modify: `test/features/reporting/viewmodels/useReportDashboardVM.test.ts`

**Interfaces:**
- Consumes: `ReportFilterOptionService.load/resolve`, `ReportQueryService.normalize`, dashboard `load`, rebuild `rebuild`.
- Produces: `draftQuery`, `appliedQuery`, option states, `updateDraftFilter`, `apply`, option retries and existing rebuild/cancel actions.

- [ ] **Step 1: Write ViewModel RED tests**

Add tests proving:

```typescript
expect(vm.draftQuery.filter.customerCodes).toEqual(["CUS-A"]);
expect(vm.appliedQuery.filter.customerCodes).toEqual([]);
await vm.apply();
expect(services.dashboard.load).toHaveBeenLastCalledWith(
  expect.objectContaining({ filter: expect.objectContaining({ customerCodes: ["CUS-A"] }) }),
  expect.any(AbortSignal),
);
expect(services.rebuild.rebuild).not.toHaveBeenCalled();
```

Also prove rebuild uses `appliedQuery`, changing Customer removes an invalid
Project draft, changing Team removes an invalid Assignee draft, Apply A cannot
overwrite Apply B, individual option retry preserves other option groups, and
unmount aborts outstanding work.

- [ ] **Step 2: Run the focused test and verify RED**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/viewmodels/useReportDashboardVM.test.ts
```

Expected: FAIL because the current VM exposes one fixed `query` only.

- [ ] **Step 3: Implement state and generation boundaries**

Expose:

```typescript
readonly draftQuery: IReportQuery;
readonly appliedQuery: IReportQuery;
readonly options?: IReportFilterOptionSnapshot;
readonly optionErrors: Readonly<Record<string, string | undefined>>;
readonly isApplying: boolean;
updateDraftFilter(filter: IReportFilter): void;
apply(): Promise<void>;
retryOptions(): Promise<void>;
```

Use refs for applied query, request generation and active controllers. Commit
`appliedQuery` only after normalize/resolve succeeds. Ignore any completion
whose generation is no longer current.

- [ ] **Step 4: Preserve current cache/rebuild behavior**

Retain progress labels, concurrent passive build state, cancellation restore,
stale cache preservation and raw-error sanitization. Replace every rebuild use
of the old fixed query with the current applied-query ref.

- [ ] **Step 5: Run focused and service regression tests**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/viewmodels/useReportDashboardVM.test.ts test/features/reporting/services/ReportDashboardService.test.ts test/features/reporting/services/ReportRebuildService.test.ts
npx tsc --noEmit --project tsconfig.json
```

Expected: PASS.

- [ ] **Step 6: Controller-only commit checkpoint**

Suggested message: `feat(rep): manage draft and applied dashboard filters`.

---

### Task 7: Responsive Fluent UI Filter Panel

**BA Trace:** `REP-FR-01/02`, `REP-SC-01/02`, project responsive/accessibility rules.

**Files:**
- Create: `src/features/reporting/components/ReportFilterPanel.tsx`
- Create: `test/features/reporting/components/ReportFilterPanel.test.ts`
- Modify: `src/features/reporting/pages/ReportDashboardPage.tsx`
- Modify: `src/features/reporting/pages/ReportDashboardPage.module.scss`
- Modify generated-by-build counterpart only through the existing SCSS build flow: `src/features/reporting/pages/ReportDashboardPage.module.scss.ts`
- Modify: `test/features/reporting/pages/ReportDashboardPage.test.ts`

**Interfaces:**
- Consumes: ViewModel draft/applied query, option snapshot/errors and actions.
- Produces: accessible Time, Region, Customer, Project, Team, Assignee, Ticket Type, Severity, Status, SLA Status controls and Apply action.

- [ ] **Step 1: Write component RED tests**

Render the panel and assert exactly ten filter groups including Time, labels and
Fluent controls. Assert Project options shrink with Customer, Assignee options
shrink with Team, invalid range disables Apply, clicking Apply invokes only
`vm.apply`, and no text/slot for SLA Risk, Workload, Customer/Project report or
Saved Views exists.

- [ ] **Step 2: Write responsive RED checkpoints**

Assert stable layout markers/classes:

```typescript
expect(panel.props["data-layout"]).toBe("report-filter-panel");
expect(styles).toContain("@media (max-width: 768px)");
expect(styles).toContain("@media (min-width: 769px) and (max-width: 1024px)");
expect(styles).toContain("@media (min-width: 1025px)");
```

Use the established rendered-browser acceptance for actual 390, 820 and 1440
px overflow checks; source-text assertions do not replace browser evidence.

- [ ] **Step 3: Run component/page tests and verify RED**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/components/ReportFilterPanel.test.ts test/features/reporting/pages/ReportDashboardPage.test.ts
```

Expected: FAIL because the panel is absent.

- [ ] **Step 4: Implement the panel and page composition**

Use Fluent UI v8 `DatePicker`, `Dropdown`, `PrimaryButton`, `DefaultButton`,
`MessageBar` and existing page state primitives. Keep all components as
top-level declarations. Render filter panel before KPI grid, keep existing
build status/action, show cache-missing guidance, and preserve true zero KPI
rendering.

- [ ] **Step 5: Implement three breakpoint layouts**

Desktop uses a multi-column filter grid and five KPI columns. Tablet uses two
filter/KPI columns. Mobile stacks filters, actions and KPI cards in one column
with `min-width: 0`, wrapping labels and no horizontal overflow.

- [ ] **Step 6: Run UI tests and TypeScript**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/components/ReportFilterPanel.test.ts test/features/reporting/pages/ReportDashboardPage.test.ts test/features/reporting/viewmodels/useReportDashboardVM.test.ts
npx tsc --noEmit --project tsconfig.json
```

Expected: PASS.

- [ ] **Step 7: Controller-only commit checkpoint**

Suggested message: `feat(rep): add responsive dashboard filters`.

---

### Task 8: Composition, Regression And Tenant Acceptance

**BA Trace:** `REP-FR-01/02/10`, `REP-FL-01/02`, `REP-SC-01/02`, all REP-1 completion gates.

**Files:**
- Modify: `src/features/reporting/index.ts`
- Modify: `src/webparts/tss/composition/modules/platformModule.tsx`
- Modify: `test/features/reporting/index.test.ts`
- Modify: `test/webparts/tss/composition/platformModule.test.ts`
- Create: `.superpowers/sdd/2026-07-31-rep-phase-1-sharepoint-filtered-dashboard/task-8-acceptance.md`

**Interfaces:**
- Consumes: final reporting bundle and existing `dashboard` route.
- Produces: one SharePoint-backed REP Dashboard composition with no regression to Ticket/Intake/Detail/On-call routes.

- [ ] **Step 1: Write composition RED tests**

Assert one stable reporting bundle contains dashboard, rebuild, query and
filter-option services; the same context reuses it; a changed context rebuilds
it once; route `/` renders the REP page; no `supportMock` or legacy
`operationsDashboardDataSource` import appears on the REP path.

- [ ] **Step 2: Run composition tests and verify RED**

```powershell
npx jest --config jest.config.js --runInBand test/features/reporting/index.test.ts test/webparts/tss/composition/platformModule.test.ts test/webparts/tss/composition/useTssPageModules.test.ts
```

Expected: FAIL until the option repository/service is composed.

- [ ] **Step 3: Implement final composition**

Construct `ReportFilterOptionRepository` from the same SPFx context and inject
it into the reporting services. Preserve memoization and hook order. Keep route
key `dashboard`, path `/`, and every non-REP page binding unchanged.

- [ ] **Step 4: Run complete local verification**

```powershell
npm ci
npm test -- --runInBand
npx tsc --noEmit --project tsconfig.json
npm run build
git diff --check
git status --short
```

Expected: install exit 0; every suite/test passes; TypeScript exit 0; clean
bundle/package with `sharepoint/solution/tss.sppkg`; diff check exit 0.

- [ ] **Step 5: Run tenant/browser acceptance**

Verify:

1. TicketType metadata, choices, Required, Indexed and backfill.
2. Every dropdown uses the approved master list/Choice metadata; browser
   network does not read Ticket items for option discovery.
3. Apply for a never-built filter key reads `TSS_ReportSummary` only and shows
   cache-missing guidance.
4. Rebuild reads bounded source pages and writes only `TSS_ReportSummary`.
5. The same filter reuses the same key; one changed dimension uses a different
   key.
6. Direct source-row comparison matches all ten KPI.
7. Two concurrent rebuilds yield one lease owner.
8. Cancel and forced bounded failure preserve old metrics as stale.
9. At 390, 820 and 1440 px, filter/KPI layouts match the approved breakpoint
   contract and have no horizontal overflow.

- [ ] **Step 6: Request final code review**

Use `superpowers:requesting-code-review`. Reviewer checks spec compliance,
SharePoint limits/index usage, privacy-safe errors, concurrency, architecture,
responsive evidence and Git scope. Resolve every High/Medium finding and rerun
the affected focused suite plus Step 4.

- [ ] **Step 7: Write acceptance evidence and controller-only commit**

Record exact commands/counts, tenant/browser evidence source and residual
risks in `task-8-acceptance.md`. Suggested final message:
`feat(rep): deliver SharePoint filtered dashboard`.

---

## Plan Completion Checklist

- [x] Task 1 tenant schema gate accepted by user override; operator attestation only, not independently live-verified.
- [x] Tasks 2–7 each complete RED → GREEN → focused regression → review.
- [x] Task 8 full suite, TypeScript and clean build/package pass; independent tenant acceptance waived by the user.
- [x] No mock REP path, no phase-later placeholder and no second Dashboard route.
- [x] Only intended files are changed; no secrets or unrelated refactors.

> **Historical live-only procedures:** Any unchecked live-only substeps in the
> task bodies are intentionally retained as historical procedure. They were not
> independently executed and are waived acceptance evidence, rather than
> retroactively marked as live PASS.
