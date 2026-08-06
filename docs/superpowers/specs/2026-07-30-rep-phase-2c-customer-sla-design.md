# REP Phase 2C — Customer/Project And SLA Timeline Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** BA-OPEN-08 closed; implementation contract accepted<br>
> **Execution status:** Blocked until this design and the audited REP-0 contract are approved<br>
> **Authority:** BA-locked<br>
> **Module:** REP — Dashboard và Báo cáo

## 1. Purpose

REP-2C delivers two BA report families:

1. Customer/Project report from `REP-FR-06`;
2. SLA timeline report from `REP-FR-07`.

Both use the shared REP filter/query, current Data Scope and historical
Ticket/SLA snapshot/event data. This phase does not add customer health
scores, SLA forecasting, trend recommendations, custom charts or new
aggregation formulas.

## 2. Sources And Precedence

1. [`REP SRS`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-rep).
2. [`REP roadmap and BA-OPEN registry`](./2026-07-29-rep-phased-delivery-roadmap-design.md).
3. [`REP-0 audited contract`](./2026-07-29-rep-phase-0-contract-foundation-design.md).
4. [`REP-1 filter shell`](./2026-07-30-rep-phase-1-dashboard-filter-design.md).
5. [`REP-2A drill-down`](./2026-07-30-rep-phase-2a-drilldown-sla-risk-design.md).
6. [`AGENTS.md`](../../../AGENTS.md).

## 3. BA Trace

| BA source | REP-2C responsibility |
| --- | --- |
| `REP-FR-06` | Ticket volume, SLA met/breached, response/resolution time, top TicketType/RootCause |
| `REP-FR-07` | Warning, breach, pause/resume, escalation and ratios by Severity/SLA Definition |
| `REP-BR-01` | Customer/Project selectors and results apply Data Scope |
| `REP-BR-04` | SLA comes from Ticket snapshot/events; no recalculation from current definition |
| `REP-BR-07` | Event time and display use agreed timezone |
| `REP-FL-04` | Select Customer/Project/Severity → KPI → top type/root cause → drill-down/export |
| `REP-SC-01` | Customer/Project summary area |
| `REP-SC-02` | Detailed filtered report |
| Data Contract | Ticket CustomerCode/ProjectCode, TicketSLA actual minutes/status, TicketSLAEvents, TicketActivities Escalation and Form Response/Summary dependency |
| NFR 14.1 | Indexed source, minimal select, pagination/summary; no full client scan |

## 4. Prerequisites

- REP-0/1 supplies Customer/Project and SLA timeline read models through
  `IReportDetailRepository`, plus the closed `ReportDrilldownPopulation`
  contract.
- REP-1 supplies applied filter/query and dashboard widget frame.
- REP-2A supplies drill-down behavior.
- REP-3 later supplies export; REP-2C only exposes an export request seam using
  the current query/report type.

### Runtime rules

- Runtime reads real SharePoint through REP-owned repositories.
- Every operation receives the normalized REP-1 `IReportQuery`.
- Test fixtures stub SharePoint only; no mock runtime is composed.
- Missing BA aggregate/ratio semantics are represented as unavailable values,
  not guessed numeric results.

## 5. Customer/Project Report

### 5.1 Selectors

- Customer selector contains only Customers visible in current Data Scope.
- Project selector contains only Projects visible in current Data Scope and,
  when a Customer is selected, belonging to that Customer.
- Severity is the BA filter dimension.
- Region, Team, Assignee, TicketType, Status and SLA Status remain available
  through the shared REP filter; REP-2C does not duplicate them locally.
- Project outside scope is absent. A forged/stale key is sanitized/rejected
  before repository query.

### 5.2 Metrics

Each Customer/Project result contains only:

- a closed grain discriminator (`Customer`, `Project` or `CustomerProject`);
- CustomerCode and/or ProjectCode required by that grain;
- Ticket volume;
- SLA Met count;
- SLA Breached count;
- response time minutes when the BA-approved aggregate is calculable;
- resolution time minutes when the BA-approved aggregate is calculable;
- ordered TicketType counts;
- ordered RootCause counts;
- explicit NotConfigured SLA count/state where the source has no SLA.

