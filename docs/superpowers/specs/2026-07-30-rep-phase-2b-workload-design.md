# REP Phase 2B — Workload Report Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** Draft for user review<br>
> **Execution status:** Blocked until this design and REP-0 contract are approved<br>
> **Authority:** BA-locked<br>
> **Module:** REP — Dashboard và Báo cáo

## 1. Purpose

REP-2B delivers the Workload report required by `REP-FR-05`:

- assigned, in progress, waiting, overdue and closed Ticket counts;
- Worklog duration;
- grouping by Support Team and Engineer;
- scoped Engineer drill-down through the REP-2A contract.

It does not assign work, recommend staffing, calculate capacity/utilization,
create charts or introduce employee performance scoring.

## 2. Sources And Precedence

1. [`REP SRS`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-rep).
2. [`REP roadmap and BA-OPEN registry`](./2026-07-29-rep-phased-delivery-roadmap-design.md).
3. [`REP-0 audited contract`](./2026-07-29-rep-phase-0-contract-foundation-design.md).
4. [`REP-1 shell`](./2026-07-30-rep-phase-1-dashboard-filter-design.md).
5. [`REP-2A drill-down`](./2026-07-30-rep-phase-2a-drilldown-sla-risk-design.md).
6. [`AGENTS.md`](../../../AGENTS.md).

## 3. BA Trace

| BA source | REP-2B responsibility |
| --- | --- |
| `REP-FR-05` | Assigned/In Progress/Waiting/Overdue/Closed and Worklog duration by team/engineer |
| `REP-BR-08` | Query indexed Ticket/Activity data; no full client scan above threshold |
| `REP-FL-03` | Select period/team → query Ticket/Activity → calculate/sort workload → Engineer drill-down |
| `REP-SC-01` | Workload summary widget |
| `REP-SC-02` | Detailed report/filter interaction |
| `REP-BR-01` via global REP rule | All returned Tickets/Activity facts are inside effective Data Scope |
| `REP-BR-07` via shared filter | Same agreed timezone |
| NFR 14.1 | Indexed, minimal select, pagination/summary for growing lists |
| Project rule | Mobile/tablet/desktop responsive checkpoints |

## 4. Prerequisites

- REP-0/1 provides `IReportQuery`, `ReportDurationValue`,
  `IReportWorkloadRow`, `IReportDetailRepository.loadWorkload(...)`,
  `ReportDrilldownPopulation` and deterministic Ticket/Activity facts.
- REP-1 provides applied filter/query and the Workload widget frame.
- REP-2A provides the Ticket drill-down component/service contract. Service and
  policy work may start before REP-2A UI, but the final Engineer drill-down gate
  requires it.

### Runtime rules

- Runtime reads real SharePoint through REP-owned repositories.
- Every operation receives the normalized REP-1 `IReportQuery`.
- Test fixtures stub SharePoint only; no mock runtime is composed.
- Workload aggregate, completeness and period semantics below are BA-approved;
  other unresolved REP aggregates remain unavailable rather than guessed.

## 5. Locked Workload Dimensions

The report returns exactly two group kinds:

```typescript
type ReportWorkloadGroupKind = "SupportTeam" | "Engineer";
```

- `SupportTeam` maps the BA Support Team identity.
- `Engineer` maps Primary Assignee identity.
- A group key is a stable REP key supplied by an adapter.
- A group label is display-only.
- Both group kinds are present in the report; no extra user action is added to
  choose the grouping.
- The report does not add Region, Customer, Project or role as a grouping mode.
  Those remain filters where BA permits.

## 6. Locked Metrics

Each workload row contains only:

| Metric | BA-literal behavior |
| --- | --- |
| Assigned | Distinct Ticket population assigned to the row group within the effective query |
| In Progress | Distinct Ticket whose reconstructed Ticket state at `toExclusive` is standard TKT status `In Progress` |
| Waiting | Distinct Ticket whose reconstructed Ticket state at `toExclusive` is standard TKT status `Waiting` |
| Overdue | Distinct Ticket whose SLA state at `toExclusive` is `Breached` and whose Ticket state at `toExclusive` is not `Closed`, `Cancelled` or `Soft Deleted`; `Resolved` remains eligible |
| Closed | Distinct Ticket whose `ClosedAt` is in `[fromInclusive, toExclusive)` |
| Worklog duration | Sum `DurationMinutes` for `ActivityType = Worklog` whose `OccurredAt` is in `[fromInclusive, toExclusive)`; no Worklog is `0`, while a missing, negative or invalid duration makes the group unavailable |

The UI distinguishes:

