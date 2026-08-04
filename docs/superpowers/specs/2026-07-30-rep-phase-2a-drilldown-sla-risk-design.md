# REP Phase 2A — Drill-down And SLA Risk Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** Draft for user review<br>
> **Execution status:** Blocked until this design, REP-0 and REP-1 designs are approved<br>
> **Authority:** BA-locked<br>
> **Module:** REP — Dashboard và Báo cáo

## 1. Purpose

REP-2A delivers:

- Ticket drill-down from a KPI or report trigger using the exact source query;
- SLA Risk/Overdue priority data using Ticket SLA snapshot/status;
- paged navigation without expanding Data Scope;
- navigation to the existing Ticket detail route, where detail policy rechecks
  permission.

It implements only `REP-FR-03`, `REP-FR-04`, relevant parts of
`REP-FL-01/02`, `REP-SC-01/02`, `REP-BR-01/04/05` and the linked NFRs.

## 2. Sources And Precedence

1. [`REP SRS`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-rep).
2. [`REP roadmap and BA-OPEN registry`](./2026-07-29-rep-phased-delivery-roadmap-design.md).
3. [`REP-0 audited contracts`](./2026-07-29-rep-phase-0-contract-foundation-design.md).
4. [`REP-1 dashboard/filter shell`](./2026-07-30-rep-phase-1-dashboard-filter-design.md).
5. [`AGENTS.md`](../../../AGENTS.md).

No chart type, ranking formula or new route may be invented.

## 3. BA Trace

| BA source | REP-2A responsibility |
| --- | --- |
| `REP-FR-03` | Open Ticket list from KPI/chart with same filter and Data Scope |
| `REP-FR-04` | SLA Risk priority list by remaining time, Severity and Project |
| `REP-BR-01` | Drill-down and SLA Risk only return authorized data |
| `REP-BR-04` | SLA values come from Ticket SLA snapshot/events, not current definition |
| `REP-BR-05` | Drill-down retains source filter and timezone; population explains source KPI |
| `REP-FL-01` | Dashboard includes SLA Risk; local retry |
| `REP-FL-02` | Apply filter → choose KPI → Ticket list/detail; outside-scope detail blocked |
| `REP-SC-01` | SLA Risk widget with independent state |
| `REP-SC-02` | Detailed report holds same time/filter/timezone |
| NFR 14.1 | Indexed/paged query; no full client aggregation |
| NFR 14.4 | Critical, At Risk and Breached visibly prominent |
| NFR 14.5 | Query failure does not break page; retry available |

## 4. Prerequisites

- REP-0/1 provides `IReportQuery`, the closed REP-2 read models and
  `IReportDetailRepository`.
- REP-1 supplies the applied query snapshot, KPI click seam and
  `ReportWidgetFrame`.
- Existing Ticket detail routing/policy remains the detail destination.

### Runtime rules

- Runtime reads real SharePoint through REP-owned repositories.
- Every operation receives the normalized REP-1 `IReportQuery`.
- Test fixtures stub SharePoint only; no mock runtime is composed.
- Missing BA aggregate/ratio semantics are represented as unavailable values,
  not guessed numeric results.

REP-2A must not import Ticket repository/model internals to fill missing REP
fields.

## 5. In Scope

### 5.1 KPI drill-down

- A trigger identifies one existing `ReportMetricKey`.
- The trigger passes the exact immutable `IReportQuery` used by the visible KPI.
- REP-2A wraps the metric as
  `{ kind: "Metric", metric }`; the repository receives that closed
  population, query and page request.
- The approved runtime population union is canonical across REP-0/2:
  `Metric`, `WorkloadEngineer` with normalized `assigneeEmail`, and
  `CustomerProject` with normalized `customerCode` and/or `projectCode`.
  Earlier descriptor spellings remain design history only and do not add BA
  semantics.
- `totalCount`, when returned, equals the source KPI population for the same
  metric/query.
- The UI displays a Ticket list and next/previous paging controls supported by
  opaque continuation tokens.
- A Ticket row may navigate to the existing Ticket detail route.
- The Ticket detail feature remains responsible for its own permission check.
- No Data Scope is placed in URL, navigation state or continuation token
  controlled by the UI.

### 5.2 SLA Risk

Display only the BA fields needed for prioritization and navigation:

- Ticket identity/code;
- summary;
- SLA state/status;
- remaining time when present;
- Severity;
- Project;
- deadline when supplied by the snapshot contract.

Rules:

- SLA status/deadline/remaining time comes from Ticket SLA snapshot/status.
- Do not load current SLA Definition and recalculate the Ticket.
- At Risk, Breached and Critical have text/icon/status emphasis in addition to
  color.
- Membership uses the reconstructed cutoff Ticket SLA state and includes only
  `At Risk` and `Breached` rows inside the exact resolved REP-1 query.