The audited REP-0 contract must include an explicit `slaNotConfiguredCount`
instead of hiding missing SLA in another bucket.

Missing actual response/resolution/TicketType/RootCause values are preserved
as missing and must not be converted to zero or an invented `Unknown`
category. Response/resolution aggregate operator, missing-category inclusion,
Top N and Top tie-break are `BA-OPEN-07`. The production aggregation grain is
`BA-OPEN-17`; test fixtures may exercise the closed variants but must not pick one as
the BA answer.

### 5.3 Drill-down and export seams

- Ticket volume and count metrics may call REP-2A using the same query plus
  `{ kind: "CustomerProject", customerCode?, projectCode? }`, with at least
  one normalized code present.
- The result population must explain its source count for the same query.
- The export seam passes the same report type/query to REP-3.
- REP-2C does not create an exporter.

This descriptor is rebaselined to the approved three-lane runtime contract.
`severityKey` remains valid where explicitly modeled by SLA timeline data, but
is not a supported Customer/Project drill-down population field; removing it
here does not invent a new filter or BA semantic.

## 6. SLA Timeline Report

### 6.1 Source

- Use `TSS_TicketSLA` snapshot and `TSS_TicketSLAEvents` for Warning, Breach,
  Pause and Resume.
- Use `TSS_TicketActivities` for Escalation according to the REP Data Contract.
- Source Choice values/internal names are mapped to the BA display terms only
  after `BA-OPEN-12` discovery; REP test fixtures use the BA terms, not an invented
  production alias.
- Grouping dimensions are Severity and SLA Definition as required by
  `REP-FR-07`.
- Historical report identity uses the Ticket/event snapshot reference; current
  published SLA Definition content must not rewrite historical output.

### 6.2 Metrics

The read model contains:

- Severity key;
- SLA Definition snapshot/reference key;
- distinct Ticket count;
- Warning event count;
- Breach event count;
- Pause event count;
- Resume event count;
- Escalation event count;

Mỗi hàng timeline là một ngày lịch `Asia/Ho_Chi_Minh` × Severity từ
`TicketSLA.SLADefinitionId` × `SlaCodeVersion`. Với từng metric Warning,
Breach, Pause, Resume và Escalation, báo cáo xuất số event, số TicketSLA ảnh
hưởng và `rate = distinct TicketSLA có event / TicketSLA đủ điều kiện`.
Mẫu số chỉ gồm snapshot đã bắt đầu trước cuối bucket và Ticket chưa terminal
trước đầu bucket. Escalation chỉ lấy SLA notification outbox `Sent` với action
`EscalateL1/L2/L3`; trước hoặc giao cắt cutover hiển thị unavailable, không suy
diễn `0`.

### 6.3 Timezone and history

- Event timestamps remain source instants.
- Formatting uses the same tenant/user timezone as the applied query.
- Publishing a new SLA Definition version cannot alter fixture/history results.
- REP-2C does not compute an SLA deadline or replay policy.

## 7. In Scope

- Customer/Project summary widget.
- Detailed Customer/Project report.
- Detailed SLA timeline report.
- Scoped Customer/Project/Severity selection.
- BA metrics listed above.
- `NotConfigured` separated from Met/OnTrack.
- Same-query drill-down seams.
- Same-query export seam for REP-3.
- Loading/empty/error/retry per report.
- Responsive table/card rendering.
- Contract tests proving snapshot/event history is stable.

## 8. Out Of Scope

- Customer health score, satisfaction score or profitability.
- SLA prediction, future breach forecast or recommendation.
- Editing Customer, Project, SLA or Ticket.
- Selecting a current SLA Definition to recalculate history.
- New chart types or chart dependency.
- Top-N value chosen without BA.
- Ratio denominator or time bucket chosen without BA.
- Form Response schema inference outside source adapter.
- CSV/Excel/PDF generation.
- Power BI dashboard creation.
- New SharePoint report list.

## 9. Target Architecture

```text
Applied REP query
  ├── ReportCustomerProjectService
  │     → IReportDetailRepository.loadCustomerProject(query)
  │
  └── ReportSlaTimelineService
        → IReportDetailRepository.loadSlaTimeline(query)

Services
  → useReportCustomerProjectVM / useReportSlaTimelineVM
    → widget + detailed report components
```

