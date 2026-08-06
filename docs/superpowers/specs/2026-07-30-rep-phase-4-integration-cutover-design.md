# REP Phase 4 — Integration, Performance, Security And Cutover Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** Historical baseline; rebaselined by
> `2026-08-01-rep-2-3-4-three-lane-delivery-design.md`<br>
> **Execution status:** Superseded for current-state tracking; use the Lane C
> Task 8 report and retained Phase 4 evidence. Signed-in tenant timing and
> manual tenant acceptance remain open.<br>
> **Authority:** BA-locked<br>
> **Module:** REP — Dashboard và Báo cáo

## 1. Purpose

REP-4 replaces REP mock ports with verified production adapters and proves that
the implemented REP behavior remains scoped, consistent and query-safe.

REP-4 is divided into four mandatory delivery gates:

1. `REP-4A` — adapter readiness;
2. `REP-4B` — query and performance;
3. `REP-4C` — security and consistency;
4. `REP-4D` — production cutover.

Each gate requires its own implementation plan and review checkpoint. A
lower-tier implementation model must not combine all four gates into one task
or continue past a `STOP` condition.

REP-4 does not add a new report, KPI, filter, list, action, workflow, cache,
telemetry product, feature flag or background service. It only integrates and
verifies behavior already owned by REP-0 through REP-3.

## 2. Sources And Precedence

1. [`REP SRS`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-rep).
2. [`REP SharePoint Lists`](../../../.docs/documents/tss-rep-sharepoint-lists-srs-v2.md).
3. [`REP roadmap and BA-OPEN registry`](./2026-07-29-rep-phased-delivery-roadmap-design.md).
4. [`REP-0 audited contract`](./2026-07-29-rep-phase-0-contract-foundation-design.md).
5. Approved REP-1, REP-2A, REP-2B, REP-2C and REP-3 designs.
6. [`AGENTS.md`](../../../AGENTS.md).

If repository code, an older REP plan or a mock fixture conflicts with the SRS,
the SRS wins. If the SRS allows more than one product-observable answer, the
corresponding `BA-OPEN` gate wins and implementation stops before choosing an
answer.

## 3. BA Trace

| BA source | REP-4 responsibility |
| --- | --- |
| `REP-FR-01` to `REP-FR-09` | Verify production adapters preserve behavior already delivered by their primary phase |
| `REP-FR-10` | Default 30 days, indexed filters, pagination, minimum select, no deep expansion, no full client aggregation above threshold |
| `REP-BR-01` | Enforce effective Data Scope in KPI, list and export source queries |
| `REP-BR-02` | Keep default 30 days/current period; expansion is initiated by the user |
| `REP-BR-04` | Read SLA KPI from Ticket SLA snapshot/events |
| `REP-BR-05` | Preserve filter and timezone for drill-down |
| `REP-BR-06` | Stop synchronous export above the approved limit; narrow or use approved background report |
| `REP-BR-07` | Preserve agreed tenant/user timezone |
| `REP-BR-08` | Do not load a large complete list into SPFx for client aggregation |
| `REP-BR-09` | Enforce Saved View owner/share rules |
| `REP-FL-01` to `REP-FL-05` | Run production-like integration journeys without changing their business steps |
| `REP-SC-01` to `REP-SC-03` | Preserve one Operations Dashboard, detail/report actions and export confirmation |
| Data Contract | Use only the listed REP source lists/fields after internal-name verification |
| NFR 14.2 | Service authorization, safe error handling, no sensitive error detail |
| Success criterion 2.4 | Operations Dashboard loads in at most 5 seconds with the default filter when data is indexed and paged |
| NFR 14.1 | Ticket-list production target is at most 5 seconds under default filter with at least 50 concurrent users |
| NFR 14.6 | Do not execute a background job inside SPFx |

No other numeric REP response-time target may be invented.

## 4. Current Repository Facts

The implementation plan must begin by rechecking these facts because they may
change before execution:

- `platformModule.tsx` already binds `ReportDashboardPage` at `/`.
- `SharePointReportRepository` and REP-1 filters already use real SharePoint.
- REP-4A verifies the summary/detail/Saved View/export adapters.
- REP-4B proves query bounds and response-time evidence.
- REP-4C proves denial and cross-report identities.
- REP-4D verifies the unique production binding; it does not create another cutover.
- `ListRepository` supports first-page query and continuation through
  `nextLink`.
- `MAX_SHAREPOINT_PAGE_SIZE` is currently `5000`; REP production queries must
  use a page size smaller than `5000` according to repository rules.
- existing ticket/config schemas do not contain every field required by the
  REP Data Contract.

These are implementation constraints, not BA requirements. REP-4 may change
only the smallest composition/adaptation surface needed for REP and must
preserve unrelated work.

## 5. Dependency Boundary

### 5.1 REP owns

- REP public domain/read models;
- REP query and policy contracts;
- SharePoint-to-REP mapping inside a composition adapter;
- Saved View persistence adapter;
- export adapter for an approved format/path;
- query evidence and contract/security/consistency suites;
- replacement of the REP dashboard binding after all gates pass.

### 5.2 Source modules own

| Owner | Required production input |
| --- | --- |
| ADM | Effective permission result, Data Scope, Support Team identity and production action mapping |
| TKT | Ticket fields, assignment, TicketType, activities/worklogs and Ticket detail route |
| SLA | Ticket SLA snapshot/status and SLA event history |
| MDM | Region, Customer, Project and Severity dimensions |
| FRM/TKT resolution | RootCause value or approved resolved-form projection |
| Host runtime/composition | A supported way to construct production adapters with `WebPartContext` |
| Background integration owner | Optional accepted request/result contract for above-limit report generation |

REP must not import private repositories, services or models from these
features. A production composition adapter may consume approved public
contracts or verified SharePoint list contracts and map them to REP-owned
models.

### 5.3 Hard integration boundary

REP-4A through REP-4C may construct and test production adapters independently
of the live route.

`REP-4D` must stop if the host runtime still rejects the SharePoint data source
or cannot provide `WebPartContext` through an approved production composition
seam. REP must not:

- enable a partially mock production runtime;
- implement SharePoint adapters for ADM/TKT/SLA/MDM/FRM as a REP side effect;
- silently fall back from a failed production REP adapter to mock data;
- add a second production dashboard route;
- add an unapproved environment flag to bypass the host-runtime gate.

## 6. Target Adapter Architecture

```text
OperationsDashboardPage / REP ViewModels
  → REP services and policies
    → REP public ports
      → production composition adapters
        ├── ADM authorization/Data Scope contract
        ├── SharePoint list queries
        ├── Saved View persistence
        ├── browser CSV/Excel export
        └── browser print-friendly PDF preview
```

Target composition area:

```text
src/webparts/tss/composition/reporting/
├── AdmReportAuthorizationAdapter.ts
├── SharePointReportReadAdapter.ts
├── SharePointSavedViewAdapter.ts
├── ReportSharePointSchema.ts
├── ReportODataQueryBuilder.ts
├── ReportSharePointMapper.ts
├── BrowserReportExportAdapter.ts
├── createSharePointReportingRuntime.ts
└── __tests__/
    ├── adapters.contract.test.ts
    ├── queryBuilder.test.ts
    ├── mapper.test.ts
    └── savedViewPayload.test.ts
```

The exact file set may be reduced when one file remains single-purpose. The
implementation must not create empty architectural folders or generic
`Part1`/`Part2` files.

REP feature code remains under:

```text
src/features/reporting/
```

Cross-source internal field mapping remains at the composition boundary. It
must not leak SharePoint item shapes into REP ViewModels/components.

## 7. REP-4A — Adapter Readiness

### 7.1 Objective

Provide production adapter implementations that pass the same public-contract
suite as REP mocks, without binding them to the production route.

### 7.2 Discovery checklist

Before writing a field constant, mapper or payload:

1. identify the configured target site and exact list title;
2. read the actual SharePoint list field metadata;
3. record display name, internal name, type, required, indexed and lookup
   target for every used field;