- The bounded repository page size is `1..200` and continuation tokens remain
  bound to the normalized query, resolved scope and SLA Risk population.
- Remaining time is `max(0, trunc((ResolutionDueAt - asOfUtc) / 60,000))`.
  A missing snapshot deadline remains unavailable (`N/A`) and sorts last.
- The BA-approved priority sequence is remaining time ascending, numeric
  `TSS_Severity.Level` ascending, Project code ascending, then Ticket ID.
  `Level` must be a positive integer; malformed catalog data fails safely
  instead of falling back to Severity code ordering.
- `ProjectCode` is a deterministic tie-break only. `TSS_ProjectSLAMappings.Priority`
  selects an SLA mapping and does not prioritize SLA Risk tickets.
- The UI does not add priority scores, recommendations or escalation actions.

### 5.3 Overdue wording

BA names “SLA Risk và Overdue” but does not define an independent Overdue
formula in REP. REP-2A may display a `Breached` SLA state supplied by the
contract. It must not create a second overdue calculation from current time or
deadline without a BA rule. Workload `overdue` follows its separate closed
`BA-OPEN-06` cutoff rule; Worklog aggregation remains open.

## 6. Out Of Scope

- Creating or editing Tickets.
- Recomputing SLA deadlines.
- Adding escalation/assign/reassign actions.
- New Ticket detail route.
- Chart creation or chart library changes.
- Workload aggregation: REP-2B.
- Customer/Project and SLA timeline aggregation: REP-2C.
- Export/Saved View: REP-3.
- Additional SharePoint/OData mappings beyond the verified REP-2 sources: REP-4.
- Infinite scroll; BA requires pagination, not a specific scroll interaction.
- Client-side loading of all pages to calculate totals.

## 7. Target Architecture

```text
KPI card / existing report trigger
  → useReportDrilldownVM.open(population, query)
    → ReportDrilldownService.loadPage(query, population, page)
      → IReportDetailRepository.loadDrilldown(...)

ReportDashboardSnapshot.slaRisk
  → ReportSlaRiskWidget
    → local retry with the same applied query
```

Target files:

```text
src/features/reporting/
├── components/
│   ├── drilldown/
│   │   ├── ReportDrilldownList.tsx
│   │   └── ReportDrilldownRowCard.tsx
│   └── slaRisk/
│       └── ReportSlaRiskWidget.tsx
├── services/
│   └── ReportDrilldownService.ts
├── viewmodels/
│   └── useReportDrilldownVM.ts
└── styles/
    ├── ReportDrilldown.module.scss
    └── ReportSlaRisk.module.scss
```

`ReportDrilldownRowCard` is the mobile representation of the same row data, not
a separate feature.

## 8. Service And ViewModel Contracts

`TECH-MIN` service:

```typescript
export interface IReportDrilldownRequest {
  readonly query: IReportQuery;
  readonly population: ReportDrilldownPopulation;
  readonly page: IReportPageRequest;
}

export class ReportDrilldownService {
  loadPage(
    request: IReportDrilldownRequest,
  ): Promise<IReportPage<IReportDrilldownRow>>;
}
```

The service:

- validates positive page size;
- treats continuation token as opaque;
- never edits query/filter/scope;
- maps raw repository error to a safe report error;
- does not fetch all pages to manufacture total count.

`TECH-MIN` ViewModel state:

```typescript
export type ReportDrilldownState =
  | { readonly kind: "closed" }
  | {
      readonly kind: "loading";
      readonly population: ReportDrilldownPopulation;
      readonly query: IReportQuery;
    }
  | {
      readonly kind: "ready";
      readonly population: ReportDrilldownPopulation;
      readonly query: IReportQuery;
      readonly page: IReportPage<IReportDrilldownRow>;
      readonly previousTokens: readonly (string | undefined)[];
    }
  | {
      readonly kind: "empty" | "error";
      readonly population: ReportDrilldownPopulation;
      readonly query: IReportQuery;
      readonly message?: string;
    };
```

Token history is local navigation state only. Tokens cannot contain or replace
the query scope.

## 9. Data Flow

```text
User selects KPI
  → capture DashboardMetric population + visible immutable query
  → request first page
  → repository applies same filter AND same effective scope
  → repository applies same metric predicate as KPI
  → render list/empty/error

User selects next page
  → pass same query + opaque continuation token
  → render next page

User opens Ticket
  → navigate using Ticket identity only
  → existing Ticket detail policy re-resolves access
  → deny outside current permission
```

SLA Risk:

```text
Dashboard query
  → source Ticket SLA snapshot/status
  → scoped SLA Risk rows
  → remaining time, Severity Level, Project, Ticket ID priority
  → widget/card/table
```

## 10. UI Contract

### Drill-down