Target files:

```text
src/features/reporting/
├── components/
│   ├── customerProject/
│   │   ├── ReportCustomerProjectWidget.tsx
│   │   ├── ReportCustomerProjectReport.tsx
│   │   └── ReportCustomerProjectRowCard.tsx
│   └── slaTimeline/
│       ├── ReportSlaTimelineReport.tsx
│       └── ReportSlaTimelineRowCard.tsx
├── services/
│   ├── ReportCustomerProjectService.ts
│   └── ReportSlaTimelineService.ts
├── viewmodels/
│   ├── useReportCustomerProjectVM.ts
│   └── useReportSlaTimelineVM.ts
└── styles/
    ├── ReportCustomerProject.module.scss
    └── ReportSlaTimeline.module.scss
```

These are two focused use cases in one phase. They share the query contract but
not service state.

## 10. Contract Adjustments Owned By REP-0

Before REP-2C implementation, the audited contract must expose:

```typescript
export interface IReportCustomerProjectMetrics {
  readonly grain: ReportCustomerProjectGrain;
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
```

`topTicketTypes`/`topRootCauses` are ordered count collections. The contract
does not encode a fixed length while `BA-OPEN-07` is unresolved.

Timeline ratio contract (BA-OPEN-08 closed):

```typescript
export interface IReportSlaTimelineMetrics {
  readonly severityKey: string;
  readonly slaDefinitionKey: string;
  readonly warningCount: number;
  readonly breachCount: number;
  readonly pauseCount: number;
  readonly resumeCount: number;
  readonly escalationCount: number;
}
```

After BA approval, add only the named ratio fields/keys and formula. This
avoids inventing a ratio or numeric zero for an undefined formula.

## 11. Service Contracts

```typescript
export class ReportCustomerProjectService {
  load(
    query: IReportQuery,
  ): Promise<readonly IReportCustomerProjectMetrics[]>;
}

export class ReportSlaTimelineService {
  load(
    query: IReportQuery,
  ): Promise<readonly IReportSlaTimelineMetrics[]>;
}
```

Both services:

- accept only an effective REP query created after resolving
  `CustomerProjectRead` or `SlaTimelineRead` respectively;
- do not mutate filter/scope/timezone;
- delegate source aggregation to the repository;
- map raw exceptions to safe report errors;
- return immutable rows;
- do not invent missing values or formulas.

## 12. ViewModel Behavior

Each report has independent state:

```typescript
type ReportCollectionResult<T> =
  | { readonly kind: "idle" | "loading" }
  | { readonly kind: "empty" }
  | { readonly kind: "ready"; readonly rows: readonly T[] }
  | { readonly kind: "error"; readonly message: string };
```

Actions:

- load on entering the report region with current applied query;
- retry with the same query;
- reset/ignore stale response when applied query changes;
- drill-down with same query and row dimension keys;
- request export through REP-3 seam without changing query.

## 13. Data Flow

Customer/Project:

```text
Scoped filter options
  → select Customer/Project/Severity
  → sanitize against current scope
  → immutable query
  → Ticket + Ticket SLA snapshot + approved Form Summary mapping
  → grouped BA metrics
  → report
  → drill-down/export with same query
```

SLA timeline:

```text
Immutable query
  → scoped Ticket identity set
  → matching Ticket SLA snapshot/events + Escalation activities
  → group Severity + SLA Definition snapshot key
  → event counts
  → ratio/bucket only after BA-OPEN-08
  → report
```

## 14. UI Contract

### Customer/Project

- Scoped Customer and Project selectors.
- Severity uses shared filter.
- Summary widget shows BA metric values only.
- Result heading/keys follow the grain supplied by the contract; production
  grain remains blocked by `BA-OPEN-17`.
- Detailed desktop/tablet report may use `DataTable`.
- Mobile uses row cards.
- Missing response/resolution values and SLA show `N/A`/`Not Configured`, not
  zero.
- Top collections display only the BA-approved number after `BA-OPEN-07`.

### SLA timeline

