# REP Initial Load Performance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make REP useful on entry by deferring Customer/Project and SLA Timeline reads, and prevent Customer/Project drilldowns from hydrating every candidate ticket.

**Architecture:** The two deferred report view models remain idle until the user presses their section's Vietnamese load action; changing the normalized query resets them to idle and aborts active work. Source-ticket facts gain the expanded customer/project codes, allowing `ReportDetailReadService` to choose the full matching ID set before applying pagination and hydrating only the current page.

**Tech Stack:** TypeScript 4.7, React 17, Fluent UI v8, SPFx ListRepository/OData, Jest with `react-test-renderer`.

---

## File Structure

- Modify: `src/features/reporting/domain/models/ReportFacts.ts` - add immutable source code dimensions needed for Customer/Project drilldown selection.
- Modify: `src/features/reporting/repositories/ReportSharePointMapper.ts` - map expanded Customer and Project codes.
- Modify: `src/features/reporting/repositories/SharePointReportRepository.ts` - select the two lookup subfields from `TSS_Tickets`.
- Modify: `src/features/reporting/services/ReportDetailReadService.ts` - select Customer/Project population IDs from source facts before detail hydration.
- Modify: `src/features/reporting/viewmodels/useReportCustomerProjectVM.ts` - make Customer/Project loading user initiated and reset safely when the query changes.
- Modify: `src/features/reporting/viewmodels/useReportSlaTimelineVM.ts` - make SLA Timeline loading user initiated and reset safely when the query changes.
- Modify: `src/features/reporting/components/phase2/ReportCustomerProjectReport.tsx` - provide a visible, named load action in its idle state.
- Modify: `src/features/reporting/components/phase2/ReportSlaTimelineReport.tsx` - provide a visible, named load action in its idle state.
- Modify: `src/features/reporting/components/phase2/ReportPhase2Panel.tsx` - wire each section action to its deferred ViewModel.
- Modify: `test/features/reporting/repositories/ReportSharePointMapper.test.ts` - cover source code mapping and validation.
- Modify: `test/features/reporting/repositories/SharePointReportRepository.test.ts` - assert OData lookup `$select`/`$expand` projection.
- Modify: `test/features/reporting/services/ReportDetailReadService.test.ts` - cover pre-hydration Customer/Project selection and paging.
- Modify: `test/features/reporting/viewmodels/useReportCustomerProjectVM.test.ts` - cover idle mount, explicit load, reset/abort.
- Modify: `test/features/reporting/viewmodels/useReportSlaTimelineVM.test.ts` - cover idle mount, explicit load, reset/abort.
- Modify: `test/features/reporting/components/ReportPhase2Panel.test.ts` - prove deferred sections do not request data on entry and load only on intent.
- Modify: `test/features/reporting/components/ReportCustomerProjectReport.test.ts` - assert idle load action is visible and callable.
- Modify: `test/features/reporting/components/ReportSlaTimelineReport.test.ts` - assert idle load action is visible and callable.

### Task 1: Project Customer And Project Codes Into Source Facts

**Files:**
- Modify: `test/features/reporting/repositories/ReportSharePointMapper.test.ts`
- Modify: `test/features/reporting/repositories/SharePointReportRepository.test.ts`
- Modify: `src/features/reporting/domain/models/ReportFacts.ts`
- Modify: `src/features/reporting/repositories/ReportSharePointMapper.ts`
- Modify: `src/features/reporting/repositories/SharePointReportRepository.ts`