- Use the existing Dashboard/detail report area; do not add a route.
- Show the source metric name and current filter/timezone summary.
- Desktop/tablet use the reusable table where suitable.
- Mobile uses cards/list with the same fields.
- Paging uses existing pagination controls or a continuation-aware wrapper.
- Closing drill-down returns to the unchanged dashboard filter state.

### SLA Risk

- Render inside `ReportWidgetFrame`.
- Independent loading/empty/error/retry.
- Desktop/tablet may use compact rows/table.
- Mobile uses a stacked priority list.
- Labels remain the BA terms `At Risk`, `Breached`, `Critical`.

BA does not require configurable columns, search-inside-drill-down, bulk action
or custom sorting controls; they must not be added.

## 11. Validation And Error Handling

| Case | Behavior |
| --- | --- |
| Missing source query/metric | Do not query; safe invalid request |
| Page size non-positive | Reject before repository |
| Invalid/expired token | Safe error; allow retry from first page |
| Empty page/population | Empty state, not page failure |
| Repository failure | Preserve dashboard; drill-down/widget local error |
| Ticket detail denied | Existing detail policy blocks; no data preview |
| Filter changed while drill-down open | Close/reset drill-down; new KPI requires new query |
| SLA snapshot missing | Preserve missing source fact; do not classify it into production SLA Risk or recalculate |

## 12. Security And Consistency

- Query scope is produced by authorization, never the KPI component.
- Population is a closed REP union, not a raw OData expression.
- Continuation token is never decoded by UI.
- Repository contract tests verify a next page cannot broaden scope.
- KPI and drill-down use one metric predicate implementation.
- Detail access is rechecked by the Ticket feature.
- Production Dashboard action mapping remains `BA-OPEN-01`.

## 13. Test Matrix

### Domain/service

- `ReportMetricPopulationPolicy` is the authoritative REP-1-aligned membership
  implementation; `ReportMetricPolicy` counts those returned ID sets.
- Hand-derived fixtures cover every metric membership independently of summary
  count calculation.
- Snapshot metrics use the same reconstructed cutoff Open intersection;
  `new`, `resolved`, `closed` and `breached` retain their period predicates.
- Unassigned fixture population is not treated as a production
  Team/Assignee predicate.
- Same query object reaches every page request.
- Invalid page request fails before repository.
- Raw errors are safe.

### Security

- All, Region, SupportTeam, Project, Customer, Own, Assigned, Participating and
  deny cases.
- User filter AND scope.
- Next page does not reveal outside-scope row.
- Ticket detail navigation carries identity only.

### UI/ViewModel

- KPI trigger opens correct metric.
- Loading/empty/ready/error/retry.
- Next/previous uses stored token history.
- Filter/query change resets the drill-down.
- At Risk/Breached/Critical have non-color emphasis.

### Responsive

- `390×844`: rows become cards/list; controls remain reachable.
- `820×1180`: table/controls fit without page overflow.
- `1440×900`: table and SLA Risk widget use available width.

## 14. BA-OPEN Gates

| Gate | Allowed | STOP |
| --- | --- | --- |
| `BA-OPEN-01` | Mock `DrilldownRead`/`SlaRiskRead` capabilities with BA actors | Production action mapping |
| `BA-OPEN-03` | Same mock query/timezone as KPI | Production time-field formula |
| `BA-OPEN-04` | Shared `ReportMetricPopulationPolicy` keeps REP-1 KPI and drill-down membership aligned | Divergent KPI/drill-down predicates |
| `BA-OPEN-05` (closed) | Reconstructed At Risk/Breached membership; remaining time, numeric Severity Level, Project and Ticket ID priority | No additional Overdue state/formula; Workload uses its separate closed `BA-OPEN-06` cutoff rule and keeps Worklog aggregation open |
| `BA-OPEN-13` | Fixture-provided Unassigned population | Production Team/Assignee predicate |
| `BA-OPEN-14` | Preserve resolved query timezone | Choosing tenant/user precedence |
| `BA-OPEN-15` | Reuse applied Dashboard period | Choosing a separate direct-entry default |

## 15. Completion Gate

- Every KPI drill-down explains its source fixture count.
- Same filter/timezone/query is preserved.
- All standard Data Scopes and deny pass security tests.
- Pagination is repository-driven and opaque to UI.
- SLA is not recalculated from current definitions.
- SLA Risk and drill-down have independent states/retry.
- No chart, Ticket mutation or new route was added.
- Responsive checkpoints pass.
- BA-OPEN decisions remain unimplemented until confirmed.

## 16. Handoff To Planning

The plan must separate:

1. drill-down service/contract tests;
2. drill-down ViewModel;
3. desktop/table and mobile/card UI;
4. SLA Risk widget;
5. integration with REP-1 click seams;
6. security, consistency and responsive verification.

Every task requires `BA Trace`, full TDD code and an explicit `STOP` for any
BA-OPEN production behavior.