- Filter summary retains timezone.
- Rows/groups show Severity, SLA Definition reference and the five event counts.
- Ratio UI is a `STOP` until `BA-OPEN-08` supplies the exact contract.
- A table/list is sufficient; no chart is added.

## 15. Validation And Error Handling

| Case | Behavior |
| --- | --- |
| Customer/Project outside scope | Remove/reject before repository |
| Project does not belong to selected Customer | Reject invalid combination |
| No SLA snapshot | Count/display NotConfigured |
| Missing actual minutes | Time metric unavailable; never use zero |
| Missing TicketType/RootCause | Preserve missing source fact; `STOP` aggregate category rule; do not fabricate `Unknown` |
| No timeline events | Empty/zero event counts according to repository contract |
| Current SLA Definition changed | Historical snapshot/event result remains unchanged |
| Repository failure | Local safe error/retry |
| Filter changes during request | Ignore stale response |

## 16. Security And Performance

- Filter options and report rows use current effective Data Scope.
- Production Customer/Project and SLA Timeline action mappings remain
  `BA-OPEN-01`.
- Project key in UI is only a narrowing filter.
- Repository filters Ticket before joining/reading SLA events or Form Summary.
- Source query selects only required fields.
- No deep lookup/user expansion or full client aggregation.
- Large-source summary/Power BI/background choice is REP-4 and
  `BA-OPEN-10/12`.

## 17. Test Matrix

### Customer/Project

- Project outside scope is absent and forged key rejected.
- Ticket volume and drill-down count match.
- SLA Met/Breached/NotConfigured are distinct.
- Missing actual minutes are not zero.
- TicketType/RootCause counts are stable and deterministic.
- Current SLA Definition changes do not change snapshot metrics.

### SLA timeline

- Warning/Breach/Pause/Resume/Escalation counts.
- Only events of scoped Tickets contribute.
- Group by Severity/SLA Definition snapshot key.
- Event time formats using query timezone.
- Ratio contract/UI remains absent until approved.

### ViewModel/UI

- Independent loading/empty/error/retry.
- Same query reaches drill-down/export seam.
- Stale response ignored.
- Desktop/tablet/mobile layout.
- No chart/edit action.

## 18. BA-OPEN Gates

| Gate | Allowed | STOP |
| --- | --- | --- |
| `BA-OPEN-01` | Mock report-read capabilities with BA actors | Production action mapping |
| `BA-OPEN-03` | Deterministic mock period | Production Created/ClosedAt/event predicates |
| `BA-OPEN-07` | Preserve missing time/type/cause facts and ordered fixture counts | Time aggregate, missing-category rule, Top N and tie-break |
| `BA-OPEN-08` (closed) | Daily HCM bucket, snapshot definition dimensions, distinct TicketSLA rate và outbox cutover semantics | Không còn gap BA; rollout vẫn cần schema inspection và đặt cutover đầu ngày |
| `BA-OPEN-10` | Mock/direct repository | Production summary/background threshold |
| `BA-OPEN-12` | REP stable read models | RootCause/Form Summary/internal-field mapping |
| `BA-OPEN-14` | Preserve resolved query timezone | Choosing tenant/user precedence |
| `BA-OPEN-15` | Reuse applied Dashboard period | Choosing a separate direct-entry default |
| `BA-OPEN-17` | Closed mock grain variants | Choosing Customer/Project/pair production grain |

## 19. Completion Gate

- Customer/Project selectors and data stay in scope.
- All `REP-FR-06` metrics exist without extra score.
- Missing SLA is explicit NotConfigured.
- Timeline contains exactly the BA event types and group dimensions.
- Historical output is independent of current SLA Definition content.
- Drill-down/export seams retain the same query.
- Report failures are local.
- Responsive checkpoints pass.
- No BA-OPEN formula or chart is invented.

## 20. Handoff To Planning

The implementation plan must separate:

1. REP-0 contract corrections;
2. Customer/Project repository contract tests using SharePoint stubs;
3. Customer/Project service/ViewModel/UI;
4. SLA event repository contract tests using SharePoint stubs;
5. SLA timeline service/ViewModel/UI;
6. drill-down/export seams;
7. security/history/responsive verification.

Each task requires exact BA Trace and TDD content. BA-OPEN steps stop before
production formulas/mappings.