4. verify Person field representation for read and write;
5. verify Lookup field select/expand and write payload;
6. verify Choice values and casing;
7. verify DateTime values and timezone interpretation;
8. compare the discovered schema to the BA Data Contract;
9. record every mismatch as a `STOP`, not a guessed alias;
10. add mapper/query tests using captured, sanitized item shapes.

No field may be inferred solely from a display name or an existing unrelated
schema constant.

### 7.3 Required source mapping

| REP need | BA source | Adapter rule |
| --- | --- | --- |
| Status, Severity, Project, Customer, Team, Assignee, Created, ClosedAt | `TSS_Tickets` | Map verified internal fields to REP ticket facts; do not derive Unassigned until `BA-OPEN-13` |
| On Track/At Risk/Breached/Met and actual minutes | `TSS_TicketSLA` | Read snapshot; do not recompute from current definition |
| Warning/Breach/Pause/Resume events | `TSS_TicketSLAEvents` | Preserve stored event type/time/version references available in approved contract |
| Escalation and Worklog duration | `TSS_TicketActivities` | Filter by verified ActivityType; Worklog filters `OccurredAt` in the half-open period; missing duration remains unavailable |
| Customer/Project/Severity labels | MDM source contract | Map identifiers only after source contract is verified |
| TicketType/RootCause | TKT or FRM/TKT resolution contract | `STOP` until the source field/projection is approved |
| Saved View fields | `TSS_ReportSavedViews` | Use only ViewName, Owner, ReportType, FilterJson, SharedScope |
| Large-data summary | `TSS_ReportSummary` | Use only after the summary producer, dimensions and freshness contract are approved |

The REP Data Contract names only some fields needed to join records, such as
Ticket identifiers and event timestamps. Missing join/source fields are
`BA-OPEN-12`; the adapter must not invent them.

### 7.4 Authorization adapter

The adapter implements REP capabilities defined by the audited REP-0 contract:

- `DashboardRead`;
- `DrilldownRead`;
- `SlaRiskRead`;
- `WorkloadRead`;
- `CustomerProjectRead`;
- `SlaTimelineRead`;
- `Export`;
- `SavedViewManage`;
- `SavedViewShare`.

Only `Export` has the BA-locked action code `report.export`.

For all other capabilities:

- use an ADM-approved production mapping;
- deny by default when the mapping/result is absent;
- do not manufacture a new report/Saved View action code;
- do not query REP data after denial.

The authorization result provides effective scope to the REP query service.
Components and URL/navigation state never provide effective scope.

### 7.5 Read adapter

The production read adapter must:

- accept only REP `IReportQuery`/continuation contracts;
- translate normalized filter plus effective scope into source query clauses;
- return REP read models, never raw SharePoint items;
- keep pagination continuation opaque to the UI;
- keep snapshot/event values unchanged except type/timezone mapping;
- abort supported in-flight reads when the REP ViewModel supplies a signal;
- return safe domain failures without exposing raw response bodies in UI.

### 7.6 Saved View adapter

The production Saved View adapter must:

- always derive Owner from the current authorized principal;
- list only personal/shared views permitted by the approved ADM/share contract;
- persist only the five BA Data Contract fields;
- use the verified User-field payload;
- preserve `SharedScope` as opaque until `BA-OPEN-11` is resolved;
- support owner-restricted update through service enforcement;
- never persist effective Data Scope inside `FilterJson`.

Duplicate name is enforced per owner. The exact comparison normalization must
remain at `BA-OPEN-02` if BA has not approved it.

### 7.7 Export adapter

The production synchronous export pipeline may implement:

- CSV;
- Excel (`.xlsx`).
- browser print-friendly PDF payload.

Production output binding also waits for the approved per-ReportType
projection in `BA-OPEN-16`. Before that, the adapter may pass artifact-format
tests with a test-only fixture projection. The print payload is browser-only:
it carries the already-authorized projection from REP-3 and must not issue a
wider source query of its own. Background generation remains unbound.

### 7.8 REP-4A tests

