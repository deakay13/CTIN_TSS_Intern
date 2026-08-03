# REP Phase 1 — Dashboard And Filter Shell Design Spec

> **Superseded:** Thiết kế mock-first này đã được thay thế bởi
> [`REP Phase 1 — SharePoint Filtered Dashboard`](./2026-07-31-rep-phase-1-sharepoint-filtered-dashboard-design.md).

> **Date:** 2026-07-30<br>
> **Design status:** Draft for user review<br>
> **Execution status:** Blocked until this design and the audited REP-0 contract are approved<br>
> **Authority:** BA-locked<br>
> **Module:** REP — Dashboard và Báo cáo

## 1. Purpose

REP-1 hiện thực phần UI/ViewModel của Operations Dashboard và bộ lọc chung
trên contract REP-0. Phase này chỉ giao `REP-FR-01`, `REP-FR-02`,
`REP-FL-01`, phần Apply của `REP-FL-02`, `REP-SC-01` và `REP-SC-02`.

Không thêm chart, insight, trend, comparison period, auto-refresh, favorite,
notification hoặc KPI ngoài danh sách BA.

## 2. Sources And Precedence

1. [`REP trong SRS hợp nhất`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-rep).
2. [`REP phased roadmap`](./2026-07-29-rep-phased-delivery-roadmap-design.md).
3. [`REP-0 audited contract design`](./2026-07-29-rep-phase-0-contract-foundation-design.md).
4. [`AGENTS.md`](../../../AGENTS.md).
5. Current source evidence under `src/features/operationsDashboard/`,
   `src/webparts/tss/composition/modules/platformModule.tsx` and
   `src/features/supportRuntime/modules/useMockPlatformRuntime.ts`.

SRS wins on product behavior. Repository patterns and this design may only
choose `TECH-MIN` implementation structure.

## 3. BA Trace

| BA source | REP-1 responsibility |
| --- | --- |
| `REP-FR-01` | KPI New, Open, In Progress, Waiting, Resolved, Closed, Critical, Unassigned, At Risk, Breached |
| `REP-FR-02` | Time, Region, Customer, Project, Team, Assignee, TicketType, Severity, Status, SLA Status filters |
| `REP-BR-01` | Effective Data Scope applied before all returned data |
| `REP-BR-02` | Dashboard default is 30 recent days; user can widen intentionally |
| `REP-BR-03` | Open excludes Closed, Cancelled and Soft Deleted |
| `REP-BR-07` | Display and navigation retain agreed tenant/user timezone |
| `REP-FL-01` | Open dashboard → default period/scope → KPI/widgets → refresh; local widget retry; KPI 0/empty |
| `REP-FL-02` | Select filter → Apply → reload with same filter/timezone |
| `REP-SC-01` | KPI cards, SLA Risk, Workload summary, Customer/Project, Saved Views; independent widget states |
| `REP-SC-02` | Filter inputs and Apply action |
| NFR 14.1 | A widget failure must not hang the WebPart |
| NFR 14.4 | Critical, At Risk, Breached, Unassigned are visually prominent |
| Project rule | Responsive checkpoints at mobile `<=768`, tablet `769–1024`, desktop `>=1025` |

## 4. Prerequisites

REP-1 starts only after the regenerated REP-0 plan produces:

- REP-owned filter, query, KPI and widget result contracts;
- `ReportFilterPolicy`;
- `ReportQueryService`;
- `ReportDashboardService`;
- mock authorization/read adapters and deterministic fixtures;
- reusable repository contract tests.

REP-1 must not compensate for a missing REP-0 contract by importing
`supportAccess`, `tickets`, `supportSla`, `supportOrganization` or other source
feature internals.

## 5. Current Repository State

The current implementation:

- exposes the root `dashboard` route at `/`;
- renders `OperationsDashboardPage`;
- accepts `ISupportAccess` and `IOperationsDashboardDataSource` directly;
- loads one ticket summary collection and computes every metric on the client;
- has one page-level loading/error state;
- excludes Resolved from active tickets, which conflicts with `REP-BR-03`.

REP-1 creates the new reporting UI beside the legacy implementation but does
not register a second route. Runtime cutover remains REP-4D. Tests may render
the new page directly before cutover.

## 6. In Scope

### 6.1 Filter draft and Apply

- Render all filter dimensions named in `REP-FR-02`.
- Default date range is the latest 30 days for Dashboard.
- Load available dimension values through the REP query/read contract after
  resolving current permission and Data Scope.
- Values outside effective scope are not selectable.
- Keep two states:
  - `draftFilter`: values currently edited;
  - `appliedFilter`: immutable values used by visible results.
