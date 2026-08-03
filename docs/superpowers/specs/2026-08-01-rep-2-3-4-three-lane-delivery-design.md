# REP-2/3/4 — Three-Lane Delivery Design

**Date:** 2026-08-01  
**Status:** User-approved and executed for code/automated delivery; external tenant acceptance remains open  
**Delivery priority:** Maximum safe parallelism  

## 1. Executive Summary

REP-2, REP-3 and the preparation portion of REP-4 will run as three bounded
lanes. This is the fastest practical delivery model after REP-0 and REP-1,
without allowing multiple lanes to edit the shared Dashboard shell at the same
time.

- Lane A owns REP-2A, REP-2B and REP-2C. REP-2A establishes the drill-down
  contract before REP-2B and REP-2C bind their drill-down actions.
- Lane B owns REP-3 Saved Views and export.
- Lane C rebaselines REP-4 and prepares adapter, performance, security and
  consistency verification. REP-4D cutover remains gated by integrated REP-2
  and REP-3 acceptance.
- One integration owner serializes changes to the shared Dashboard page,
  ViewModel, styling and public exports.

Each lane keeps its own detailed design, implementation plan, tests and
completion gate. This document coordinates the lanes; it does not replace the
behavior spec for any REP phase.

As of 2026-08-02, the three lanes and serialized integration have completed
their code and automated gates. The signed-in tenant response-time measurement
and manual viewport/keyboard/overflow acceptance were not observed, so the
overall completion criteria in section 14 are not signed off as fully met.

## 2. Authority And Precedence

Implementation decisions follow these sources in order:

1. `.docs/documents/tss-srs-v2-ai-context.md` for REP requirements and business
   rules.
2. `2026-07-31-rep-phase-0-sharepoint-on-demand-summary-design.md` for the
   current real-SharePoint query, cache and rebuild foundation.
3. `2026-07-31-rep-phase-1-sharepoint-filtered-dashboard-design.md` for the
   current filter, ViewModel and Dashboard shell behavior.
4. This design for parallel ownership and integration gates.
5. The existing REP-2A/2B/2C/3/4 specs as inputs that must be rebaselined before
   implementation.

The older mock-first roadmap remains useful for requirement ownership, but its
mock runtime and delayed initial SharePoint integration are superseded. Runtime
REP behavior continues to use real SharePoint; tests may stub only the
SharePoint boundary.

## 3. User-Approved Decisions

- Optimize for maximum delivery speed using three concurrent lanes.
- Use gated parallelism rather than unrestricted concurrent editing.
- Keep one integration owner for the shared Dashboard shell.
- Preserve the normalized `ReportQuery`, timezone, cache identity and effective
  Data Scope across summary, drill-down, Saved View and export.
- Allow Lane C to prepare REP-4 early, but do not allow REP-4D cutover before
  REP-2 and REP-3 pass integrated acceptance.
- Give each lane a separate spec, plan, test suite and completion gate.
- Preserve existing REP-1 worktree changes.

## 4. Goals And Non-Goals

### Goals

- Reduce elapsed delivery time by developing independent REP capabilities in
  parallel.
- Prevent shared-file conflicts and cross-lane semantic drift.
- Rebaseline REP-2, REP-3 and REP-4 onto the current real-SharePoint REP-0/1
  foundation.
- Make failures local to one lane until that lane reaches its integration gate.
- Retain the repository architecture `Page/Component -> ViewModel -> Service ->
  Repository`, with independently testable policies where appropriate.

### Non-goals

- This design does not resolve BA-open formulas, action codes or SharePoint
  internal fields without evidence.
- This design does not combine REP-2/3/4 into one implementation plan.
- This design does not introduce a mock runtime, a new state library, React 18+
  patterns or a replacement build pipeline.
- This design does not authorize two lanes to change a shared shell file
  concurrently.

## 5. Delivery Architecture

```text
                         Integration owner
                 contract arbitration + shell queue
                            /     |     \
                           /      |      \
              Lane A: REP-2  Lane B: REP-3  Lane C: REP-4 prep
               2A -> 2B/2C    Saved/Export   4A + verification
                           \      |      /
                            \     |     /
                  Integrated system acceptance
                              |
                       4B -> 4C -> 4D
```

The integration owner coordinates contracts and performs serialized shell
integration. Lane owners primarily create or change lane-owned domain models,
policies, services, repositories, components and tests. A lane submits a small
public component or service surface to the integration queue instead of
directly reshaping the Dashboard composition for its local needs.