- mock and production adapters run the same applicable REP contract suite;
- every used internal field is present in a verified schema fixture;
- invalid Choice/Person/Lookup/DateTime values fail mapping safely;
- missing SLA/worklog values are not converted to zero;
- permission denial stops all data and Saved View repository calls;
- Saved View payload contains exactly approved fields;
- CSV/Excel adapters create valid declared artifacts;
- print payload uses the same formula-safe projected dataset and column order;
- 1,000 rows succeeds and 1,001 rows creates no output or preview;
- no production adapter imports a private source-feature implementation.

### 7.9 REP-4A completion gate

- All required production adapters compile and pass isolated contract tests.
- Field/source discovery evidence exists for every mapped value.
- All source mismatches are explicit `STOP` items.
- Adapters are not yet bound to the production route.
- No unresolved BA action/source/encoding is hard-coded.

## 8. REP-4B — Query And Performance

### 8.1 Objective

Prove that each production query uses Data Scope, indexed filters and
pagination without a large client-side full scan.

### 8.2 Mandatory query order

```text
Validate user filter
  → resolve authorization/effective Data Scope
  → choose approved time basis for the requested metric/report
  → build scope AND filter clauses
  → choose minimum select/required shallow expand
  → apply deterministic order
  → request page size < 5000
  → follow opaque nextLink only when the use case requests another page
  → map page to REP read model
```

No repository method may accept an effective-scope clause originating from UI,
Saved View JSON, URL state or export form input.

### 8.3 Query rules

- Apply default 30 days/current period when the user has not expanded time.
- Use only verified indexed fields for primary narrowing.
- Do not use OData `ne` against large-list production queries.
- Do not set `$top >= 5000`.
- Do not call `getAllItems` for a large reporting aggregation.
- Select only fields required for the current projection.
- Avoid deep lookup/user expansion.
- Use deterministic ordering compatible with continuation.
- Treat `nextLink` as an opaque server result.
- Reapply/revalidate authorization when a new report/export operation begins.
- Use the timezone already resolved by the approved tenant/user precedence;
  do not select it inside the query builder.
- Build KPI, drill-down and export from the same approved metric/query
  semantics, not independent ad hoc filters.

### 8.4 Query families

The plan must provide a query snapshot/evidence case for:

| Query family | Required evidence |
| --- | --- |
| Dashboard KPI | Default period, effective scope, required status/SLA fields only |
| Drill-down | Same normalized filter/timezone/metric predicate plus page/order |
| SLA Risk | Snapshot status plus approved ordering fields |
| Workload | Ticket indexed narrowing; Worklog `ActivityType`/`OccurredAt` narrowing; no missing-duration zero |
| Customer/Project | In-scope dimension narrowing and approved time basis |
| SLA timeline | Event-type/time narrowing and stored event time |
| Saved Views | Owner/share narrowing using verified indexed fields |
| Export count/data | Same immutable query semantics for both operations |

If a BA-OPEN formula/order/source is unresolved, evidence ends at a typed query
seam and does not assert a production clause.

### 8.5 Summary/background decision

The SRS allows `TSS_ReportSummary` or Power BI for large data and a background
report above the export limit. REP-4 must not choose or build one without an
approved producer/integration contract.

Allowed before approval:

- UI outcome instructing the user to narrow the filter at the configured
  1,000-row synchronous limit.

Not allowed before approval:

- generating `MetricJson` in the browser;
- inventing summary dimensions/freshness/rebuild rules;
- running a long background loop inside SPFx;
- adding a background report without an approved integration contract.

### 8.6 Performance verification

Required evidence:

- emitted query snapshots show indexed clauses, minimum select, shallow expand
  and page size below `5000`;
- spies prove no large-report path calls an all-items/full-scan helper;
- continuation tests prove later pages keep the effective scope;
- a production-like ticket-list performance test uses the BA NFR target:
  default filter, at least 50 concurrent users, response at most 5 seconds;
- a production-like Operations Dashboard test uses the BA success criterion:
  default filter, indexed/paged data and response at most 5 seconds.

The performance harness must use sanitized test data and must not write to
production lists.

### 8.7 REP-4B completion gate