- Only Apply replaces `appliedFilter` and reloads all widgets.
- Refresh reloads current `appliedFilter`; it does not reset filters.
- Reset-to-default is not added because BA did not request a Reset action.
- UI never accepts effective Data Scope clauses from URL, Saved View or form
  fields. Region/Customer/Project/Team filters only narrow already-authorized
  data.

### 6.2 KPI cards

Render exactly ten KPI cards:

1. New
2. Open
3. In Progress
4. Waiting
5. Resolved
6. Closed
7. Critical
8. Unassigned
9. At Risk
10. Breached

Rules:

- Open follows `REP-BR-03`.
- Other KPI rules come from audited REP-0 policy.
- REP-1 does not add an Open intersection to Critical/Unassigned/At
  Risk/Breached while `BA-OPEN-04` is unresolved.
- REP-1 displays the supplied Unassigned count but does not define its
  Team/Assignee predicate while `BA-OPEN-13` is unresolved.
- No data returns numeric `0`.
- Each card exposes a drill-down callback seam, but REP-1 does not implement
  the Ticket list; REP-2A supplies it.
- Critical, Unassigned, At Risk and Breached receive visual emphasis without
  inventing severity order, thresholds or animations.

### 6.3 Widget shell

`REP-SC-01` names SLA Risk, Workload summary, Customer/Project and Saved Views.
REP-1 provides a stable `ReportWidgetFrame` for these areas:

- heading from the BA report name;
- loading state;
- empty state;
- safe error and local Retry;
- ready content slot.

REP-1 must not fabricate data or show “coming soon” product messaging. Until a
later phase supplies ready content, the component is only exercised by tests
or composition and is not exposed as a second production implementation.

### 6.4 Single route

- Keep route key `dashboard` and path `/`.
- Do not create `/reports`, `/analytics` or another dashboard route.
- Do not delete the legacy page in REP-1.
- REP-4D switches the existing composition binding only after parity.

## 7. Out Of Scope

- Ticket drill-down list/detail policy: REP-2A.
- SLA Risk data UI: REP-2A.
- Workload report: REP-2B.
- Customer/Project and SLA timeline reports: REP-2C.
- Saved View and export actions: REP-3.
- CSV/Excel/PDF generation.
- SharePoint/OData adapters and summary jobs: REP-4.
- New charts or chart library usage.
- Comparison periods, trends, forecasting or recommendations.
- Auto-refresh intervals or realtime subscriptions.
- Editing Ticket, SLA, Customer, Project or permissions.

## 8. Target Architecture

```text
ReportDashboardPage
  ├── ReportFilterPanel
  ├── ReportKpiGrid
  └── ReportWidgetFrame[]
        ↓
useReportDashboardVM
        ↓
ReportDashboardService (REP-0)
        ↓
IReportAuthorizationPort + IReportReadRepository
```

Target files:

```text
src/features/reporting/
├── components/
│   ├── dashboard/
│   │   ├── ReportKpiCard.tsx
│   │   ├── ReportKpiGrid.tsx
│   │   └── ReportWidgetFrame.tsx
│   └── filters/
│       └── ReportFilterPanel.tsx
├── pages/
│   └── ReportDashboardPage.tsx
├── viewmodels/
│   └── useReportDashboardVM.ts
└── styles/
    └── ReportDashboard.module.scss
```

Tests mirror these responsibilities under `test/features/reporting/`.
Components remain top-level declarations; React components are never declared
inside another component.

## 9. ViewModel Contract

`TECH-MIN` state:

```typescript
export interface IReportDashboardViewState {
  readonly draftFilter: IReportFilterInput;
  readonly appliedFilter: IReportFilterInput;
  readonly isApplying: boolean;
  readonly filterError?: string;
  readonly snapshot?: IReportDashboardSnapshot;
}

export interface IReportDashboardViewActions {
  updateDraft(next: IReportFilterInput): void;
  apply(): Promise<void>;
  refresh(): Promise<void>;
  retryWidget(widget: ReportDashboardWidgetKey): Promise<void>;
}
```

The exact implementation may use reducer/state helpers, but the observable
behavior is fixed:

- initial load applies the default 30-day filter once;
- Apply sends one immutable filter snapshot to the dashboard service;
- all widget results in one snapshot reference the same effective query;
- a stale response cannot replace results from a newer Apply;
- refresh keeps current applied values;
- errors are safe Vietnamese messages without raw adapter details.

`retryWidget` may call a narrow service method or reload the whole same-query
snapshot internally. It must not alter filters or broaden scope.

## 10. Data Flow

```text
Open existing dashboard route
  → resolve DashboardRead capability
  → create default 30-day draft/applied filter
  → load scoped filter options
  → sanitize applied filter
  → create immutable ReportQuery
  → load KPI and widget results with that query
  → settle each widget independently
  → render KPI 0 / widget empty / widget error as applicable

Edit filter
  → update draft only
  → Apply
  → validate date range
  → sanitize values against scoped options
  → create next immutable query generation
  → reload all results
  → ignore earlier generation if it completes later
```