## 6. Lane A — REP-2

### Scope

1. Rebaseline REP-2A, REP-2B and REP-2C from mock-first assumptions to the
   current SharePoint query/cache foundation.
2. Deliver REP-2A drill-down and SLA Risk/Overdue first.
3. Freeze the drill-down input/output contract after REP-2A contract tests pass.
4. Deliver REP-2B Workload and REP-2C Customer/Project plus SLA Timeline against
   that contract.
5. Expose self-contained components for serialized Dashboard integration.

### Constraints

- Drill-down must use the exact normalized query represented by the selected
  summary/cache result.
- REP-2B and REP-2C must not invent their own filter, timezone or Data Scope
  semantics.
- BA-open aggregate, population, sort and grain decisions remain explicit
  gates; missing values are not silently converted to zero or `Unknown`.
- Repository work queries verified source fields and maps to REP read models;
  raw SharePoint source models do not reach UI components.

### Lane gate

REP-2 reaches its lane gate when 2A is contract-stable, 2B/2C consume that
contract, lane tests pass and each UI surface can be integrated without editing
another lane's component.

## 7. Lane B — REP-3

### Scope

1. Rebaseline Saved View and export behavior onto the REP-0/1 normalized query.
2. Implement personal/shared Saved View behavior only to the permission and
   schema semantics supported by verified requirements.
3. Implement CSV/Excel projection for supported report types.
4. Return an explicit narrow-filter or background outcome when synchronous work
   exceeds the configured limit.
5. Expose Saved View and export actions/components for serialized Dashboard
   integration.

### Constraints

- Saved Views persist the normalized query contract, not transient control
  state from the filter form.
- Export consumes the same effective query as the visible report.
- Large exports are not accumulated without bound in the browser.
- PDF remains behind the selected BA-supported path; the lane does not build
  both print-friendly and Power Automate implementations speculatively.

### Lane gate

REP-3 reaches its lane gate when Saved View permission/validation paths and
export projection/outcome paths pass their contract tests and can be integrated
without direct concurrent edits to the shared shell.

## 8. Lane C — REP-4 Preparation And Hardening

### Early scope

1. Rebaseline REP-4: initial SharePoint read/cache integration already belongs
   to completed REP-0/1.
2. Audit verified internal fields, adapter seams and cross-module permission
   boundaries needed by REP-2 and REP-3.
3. Prepare reusable contract, consistency, performance and security tests.
4. Prepare evidence and thresholds for REP-4A/4B/4C without binding an
   incomplete feature to the production route.
5. Retain future background producer and broader cutover responsibilities.

### Deferred scope

- REP-4B optimization may begin only against verified integrated queries.
- REP-4C security and consistency acceptance runs after feature integration.
- REP-4D cutover begins only after REP-2 and REP-3 integrated acceptance and all
  REP-4 gates pass.

### Lane gate

The early Lane C gate is satisfied when REP-4 ownership is rebaselined,
verification harnesses are ready and no preparation change alters incomplete
REP-2/3 production behavior. Final REP-4 completion remains the sequence
`4A -> 4B -> 4C -> 4D`.

## 9. Shared Contract And Data Flow

The shared invariant is:

```text
REP-1 filter controls
  -> normalized immutable ReportQuery
  -> authorization/effective scope
  -> cache identity and summary
  -> { REP-2 drill-down/report, REP-3 Saved View/export }
  -> REP-4 consistency and performance verification
```

All consumers use the same:

- normalized date range and timezone;
- effective Data Scope and permission decision;
- selected dimensions and stable ordering rules;
- cache/query identity where the operation derives from a summary;
- no-partial-result and stale-response behavior.

Any requested public contract change is routed to the integration owner. It is
reviewed for REP-0/1 compatibility and consumer impact before a lane adopts it.
A lane must not modify a shared contract solely to simplify its local
implementation.

## 10. Integration Gates

### Gate 0 — Rebaseline

- Each phase spec removes superseded mock-first runtime assumptions.
- SharePoint behavior is based on verified internal fields and existing REP-0/1
  query/cache semantics.
- Lane file ownership and shared integration files are declared in each plan.

### Gate 1 — Lane contract

- Lane-specific domain, repository, service and component contracts are stable.
- Required unit, repository, service/ViewModel and component tests pass.
- The lane exports a narrow integration surface.

### Gate 2 — Serialized UI integration

- The integration owner integrates one lane at a time.
- REP-2 integration precedes REP-3 actions where REP-3 consumes REP-2 report
  projections.