- Every production query family has testable query evidence.
- Page size is below `5000`.
- No large path uses OData `ne` or client full scan.
- Ticket-list NFR and Operations Dashboard success-criterion evidence pass in
  the approved production-like environment.
- Summary/background paths remain gated when integration is not approved.
- All time-basis and formula `BA-OPEN` items remain unresolved rather than
  guessed.

## 9. REP-4C — Security And Consistency

### 9.1 Objective

Prove that replacing mocks with real adapters does not widen access or change
REP result semantics.

### 9.2 Scope test matrix

Run allowed and denied cases for every ADM scope type approved by the REP-0
contract:

- All;
- Region;
- Support Team;
- Project;
- Customer;
- Own;
- Assigned;
- Participating.

For each scope, verify as applicable:

- dashboard facts;
- filter option visibility;
- KPI count;
- drill-down rows and continuation pages;
- SLA Risk;
- Workload team/engineer;
- Customer/Project selection;
- SLA timeline;
- Saved View list/restore;
- export count/file.

An unsupported source mapping for a scope is a `STOP`; it is not mapped to a
broader scope.

### 9.3 Denied-path assertions

- No authorization result means no report repository call.
- Unknown capability mapping denies access.
- Out-of-scope filter value is removed/rejected before source query.
- Out-of-scope Ticket detail still depends on the Ticket detail policy.
- A Saved View never restores its historical effective scope.
- Non-owner Saved View update does not write.
- Share denial does not persist `SharedScope`.
- Export denial stops before count and file generation.
- Raw SharePoint response/error details do not appear in UI.

### 9.4 Consistency identities

The plan must prove these identities using the same approved metric semantics:

```text
KPI count
  = total rows represented by its complete drill-down

Export row count
  = rows written to the synchronous file

Applied filter/timezone/effective scope
  = filter/timezone/effective scope used by KPI, drill-down and export

Saved View restore
  = stored sanitized filter intent + current authorization/current scope
```

For paged drill-down, “complete” means all continuation pages in the controlled
test fixture, not a production full-list fetch.

### 9.5 Snapshot/history assertions

- SLA status and actual time use stored Ticket SLA values.
- SLA timeline uses stored events and event time.
- A newer SLA Definition version does not rewrite a historical REP fixture.
- Missing SLA remains `NotConfigured`.
- Missing Worklog duration remains unavailable.
- No production adapter recalculates historical SLA from the current
  definition.

### 9.6 REP-4C completion gate

- Mock and production-adapter contract suites agree.
- All approved Data Scope types pass positive and leakage cases.
- KPI/drill-down/export consistency passes.
- Saved View re-scope and owner/share negative paths pass.
- Snapshot/history assertions pass.
- No denied path reaches a source repository or file writer.

## 10. REP-4D — Production Cutover

### 10.1 Objective

Replace the REP mock/legacy dashboard binding with the verified reporting
runtime while preserving the existing Operations Dashboard route.

### 10.2 Preconditions

All conditions must be true:

- REP-0 through REP-3 completion gates pass.
- REP-4A, REP-4B and REP-4C pass with retained evidence.
- Host runtime can construct the production REP adapters with
  `WebPartContext`.
- ADM provides approved production mappings for required capabilities.
- Required TKT/SLA/MDM/FRM source contracts and internal fields are verified.
- Required BA-OPEN items for the production behavior being enabled are
  resolved.
- Production configuration uses an approved SharePoint runtime path.

If any condition is false, `STOP`; do not bind the route.

### 10.3 Binding rule

After cutover:

- `/` remains the existing Operations Dashboard route;
- `platformModule.tsx` has exactly one dashboard page binding;
- that binding receives REP public ports/runtime, not the legacy
  `operationsDashboardDataSource`;
- the production REP route has no mock adapter or fixture dependency;
- a production adapter failure shows the approved safe local widget/page
  state and never substitutes mock data;
- other feature routes are not refactored as part of REP cutover.

### 10.4 Legacy handling

Legacy `src/features/operationsDashboard` code may be retired only after:

1. route binding uses `src/features/reporting`;
2. equivalent BA behavior passes cutover tests;
3. repository search proves no remaining runtime/test consumer requires the
   legacy symbol;
4. deletion scope is reviewed separately.

REP-4D must not delete legacy files merely because the new page compiles.

### 10.5 Rollback

Before the binding change, record the exact previous composition binding and
the files changed by cutover. Rollback means restoring that reviewed binding
change; it is not a second runtime route, silent mock fallback or permanent
product feature.

The implementation plan must not perform Git reset/checkout or repository state
changes. It documents the reversible code binding only.

### 10.6 Cutover verification

- production build/typecheck/lint applicable to the repository;
- focused REP unit, contract, adapter, security and consistency suites;
- production-like query/performance evidence from REP-4B;
- one dashboard route and one dashboard binding;
- no mock dependency reachable from production REP composition;
- deep link/navigation to Ticket detail retains the existing route contract;
- loading/empty/error/retry for independent widgets;
- responsive checkpoints at `390×844`, `820×1180`, `1440×900`;
- no raw error, scope clause or SharePoint schema detail exposed in UI.

### 10.7 REP-4D completion gate

- Production REP path uses verified adapters.
- Existing route remains unique.
- No production mock fallback exists.
- All applicable BA-OPEN gates are resolved or the related optional path
  remains disabled.
- Verification evidence is attached to the handoff.
- Legacy retirement, if requested, is separately reviewed and verified.

## 11. Explicit In Scope

- Internal-field and payload discovery for REP-used source fields.
- ADM-to-REP capability/scope adapter.
- Production REP read and Saved View adapters, plus synchronous CSV/Excel
  adapters after `BA-OPEN-16`.
- Query builders, mappers and contract tests.
- Indexed/select/pagination/no-full-scan evidence.
- Security leakage and consistency tests.
- Existing Operations Dashboard composition replacement after gates pass.
- Browser print-friendly PDF binding through the shared export pipeline; any
  background/summary adapter still requires its own approved integration
  contract.

## 12. Explicit Out Of Scope

- New KPI/report/filter/dimension.
- New SharePoint list or Data Contract field.
- New action code or Permission Set.
- New Data Scope semantics.
- Rebuilding ADM/TKT/SLA/MDM/FRM production runtimes.
- Recalculating SLA from current definition.
- Defining RootCause/TicketType storage without its owner contract.
- Defining `SharedScope` syntax.
- Building Power Automate, Power BI or summary producer without an approved
  integration request.
- Background execution inside SPFx.
- Numeric performance targets not present in BA/NFR.
- New cache, telemetry product or feature-flag system.
- A second dashboard route or silent mock fallback.
- Refactor of unrelated modules.

## 13. BA-OPEN Gate Matrix