- [ ] **Step 1: Write failing mapper and repository query tests.**

  Extend the reusable Ticket fixture so it returns expanded lookup values and make the expected source request require both code fields:

  ```ts
  const ticketRow = (id: number) => ({
    Id: id,
    TicketCode: `TKT-${id}`,
    CustomerId: { Id: 11, CustomerCode: "CUS-A" },
    ProjectId: { Id: 21, ProjectCode: "PRJ-A" },
    // Keep all existing Ticket fixture fields unchanged.
  });

  expect(mapped).toEqual(expect.objectContaining({
    customerId: 11,
    customerCode: "CUS-A",
    projectId: 21,
    projectCode: "PRJ-A",
  }));

  expect(options.select).toEqual(expect.arrayContaining([
    "CustomerId/Id", "CustomerId/CustomerCode",
    "ProjectId/Id", "ProjectId/ProjectCode",
  ]));
  expect(options.expand).toEqual(expect.arrayContaining(["CustomerId", "ProjectId"]));
  ```

- [ ] **Step 2: Run the two focused tests to verify the new expectations fail.**

  Run:

  ```powershell
  .\node_modules\.bin\jest test/features/reporting/repositories/ReportSharePointMapper.test.ts test/features/reporting/repositories/SharePointReportRepository.test.ts --runInBand
  ```

  Expected: FAIL because `IReportTicketFact` and `mapTicket` do not yet expose `customerCode` and `projectCode`, and the source query omits their lookup subfields.

- [ ] **Step 3: Add the fields, OData projection, and source mapping.**

  Add required code dimensions beside their existing IDs:

  ```ts
  export interface IReportTicketFact {
    readonly customerId: number;
    readonly customerCode: string;
    readonly projectId: number;
    readonly projectCode: string;
    // Preserve the remaining existing fields.
  }
  ```

  In `ReportSharePointMapper.mapTicket`, read Customer and Project codes from
  expanded lookups when available while retaining the existing numeric-ID
  fallback for mapper consumers:

  ```ts
  const customer = this.isRecord(row.CustomerId) ? row.CustomerId : undefined;
  const project = this.isRecord(row.ProjectId) ? row.ProjectId : undefined;

  customerId: this.requiredLookupId(row, "CustomerId", "TSS_Tickets"),
  customerCode: customer ? this.optionalString(customer.CustomerCode) : undefined,
  projectId: this.requiredLookupId(row, "ProjectId", "TSS_Tickets"),
  projectCode: project ? this.optionalString(project.ProjectCode) : undefined,
  ```

  Add `${REPORT_TICKET_FIELDS.customer}/CustomerCode` and `${REPORT_TICKET_FIELDS.project}/ProjectCode` to `TICKET_SELECT`. Keep `CustomerId` and `ProjectId` in `expand`; do not change SharePoint list names, page size, or filters.

- [ ] **Step 4: Run the focused tests to verify the projection and mapping pass.**

  Run:

  ```powershell
  .\node_modules\.bin\jest test/features/reporting/repositories/ReportSharePointMapper.test.ts test/features/reporting/repositories/SharePointReportRepository.test.ts --runInBand
  ```

  Expected: PASS.

- [ ] **Step 5: Verify source-contract compatibility.**

  Update any report-source fixtures in the focused tests to include the two required fields. Confirm every lookup read still has explicit subproperties in `$select` and the matching field in `$expand`.

### Task 2: Filter Customer/Project Drilldowns Before Hydrating Details

**Files:**
- Modify: `test/features/reporting/services/ReportDetailReadService.test.ts`
- Modify: `src/features/reporting/services/ReportDetailReadService.ts`

- [ ] **Step 1: Write a failing page-only hydration test.**

  Build a source with three code-matched tickets and one non-matching ticket, request page size two, and assert that the repository receives only the first page IDs:

  ```ts
  const loadTicketRows = jest.fn().mockResolvedValue({
    value: [
      { ticketId: 1, ticketCode: "TKT-1", status: "Assigned", severityCode: "Major", customerCode: "CUS-A", projectCode: "PRJ-A" },
      { ticketId: 2, ticketCode: "TKT-2", status: "Assigned", severityCode: "Major", customerCode: "CUS-A", projectCode: "PRJ-A" },
    ],
    quarantineEvidence: emptyQuarantineEvidence(),
  });

  const result = await service.loadDrilldown({
    query,
    resolvedFilter,
    population: { kind: "CustomerProject", customerCode: "CUS-A", projectCode: "PRJ-A" },
    page: { pageSize: 2 },
  });

  expect(loadTicketRows).toHaveBeenCalledWith([1, 2], expect.anything(), undefined, "rep.drilldown");
  expect(result.totalItems).toBe(3);
  expect(result.nextLink).toEqual(expect.any(String));
  ```