- Shared page, ViewModel, style and public-export edits are reviewed as a single
  composition change rather than concurrent lane edits.

### Gate 3 — Integrated system acceptance

- Summary, drill-down and export agree for the same effective query.
- Loading, empty, denied, error, retry and stale-request paths pass.
- Mobile (`<= 768px`), tablet (`769-1024px`) and desktop (`>= 1025px`) layouts
  pass their checkpoints.
- Accessibility checks cover keyboard access, focus and accessible names.

### Gate 4 — REP-4 hardening and cutover

- REP-4A verifies adapter and field readiness.
- REP-4B verifies query bounds, pagination, cache behavior and performance.
- REP-4C verifies permissions, data consistency and safe failure behavior.
- REP-4D removes superseded runtime paths only after all prior gates pass.

## 11. File Ownership And Conflict Control

The following existing surfaces are integration-owned while lanes run in
parallel:

- `src/features/reporting/pages/ReportDashboardPage.tsx`
- `src/features/reporting/pages/ReportDashboardPage.module.scss`
- `src/features/reporting/pages/ReportDashboardPage.module.scss.ts`
- `src/features/reporting/viewmodels/useReportDashboardVM.ts`
- `src/features/reporting/index.ts`

Lane plans must prefer new, focused files for their models, policies, services,
repositories, components and tests. If a lane needs an integration-owned file,
it submits the required public props/events/state contract to the integration
queue. The integration owner applies the composition change after the lane gate.

Repository or mapper files shared by REP-2 and REP-4 are not edited concurrently.
Lane C begins with audit and new verification assets; performance changes to a
shared production repository wait until the corresponding feature query is
integrated and stable.

## 12. Failure Isolation And Error Handling

- A failing lane blocks only its own integration; independent lane work may
  continue.
- A SharePoint page or mapping error invalidates the attempted collection. No
  partial result is committed or rendered as complete.
- The UI keeps the last valid state where the existing REP-1 contract permits
  it and presents a retry path for the failed operation.
- When filters change rapidly, older responses are canceled where supported or
  ignored using request identity.
- Raw SharePoint response bodies and tenant data are not displayed or logged.
- Permission denial stops before the protected repository operation.
- Synchronous export limits produce an explicit narrow-filter/background
  outcome instead of unbounded browser memory use.

## 13. Test Strategy

### Per lane

- Domain/policy tests for deterministic formulas, validation and state rules.
- Mapper/query-builder tests for verified SharePoint fields, bounded queries and
  missing-value behavior.
- Repository tests with a stubbed SharePoint boundary, including pagination,
  rejection and no-partial-result cases.
- Service and ViewModel tests for loading, empty, denied, error, retry, cancel
  and stale-response behavior.
- Component tests for actions, state rendering, keyboard/focus behavior and all
  three responsive breakpoint groups.

### Cross lane

- Contract tests prove summary, drill-down, Saved View and export preserve the
  same normalized `ReportQuery`.
- Consistency tests compare visible counts/rows and exported projections for the
  same effective query.
- Permission tests prove denied paths do not call protected repositories.
- Integrated lint, tests and SPFx build run after each serialized shell merge.
- Tenant acceptance verifies real SharePoint mapping, indexed query behavior,
  safe error/retry evidence and responsive layouts.

## 14. Completion Criteria

The three-lane delivery is complete when:

- REP-2A/2B/2C and REP-3 have passed their separate lane and integrated gates;
- REP-4 has been rebaselined and has passed 4A, 4B, 4C and 4D in order;
- no runtime mock dependency remains in REP;
- one Dashboard route provides consistent summary, drill-down, Saved View and
  export behavior;
- the full verification suite and tenant acceptance pass;
- unresolved BA items remain explicit gates rather than hidden assumptions.

## 15. Planning Handoff (Historical)

This planning-time handoff was completed after user approval. The executed
work used separate implementation plans for:

1. Lane A — REP-2A/2B/2C, with REP-2A contract stabilization as the first
   milestone.
2. Lane B — REP-3 Saved View and export.
3. Lane C — REP-4 rebaseline and early verification preparation.
4. Integration owner — serialized shell merges and integrated acceptance.

Those plans name file ownership, test-first tasks, lane completion gates and
the exact points where Lane C changes from preparation to 4B/4C/4D execution.
Their current results are recorded under `.superpowers/sdd/` and in the retained
Phase 4 evidence; this section is no longer a future execution instruction.