| Gate | 4A | 4B | 4C | 4D |
| --- | --- | --- | --- | --- |
| `BA-OPEN-01` dashboard/report action | Capability interface only | Denied query test | Unknown mapping denies | `STOP` production dashboard binding |
| `BA-OPEN-02` Saved View actions/duplicate semantics | Adapter seam only | Owner-index query evidence | Owner/share negative tests | `STOP` Saved View production mutation/share |
| `BA-OPEN-03` (partial) metric time basis | Source dates mapped | `GO` REP-2B cutoff state, `ClosedAt` and Worklog `OccurredAt` clauses; `STOP` other final metric clauses | Fixture identities only where approved | `GO` REP-2B; `STOP` affected remaining reports |
| `BA-OPEN-04` subset semantics | Map facts only | `STOP` Critical/Unassigned/AtRisk/Breached clauses | No invented Open intersection | `STOP` affected KPI production binding |
| `BA-OPEN-05` (closed) SLA Risk population/order | Map Ticket SLA snapshot/status and `SeverityId/Level` | Reconstruct only `At Risk`/`Breached`; sort remaining time, Level, Project, Ticket ID | Test zero-clamped remaining time and deterministic pagination | `GO` production behavior; no independent Overdue formula |
| `BA-OPEN-06` (closed) workload overdue/missing duration | Map Ticket SLA snapshot/events and Ticket status activities | `GO` distinct active `Breached` count at `toExclusive`; `GO` Worklog `SUM`, no-Worklog `0`, group unavailable for missing/negative/invalid duration | Missing duration remains unavailable and renders `—` | `GO` Workload behavior |
| `BA-OPEN-07` time aggregate/Top | Preserve source values | `STOP` final aggregate/order | Missing remains unavailable | `STOP` affected Customer/Project behavior |
| `BA-OPEN-08` (closed) timeline ratio/bucket | Map SLA event, TicketSLA snapshot, SLA Definition version và SLA notification outbox | `GO` daily bucket `Asia/Ho_Chi_Minh`; distinct TicketSLA numerator/eligible denominator | Pre/giao cắt outbox cutover: escalation unavailable, không là `0` | `GO` sau schema inspection, outbox runtime và cutover đầu ngày |
| `BA-OPEN-09` (closed) PDF path | Browser print-friendly payload | Same authorized normalized query/projected columns | Preview and print cleanup tests | `GO` browser PDF; `STOP` server/Power Automate PDF |
| `BA-OPEN-10` (closed) limits/background | Injected `1000` configuration | Count before load with same immutable query | 1,000/1,001 and narrow-filter tests | `GO` synchronous limit; `STOP` background integration |
| `BA-OPEN-11` SharedScope encoding | Opaque string only | Verified indexed field only | Cannot grant scope by itself | `STOP` shared selector/encoding |
| `BA-OPEN-12` internal/source mappings | Mandatory discovery `STOP` | No query without mapping | No leakage claim without mapping | `STOP` affected adapter/cutover |
| `BA-OPEN-13` Unassigned predicate | Map Team/Assignee facts only | `STOP` final predicate | Fixture population only | `STOP` affected KPI/drill-down |
| `BA-OPEN-14` timezone source | Accept resolved timezone | Preserve it in query | Verify same value end-to-end | `STOP` tenant/user precedence |
| `BA-OPEN-15` non-dashboard default | Reuse applied Dashboard period | No separate default query | Same-query checks only | `STOP` direct-entry default |
| `BA-OPEN-16` export schema/row meaning | Test-only projection seam | Count/data query seam only | Fixture artifact consistency | `STOP` production file binding |
| `BA-OPEN-17` Customer/Project grain | Map facts for closed variants | `STOP` production grouping | Fixture identities per variant | `STOP` report/export binding |

## 14. Four Required Implementation Plans

After this design and all preceding REP designs are approved, create exactly
these planning artifacts:

1. `docs/superpowers/plans/2026-07-30-rep-phase-4a-adapter-readiness.md`
2. `docs/superpowers/plans/2026-07-30-rep-phase-4b-query-performance.md`
3. `docs/superpowers/plans/2026-07-30-rep-phase-4c-security-consistency.md`
4. `docs/superpowers/plans/2026-07-30-rep-phase-4d-cutover.md`

Every task in every plan must contain:

- `BA Trace`;
- exact files/symbols;
- the test written or updated;
- the smallest implementation action;
- verification command and expected observation;
- applicable `BA-OPEN`;
- an explicit `STOP` before any unresolved production decision.

Plans must not include `git add`, commit, push, merge, rebase or PR creation.

## 15. Design Completion Gate

This design is ready for planning only when:

- all 4A–4D responsibilities are distinct;
- source ownership and REP ownership do not overlap;
- current runtime blockers are explicit;
- every production mapping/query decision is BA-traced or BA-OPEN;
- browser print-friendly PDF is explicitly selected; no background/summary path
  is silently selected;
- security/consistency identities are testable;
- cutover preserves one route and prohibits mock fallback;
- no behavior outside the REP BA document has been introduced.

## 16. Handoff To Planning

Do not create the four plans yet. First:

1. self-audit the full REP roadmap and REP-0 through REP-4 designs;
2. correct any BA drift;
3. obtain user approval for the design set;
4. invoke the writing-plans workflow;
5. regenerate the paused REP-0 plan and create plans for REP-1, REP-2A,
   REP-2B, REP-2C, REP-3 and REP-4A–4D.