- [ ] **Step 2: Run the service test to verify it fails.**

  Run:

  ```powershell
  .\node_modules\.bin\jest test/features/reporting/services/ReportDetailReadService.test.ts --runInBand
  ```

  Expected: FAIL because Customer/Project currently hydrates all candidate IDs and filters detail rows after hydration.

- [ ] **Step 3: Select Customer/Project IDs from `IReportTicketFact`.**

  Replace the Customer/Project branch in `selectPopulationIds` with source-fact matching:

  ```ts
  if (population.kind === "CustomerProject") {
    return source.tickets
      .filter((ticket) =>
        (population.customerCode === undefined || ticket.customerCode === population.customerCode) &&
        (population.projectCode === undefined || ticket.projectCode === population.projectCode))
      .map((ticket) => ticket.id)
      .sort((left, right) => left - right);
  }
  ```

  Use one pagination rule for every population:

  ```ts
  const requestedIds = ids.slice(offset, offset + page.pageSize);
  const total = ids.filter((id) => !quality.excludedTicketIds.has(id)).length;
  const result = validRows;
  const nextOffset = offset + result.length;
  const nextLink = nextOffset < total
    ? this.continuationPolicy.create(key, population, nextOffset)
    : undefined;
  ```

  Remove `matchesCustomerProject` and the full-population Customer/Project hydration branch. Keep quality exclusion handling before the final total/continuation calculation.

- [ ] **Step 4: Run the service test to verify the new paging behavior passes.**

  Run:

  ```powershell
  .\node_modules\.bin\jest test/features/reporting/services/ReportDetailReadService.test.ts --runInBand
  ```

  Expected: PASS, including the existing trace and quarantine assertions.

- [ ] **Step 5: Verify continuation and source-quality cases.**

  Add/retain a second-page assertion using the returned continuation token and a quarantined detail row assertion. Verify no page returns a ticket outside its pre-filtered Customer/Project population.

### Task 3: Make Customer/Project And SLA Timeline Loading Explicit

**Files:**
- Modify: `test/features/reporting/viewmodels/useReportCustomerProjectVM.test.ts`
- Modify: `test/features/reporting/viewmodels/useReportSlaTimelineVM.test.ts`
- Modify: `src/features/reporting/viewmodels/useReportCustomerProjectVM.ts`
- Modify: `src/features/reporting/viewmodels/useReportSlaTimelineVM.ts`

- [ ] **Step 1: Replace automatic-load expectations with deferred-load tests.**

  For each ViewModel, assert three lifecycle rules:

  ```ts
  const hook = await renderHook(useReportCustomerProjectVM, { service, query, options });
  expect(service.load).not.toHaveBeenCalled();
  expect(hook.getResult().state).toEqual({ kind: "idle" });

  await act(async () => { await hook.getResult().load(); });
  expect(service.load).toHaveBeenCalledTimes(1);

  await act(async () => {
    await hook.rerender({ service, query: changedQuery, options });
  });
  expect(hook.getResult().state).toEqual({ kind: "idle" });
  ```

  Repeat with `useReportSlaTimelineVM`; retain assertions that an active signal is aborted on query change and unmount.

- [ ] **Step 2: Run the two ViewModel tests to verify they fail.**

  Run:

  ```powershell
  .\node_modules\.bin\jest test/features/reporting/viewmodels/useReportCustomerProjectVM.test.ts test/features/reporting/viewmodels/useReportSlaTimelineVM.test.ts --runInBand
  ```

  Expected: FAIL because both hooks currently invoke `load()` from `useLayoutEffect`.