## 11. UI Contract

### Desktop `>=1025px`

- Keep existing `PageLayout`.
- Header contains existing page title/description and Refresh.
- Filter controls use a sidebar or clearly separated filter area as required by
  `REP-SC-01`; no new navigation entry.
- KPI cards form a readable grid.
- Report widget frames follow the KPI section.

### Tablet `769–1024px`

- Filter area and results remain usable without horizontal page overflow.
- KPI grid reduces columns.
- Detailed table behavior belongs to the later report phase.

### Mobile `<=768px`

- Filter controls stack vertically.
- KPI cards and widget frames become a single-column card/list.
- The future “Lưu bộ lọc” action has a composition slot but is not shown until
  REP-3 supplies the BA-required Saved View action.
- Touch targets and labels remain readable.

### Accessibility

- KPI cards have accessible metric names and values.
- Error uses alert semantics; loading/empty use status semantics.
- Apply and Refresh are real buttons with disabled/loading states.
- Color is not the only signal for Critical/Unassigned/At Risk/Breached.

Accessibility is `TECH-MIN` quality, not an additional workflow.

## 12. Validation And Error Handling

| Case | Required behavior |
| --- | --- |
| Invalid/inverted time range | Do not call report repository; show filter validation |
| Filter value outside scope | Remove/reject before query; never broaden results |
| Dashboard permission denied | Stop before repository; render forbidden state |
| One widget fails | Preserve every other widget result; local Retry |
| All results empty | KPI `0`; report frames use empty state |
| Refresh fails | Preserve existing applied filter; show safe error |
| Apply A finishes after Apply B | Ignore A using generation identity |
| Raw adapter error | Map to safe message; no stack/OData details |

## 13. Security

- Only the authorization adapter supplies current Data Scope.
- UI filter values always AND with effective scope.
- No scope clause is serialized into location/history.
- No client-side full-list load is allowed as a fallback.
- Denied authorization does not call the read repository.
- REP-1 does not hard-code a Dashboard action code; production mapping remains
  `BA-OPEN-01`.

## 14. Test Matrix

### ViewModel

- Initial load uses deterministic default 30 days.
- Apply uses the current draft and updates applied state only after validation.
- Refresh keeps applied filter.
- Same query snapshot reaches every widget.
- One widget error does not remove successful widgets.
- Older generation is ignored.
- Deny stops repository calls.
- Raw error is safe.

### Components

- Exactly ten BA KPI cards render.
- KPI zero renders `0`.
- Critical/Unassigned/At Risk/Breached have non-color emphasis markers.
- Filter panel includes every `REP-FR-02` dimension and no extra dimension.
- Apply disabled while invalid/in flight.
- Each widget covers loading, empty, ready, error and retry.

### Responsive checkpoints

Render/check at:

- `390×844` mobile;
- `820×1180` tablet;
- `1440×900` desktop.

Assertions verify stacking/grid behavior and absence of horizontal page
overflow. These sizes are test fixtures for the project breakpoints, not new BA
requirements.

### Architecture

- `reporting` has no imports from source feature internals.
- No second route registration.
- No new dependency or chart package.

## 15. BA-OPEN Gates

| Gate | Allowed before resolution | Forbidden before resolution |
| --- | --- | --- |
| `BA-OPEN-01` dashboard action code | Mock `DashboardRead` capability | Production ADM action mapping |
| `BA-OPEN-03` metric time basis | UI/service against deterministic REP-0 mock query | Production Created/ClosedAt/event query formula |
| `BA-OPEN-04` KPI population | Display values supplied by audited contract | Adding Open intersection in UI/service |
| `BA-OPEN-13` Unassigned predicate | Display fixture count | Defining Team/Assignee production predicate |
| `BA-OPEN-14` timezone source | Display resolved fixture timezone | Choosing tenant/user precedence |

## 16. Completion Gate

REP-1 design is satisfied when:

- all `REP-FR-01/02` UI behaviors above have tests;
- ten KPI cards match the REP-0 audited contract;
- Apply/Refresh use one immutable filter/query snapshot;
- widget states are independent;
- no extra chart/action/report exists;
- mobile/tablet/desktop checkpoints pass;
- only one production dashboard route remains registered;
- no source-feature internal import is added;
- unresolved BA-OPEN items remain explicit and are not guessed.

## 17. Handoff To Planning

The implementation plan must:

- use TDD and exact file paths;
- include a `BA Trace` block in every task;
- show complete test/code snippets, commands and expected failure/pass;
- preserve the legacy production route until REP-4D;
- contain explicit `STOP` steps for `BA-OPEN-01/03/04/13/14`;
- not add UI or behavior outside this design.