```typescript
export type ReportDurationValue =
  | { readonly kind: "value"; readonly minutes: number }
  | { readonly kind: "unavailable" };
```

This representation preserves the unavailable domain state. The approved UI
presentation for every unavailable REP value is an em dash (`—`), not a
numeric zero and not the literal `N/A`.

All Ticket counts are distinct Ticket counts. Multiple Activity rows must not
duplicate Ticket counts.

Overdue reconstructs stored Ticket SLA/status facts at the report cutoff; it
does not recalculate an SLA or create a new SLA state. It is intentionally
different from the Dashboard `Breached` KPI, which counts a stored `BREACH`
event inside the period even when the Ticket later closes. A Ticket without a
Ticket SLA is not overdue. A Ticket SLA whose cutoff history cannot be
reconstructed fails the Workload read safely rather than becoming `0`.

## 7. In Scope

- Workload summary inside the Operations Dashboard.
- Detailed Workload report using the shared applied filter/timezone.
- Support Team rows and Engineer rows.
- Filter by period and Team as named in `REP-FL-03`; shared REP filters may
  narrow further but never broaden scope.
- Table/list rows for exactly the locked metrics.
- Sort only when BA or repository contract supplies an ordering. Do not add a
  client “workload score”.
- Engineer row drill-down to scoped Ticket list through REP-2A.
- Independent loading/empty/error/retry.
- `—` for unavailable values.
- Repository-driven aggregation or summary adapter; no full Ticket/Activity
  collection fallback.

## 8. Out Of Scope

- Assign/reassign Ticket.
- Staffing recommendation, capacity, utilization percentage, SLA score or
  performance ranking.
- Timesheet approval or editing Worklog.
- Calendar/shift/on-call correlation.
- New Workload SharePoint List.
- Client-side aggregation over all Ticket/Activity pages.
- Chart type not named by BA.
- Export (REP-3).
- Real OData/Summary mapping (REP-4).

## 9. Target Architecture

```text
ReportDashboardPage
  → ReportWorkloadWidget

Detailed report trigger
  → useReportWorkloadVM
    → ReportWorkloadService.load(query)
      → IReportDetailRepository.loadWorkload(query)
        → REP-owned SharePoint repository

Engineer row
  → REP-2A drill-down using same query plus Engineer narrowing filter
```

The audited REP-0 repository contract owns `loadWorkload(query)` and returns
rows whose closed `groupKind` is `SupportTeam` or `Engineer`. REP-2B must not
patch this contract locally or import source models.

Target files:

```text
src/features/reporting/
├── components/
│   └── workload/
│       ├── ReportWorkloadWidget.tsx
│       ├── ReportWorkloadReport.tsx
│       └── ReportWorkloadRowCard.tsx
├── services/
│   └── ReportWorkloadService.ts
├── viewmodels/
│   └── useReportWorkloadVM.ts
└── styles/
    └── ReportWorkload.module.scss
```

## 10. Service Contract

```typescript
export class ReportWorkloadService {
  load(query: IReportQuery): Promise<readonly IReportWorkloadRow[]>;
}
```

The service:

- accepts only an effective query that `ReportQueryService` created after
  resolving mock `WorkloadRead`;
- delegates query/aggregation to the repository;
- maps raw exceptions to safe `QUERY_FAILED`;
- returns an immutable result;
- does not calculate source-field/OData mapping;
- does not transform missing duration to zero.

## 11. ViewModel Contract

```typescript
export interface IReportWorkloadState {
  readonly result:
    | { readonly kind: "idle" | "loading" }
    | { readonly kind: "empty" }
    | {
        readonly kind: "ready";
        readonly rows: readonly IReportWorkloadRow[];
      }
    | { readonly kind: "error"; readonly message: string };
}
```

Actions:

- `retry()` repeats the same applied query;
- `openEngineer(row)` calls the REP-2A seam;
- filter changes come only from REP-1, not local duplicate filter state.

## 12. Data Flow

```text
Applied REP query
  → repository applies effective Data Scope at source
  → repository queries indexed Ticket/Activity or approved summary
  → distinct Ticket grouping by SupportTeam and Engineer
  → Worklog duration completeness/value
  → workload rows
  → widget/report render

Engineer drill-down
  → same applied query
  → add { kind: "WorkloadEngineer", assigneeEmail }
  → REP-2A closed population/list contract
  → only scoped Tickets
```

The Engineer value is a user filter narrowing the effective query. It is not a
new Data Scope clause.

`assigneeEmail` is trimmed and normalized to lowercase by the approved runtime
contract. This rebaseline replaces the earlier `engineerKey` spelling without
changing Workload membership or adding a BA rule.

## 13. UI Contract