- [ ] **Step 3: Reset context on a normalized query change without auto-loading.**

  In each hook, keep `load` and `retry: load`, but replace the automatic call with a reset effect keyed by the normalized query:

  ```ts
  const queryKey = JSON.stringify(new ReportQueryService().normalize(query));

  React.useLayoutEffect(() => {
    generation.current += 1;
    controller.current?.abort();
    controller.current = undefined;
    setState({ kind: "idle" });
    return () => {
      generation.current += 1;
      controller.current?.abort();
      controller.current = undefined;
    };
  }, [queryKey]);
  ```

  Ensure the `load` callback reads the current `service`, `query`, and `options`, passes its new signal to the service, and does not publish a stale or aborted result. Do not move authorization, RBAC, or SharePoint concerns into either hook.

- [ ] **Step 4: Run the ViewModel tests to verify they pass.**

  Run:

  ```powershell
  .\node_modules\.bin\jest test/features/reporting/viewmodels/useReportCustomerProjectVM.test.ts test/features/reporting/viewmodels/useReportSlaTimelineVM.test.ts --runInBand
  ```

  Expected: PASS.

- [ ] **Step 5: Verify retry semantics.**

  Confirm `retry` calls `load` after an explicit request has failed, while a brand-new or reset query remains `idle` and produces no network request until the user loads it.

### Task 4: Expose Accessible Vietnamese Deferred-Load Actions In The Two Sections

**Files:**
- Modify: `test/features/reporting/components/ReportCustomerProjectReport.test.ts`
- Modify: `test/features/reporting/components/ReportSlaTimelineReport.test.ts`
- Modify: `test/features/reporting/components/ReportPhase2Panel.test.ts`
- Modify: `src/features/reporting/components/phase2/ReportCustomerProjectReport.tsx`
- Modify: `src/features/reporting/components/phase2/ReportSlaTimelineReport.tsx`
- Modify: `src/features/reporting/components/phase2/ReportPhase2Panel.tsx`

- [ ] **Step 1: Write failing component tests for initial inactivity and an explicit action.**

  Add an `idle` render test for each report component and a panel integration assertion:

  ```ts
  const onLoad = jest.fn();
  const renderer = create(React.createElement(ReportCustomerProjectReport, {
    state: { kind: "idle" }, layoutMode: "desktop", onLoad, onRetry: jest.fn(),
  }));

  expect(textContent(renderer.toJSON())).toContain("Chưa tải dữ liệu.");
  act(() => { renderer.root.findByProps({ text: "Tải báo cáo" }).props.onClick(); });
  expect(onLoad).toHaveBeenCalledTimes(1);

  expect(services.customerProject.load).not.toHaveBeenCalled();
  expect(services.slaTimeline.load).not.toHaveBeenCalled();
  ```

  In the panel test, invoke `ReportCustomerProjectReport.props.onLoad()` and `ReportSlaTimelineReport.props.onLoad()`, then assert exactly one corresponding service request per action.

- [ ] **Step 2: Run the three component tests to verify they fail.**

  Run:

  ```powershell
  .\node_modules\.bin\jest test/features/reporting/components/ReportCustomerProjectReport.test.ts test/features/reporting/components/ReportSlaTimelineReport.test.ts test/features/reporting/components/ReportPhase2Panel.test.ts --runInBand
  ```

  Expected: FAIL because idle reports have no load action and the panel still auto-loads both services.