### Summary widget

- Heading uses BA term Workload.
- Shows a concise subset of the same row metrics without adding a score.
- Loading/empty/error/retry is independent.
- A detail action opens the detailed report region; no new global route.

### Detailed report

- Separate Support Team and Engineer sections from the same result.
- Rows contain group label and the six locked metrics.
- `—` is literal for unavailable Worklog duration.
- Engineer rows expose drill-down where the REP-2A contract is ready.
- Desktop/tablet may use `DataTable`.
- Mobile uses stacked cards with the same metrics.

No row contains edit/assign actions.

## 14. Validation And Error Handling

| Case | Behavior |
| --- | --- |
| No rows | Empty state |
| Activity duration missing, negative or invalid | The whole group duration is unavailable and renders `—`; never `0` |
| Ticket has multiple Worklogs | Count Ticket once; sum all valid selected Worklog durations |
| Group has no selected Worklog | Duration is `0` |
| Repository fails | Workload local error/retry; dashboard remains available |
| Engineer outside scope | Option/row absent; drill-down returns none/deny |
| Data above direct-query threshold | Use approved summary/background path; never full scan |
| Filter changes during request | Ignore stale result using query generation |

## 15. Security And Performance

- Authorization/Data Scope comes from the applied REP query.
- Production `WorkloadRead` action mapping remains `BA-OPEN-01`.
- Ticket and Activity data must be filtered consistently.
- Group labels do not grant access.
- Engineer drill-down reuses the same query and only narrows it.
- Activity query selects only fields needed for Worklog duration and grouping,
  filters `OccurredAt` with the half-open report period, and orders by
  `OccurredAt`, then Activity ID.
- No `$top >= 5000`, OData `ne` on large lists or client all-page aggregation.
- Production thresholds and source mapping are REP-4 gates.

## 16. Test Matrix

### Aggregation contract

- One Ticket with multiple Worklogs counts once.
- Fixture-provided duration aggregate is preserved without selecting a
  production operator.
- Missing duration is not zero.
- In Progress/Waiting/Closed use exact standard statuses.
- Support Team and Engineer group results use stable keys.
- Outside-scope Ticket/Activity does not affect rows.

### Service/ViewModel

- Group change uses same query.
- Empty/error/retry.
- Raw error is safe.
- Older query result is ignored.
- Engineer drill-down forwards same query plus narrowing value.

### UI

- Exactly six BA metrics per row.
- `—` renders for every unavailable REP value.
- No assignment/edit action.
- Both group sections render.

### Responsive

- `390×844`: cards, no horizontal page overflow.
- `820×1180`: readable table/card hybrid.
- `1440×900`: detailed table fits reporting region.

## 17. BA-OPEN Gates

| Gate | Allowed | STOP |
| --- | --- | --- |
| `BA-OPEN-01` | Mock `WorkloadRead` with BA actors | Production action mapping |
| `BA-OPEN-03` (partial) | Workload uses cutoff state for In Progress/Waiting/Overdue, `ClosedAt` for Closed and `OccurredAt` for Worklog | Production time basis for other REP metrics/reports |
| `BA-OPEN-06` (closed) | Overdue formula, Worklog `SUM`, no-Worklog `0`, and group-unavailable rule are approved | — |
| `BA-OPEN-10` | Inject mock threshold/outcome | Production summary/background threshold |
| `BA-OPEN-12` | REP-owned stable keys | Internal field and lookup/person mapping |
| `BA-OPEN-14` | Preserve resolved query timezone | Choosing tenant/user precedence |
| `BA-OPEN-15` | Reuse applied Dashboard period | Choosing a separate direct-entry default |

## 18. Completion Gate

- Both Support Team and Engineer modes work on deterministic fixtures.
- Assigned/In Progress/Waiting/Overdue/Closed and duration are the only metrics.
- Ticket counts are distinct.
- Missing duration is never treated as zero.
- Engineer drill-down stays in scope and uses REP-2A.
- Workload failure does not break other widgets.
- Responsive checkpoints pass.
- No staffing score/action/chart/new list was added.
- BA-OPEN formulas are not guessed.

## 19. Handoff To Planning

The implementation plan must split:

1. REP-0 contract verification for group kind/duration state;
2. aggregation contract tests and mock repository behavior;
3. Workload service;
4. ViewModel;
5. summary and detailed UI;
6. REP-2A drill-down composition;
7. security/performance/responsive verification.

Every task must include BA Trace and full TDD steps.
`BA-OPEN-01/10/12/14/15` must stop before production decisions. The
`BA-OPEN-03` and `BA-OPEN-06` decisions above are closed for REP-2B only.