- [ ] **Step 3: Add the action prop and wire it to the ViewModels.**

  Extend the report component contracts with `onLoad(): void`. Render a visible Fluent `DefaultButton` only in `idle`, alongside the existing Vietnamese idle message:

  ```tsx
  if (state.kind === "idle") {
    return (
      <MessageBar actions={<DefaultButton className={styles.workloadAction} onClick={onLoad} text="Tải báo cáo" />}>
        Chưa tải dữ liệu.
      </MessageBar>
    );
  }
  ```

  Keep `empty`, `loading`, and `error` branches unchanged except for the new explicit `idle` branch. In `ReportPhase2Panel`, pass the ViewModel action without constructing services in UI:

  ```tsx
  <ReportCustomerProjectReport
    onLoad={() => { void customerProject.load(); }}
    onRetry={() => { void customerProject.retry(); }}
    state={customerProject.state}
    // Preserve existing props.
  />
  ```

  Apply the same pattern to `ReportSlaTimelineReport` and `slaTimeline.load`. Keep sections mounted, preserve RBAC guards, and retain all three responsive layout checkpoints.

- [ ] **Step 4: Run the component tests to verify they pass.**

  Run:

  ```powershell
  .\node_modules\.bin\jest test/features/reporting/components/ReportCustomerProjectReport.test.ts test/features/reporting/components/ReportSlaTimelineReport.test.ts test/features/reporting/components/ReportPhase2Panel.test.ts --runInBand
  ```

  Expected: PASS.

- [ ] **Step 5: Verify layout and accessibility behavior.**

  Run the existing mobile/tablet/desktop panel tests. Confirm the action has visible Vietnamese text, is keyboard focusable, and no forbidden section can call its service.

### Task 5: Run The Focused REP Regression Suite And Measure The Result

**Files:**
- Modify: no production files beyond Tasks 1-4
- Test: `test/features/reporting/repositories/ReportSharePointMapper.test.ts`
- Test: `test/features/reporting/repositories/SharePointReportRepository.test.ts`
- Test: `test/features/reporting/services/ReportDetailReadService.test.ts`
- Test: `test/features/reporting/viewmodels/useReportCustomerProjectVM.test.ts`
- Test: `test/features/reporting/viewmodels/useReportSlaTimelineVM.test.ts`
- Test: `test/features/reporting/components/ReportCustomerProjectReport.test.ts`
- Test: `test/features/reporting/components/ReportSlaTimelineReport.test.ts`
- Test: `test/features/reporting/components/ReportPhase2Panel.test.ts`

- [ ] **Step 1: Run the focused regression suite.**

  Run:

  ```powershell
  .\node_modules\.bin\jest test/features/reporting/repositories/ReportSharePointMapper.test.ts test/features/reporting/repositories/SharePointReportRepository.test.ts test/features/reporting/services/ReportDetailReadService.test.ts test/features/reporting/viewmodels/useReportCustomerProjectVM.test.ts test/features/reporting/viewmodels/useReportSlaTimelineVM.test.ts test/features/reporting/components/ReportCustomerProjectReport.test.ts test/features/reporting/components/ReportSlaTimelineReport.test.ts test/features/reporting/components/ReportPhase2Panel.test.ts --runInBand
  ```

  Expected: PASS.

- [ ] **Step 2: Manually verify representative report behavior.**

  Open REP with a large date range at 768px, 1024px, and 1025px. Confirm KPI, Workload, and SLA Risk retain current loading behavior; Customer/Project and SLA Timeline stay idle until their respective `Tải báo cáo` action is selected; retry remains available after a failure.

- [ ] **Step 3: Capture and compare diagnostics.**

  For initial REP entry, verify no `loadCustomerProject` or `loadSlaTimeline` invocation occurs. For a Customer/Project drilldown with a small matching population, compare `TSS_REP_DRILLDOWN_STEP_3_POPULATION_SELECTED` and `TSS_REP_DETAIL_FETCH_TRACE` to confirm `requestedHydrationIdsCount` is no greater than the selected page size.

- [ ] **Step 4: Leave the worktree unstaged.**

  Run `git status --short` to confirm only intended REP implementation, test, and design/plan files changed. Do not stage, commit, push, or alter existing user changes.
