# TKT Phase 1 — Search And Queue Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** Draft from the user-approved design; awaiting consolidated document review<br>
> **Execution status:** Blocked until TKT-0 contract is reviewed and implemented<br>
> **Authority:** BA-locked<br>
> **Module:** TKT — Vòng đời Ticket

## 1. Purpose

TKT-1 giao phần read-only của TKT-FR-10 và TKT-SC-01: Search, My Tickets,
Team Queue, All Tickets, SLA Risk và Pending Approval trên cùng một query
contract có Data Scope và pagination.

Phase này không tạo hoặc sửa Ticket. Nó không được tải toàn bộ Ticket về trình
duyệt rồi lọc.

## 2. Sources And Precedence

1. [`TKT trong SRS`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-tkt).
2. [`TKT Data Contract`](../../../.docs/documents/tss-tkt-sharepoint-lists-srs-v2.md).
3. [`TKT roadmap`](./2026-07-30-tkt-phased-delivery-roadmap-design.md).
4. [`TKT-0 contract`](./2026-07-30-tkt-phase-0-contract-foundation-design.md).
5. [`AGENTS.md`](../../../AGENTS.md).
6. Current `TicketQueue`, list page, `useTicketListVM` and mock data source for
   layout/reference evidence only.

SRS thắng current queue behavior.

## 3. BA Trace

| BA source | TKT-1 responsibility |
| --- | --- |
| `TKT-FR-10` | Search/filter by code, status, SLA, Customer, Project, SN, Team, Assignee, time |
| `TKT-FR-10` validation | Data Scope, indexed filters, pagination, no full scan |
| `TKT-FR-10` derived acceptance | My Tickets Assigned/Participating; Team Queue constrained by allowed team/region/project |
| `TKT-SC-01` | Route/navigation contract, Search, core columns/cards and five tabs |
| `TKT-SC-01` responsive | Desktop sidebar/table; mobile compact list and Create Ticket action |
| NFR 14.1 | Default-filter Ticket list `≤5 giây`, minimum `50` concurrent users; indexed/minimal select/pagination/no full scan/deep expansion |
| NFR 14.4–14.5 | SharePoint Page/Teams desktop stability; My Tickets/Team Queue/SLA Risk within three steps; query failure does not break page and has retry |
| Project rule | Mobile/tablet/desktop checkpoints |

## 4. Prerequisites

TKT-0 must provide:

- canonical Ticket status/channel;
- immutable Ticket query and page result;
- `TicketReadPort`;
- `TicketAuthorizationPort`;
- effective Data Scope contract;
- deterministic paged fixtures;
- safe error categories;
- `TKT-BA-OPEN-018` guard.

TKT-1 must not add missing fields or production predicates to TKT-0.

## 5. In Scope

### 5.1 Queue modes

Render exactly:

1. `My Tickets`;
2. `Team Queue`;
3. `All Tickets`;
4. `SLA Risk`;
5. `Pending Approval`.

The label/order comes from TKT-SC-01. Default selected tab and visibility rule
for All Tickets remain `TKT-BA-OPEN-018`.

### 5.2 Search and filters

The query UI/service must represent:

- Ticket code;
- Status;
- SLA;
- Customer;
- Project;
- Device/SN;
- Team;
- Assignee;
- time.

TKT-SC-01 additionally requires TicketCode/Subject in displayed result. Search
semantics for Subject versus code are not expanded beyond BA; a production
contains/prefix/exact predicate must not be guessed.

### 5.3 Result projection

Visible result must be sufficient for TKT-SC-01:

- TicketCode;
- Subject;
- Assignee;
- SLA;
- Status.

Additional identifiers may exist internally for navigation and stable React
keys as `TECH-MIN`. Do not expose extra business columns unless another BA
contract requires them.

### 5.4 Paging

- Initial load asks for one bounded page.
- Next/previous or continuation action requests another page through the port.
- Continuation token is opaque to UI.
- Filter/tab/search change resets paging.
- An older response cannot replace a newer query generation.
- No fallback may call `getAll()` or increase `$top` to list threshold.

### 5.5 Scope behavior

- Authorization/Data Scope resolves before read.
- Effective scope is passed to `TicketReadPort`.
- User filter only narrows effective scope.
- My Tickets returns Assigned or Participating facts within effective scope.
- Team Queue returns only allowed Team/Region/Project facts.
- All Tickets still obeys effective Data Scope.
- Denied access does not call Ticket query.

UI hiding is not a security boundary.

## 6. ViewModel Contract

Suggested `TECH-MIN` observable state:

```typescript
interface ITicketQueueViewState {
  readonly selectedQueue: TicketQueueMode;
  readonly draftCriteria: ITicketQueryCriteria;
  readonly appliedQuery: ITicketQuery;
  readonly page?: ITicketPage;
  readonly isLoading: boolean;
  readonly error?: TicketSafeError;
}
```

Required actions:

- select queue;
- update draft search/filter;
- apply criteria;
- navigate page/continuation;
- retry;
- open Ticket detail;
- invoke existing Create Ticket navigation on mobile when permitted by
  composition.

Exact debounce/apply interaction is not specified by BA. Implementation plan
must not invent auto-search timing as product behavior; use the existing
interaction pattern only if it does not change observable BA scope.

## 7. Data Flow

```text
Open Team Queue screen
  → resolve current capability and Data Scope
  → choose configured/default queue only after BA-OPEN resolution
  → build immutable scoped query
  → request bounded page
  → map result to queue projection
  → render ready/empty/error

Change tab/filter/search
  → update/apply next criteria
  → reset continuation
  → issue next query generation
  → ignore stale prior response

Continue page
  → preserve queue/filter/scope
  → send opaque continuation
  → render returned page
```

## 8. UI Contract

### Desktop `>=1025px`

- Follow `TSS > Tickets > Team Queue`.
- Sidebar/filter area and result table are both visible/useful.
- Five tabs are accessible.
- Core columns are readable without showing raw IDs.
- My Tickets, Team Queue and SLA Risk remain reachable in at most three
  navigation steps from the TSS entry context.

### Tablet `769–1024px`

- Filters can collapse or stack using existing Fluent UI v8 pattern.
- Result remains readable without page-level horizontal overflow.
- Tabs remain discoverable and keyboard reachable.

### Mobile `<=768px`

- Use compact list/card representation.
- Show the BA-required Create Ticket action when the current user is allowed;
  TKT-1 invokes navigation only and does not implement create.
- Filters stack and can be applied without losing current input.
- TicketCode, Subject, Status, SLA and Assignee remain available.

### Shared states

- loading;
- empty;
- safe error;
- retry;
- forbidden.

Do not add bulk actions, export, saved views, charts or dashboard widgets.

## 9. Current Mock Migration

Current `useTicketListVM` and `MockTicketDataSource` load/filter a broad
collection on the client and use legacy scope/status. TKT-1 may reuse visual
components only after:

- data access is replaced by paged TKT-0 port;
- legacy filters/status are removed from the new path;
- `ISupportAccess` implementation is not passed as a cross-feature model;
- stale request generation is handled;
- one existing queue route is retained.

Do not register a second Team Queue route. Retire the old binding only at the
Mock Integration Gate or cutover task explicitly assigned.

## 10. Error And Concurrency Handling

| Case | Required behavior |
| --- | --- |
| Authorization denied | Stop before read; forbidden state |
| Empty scoped result | Empty state, not error |
| Adapter/query failure | Safe error and Retry |
| Page token invalid/expired | Safe reload path; do not show raw token |
| Query A returns after Query B | Ignore A |
| Filter outside effective scope | Reject/remove without broadening scope |
| Missing display reference | Preserve row identity; do not invent `Unknown` label unless BA/config provides it |

Queue is read-only; it must not update Ticket to fix malformed display data.

## 11. Parallel Ownership

TKT-1 may split:

- TKT-1A: query normalization/service;
- TKT-1B: ViewModel and stale-response handling;
- TKT-1C: queue/filter UI and responsive behavior;
- TKT-1D: reusable query contract/performance tests.

All branches consume TKT-0 contract. None may edit create, triage, activity or
workflow policy.

## 12. Out Of Scope

- Create implementation: TKT-2.
- Triage/assign/workflow actions.
- Ticket Detail/Worklog.
- Export, saved view, dashboard, bulk action.
- Production OData/internal fields: TKT-6A.
- Production ADM Data Scope adapter: TKT-6B.
- SLA Risk formula while BA-OPEN.
- New routes outside TKT-SC-01.

## 13. Test Matrix

### Query/service

- Each BA filter reaches read port unchanged after normalization.
- Data Scope is resolved and passed before query.
- Denied authorization makes zero read calls.
- User filters cannot broaden scope.
- Page size is bounded and continuation opaque.
- No full-list method/fallback exists.
- Production-like test meets `≤5 giây` with default filter at minimum `50`
  concurrent users.
- Large-query test verifies minimal select and no deep lookup/person expansion.

### Queue semantics

- My Tickets includes Assigned and Participating fixture facts only.
- My Tickets excludes unrelated look-alike rows.
- Team Queue includes allowed Team/Region/Project fixtures.
- All Tickets still excludes out-of-scope rows.
- Pending Approval uses canonical status.
- SLA Risk displays fixture fact without production predicate.

### ViewModel

- Initial/ready/empty/error/retry.
- Tab/filter change resets continuation.
- Stale response ignored.
- Retry preserves applied query.

### Components

- Exactly five BA tabs.
- Required result fields display.
- No legacy status/channel rendered by new path.
- No extra product action except mobile Create navigation.

### Responsive checkpoints

- `390×844` mobile;
- `820×1180` tablet;
- `1440×900` desktop.

Check stacking, tab access, readable rows/cards and no page-level horizontal
overflow.

## 14. BA-OPEN Gates

| ID | Allowed before resolution | Forbidden before resolution |
| --- | --- | --- |
| `TKT-BA-OPEN-001` | Mock capability such as QueueRead | Production ADM action mapping |
| `TKT-BA-OPEN-004` | Mock read adapter | Production OData/internal field mapping |
| `TKT-BA-OPEN-007` | Participating fixture fact | Production participant membership predicate |
| `TKT-BA-OPEN-018` | Explicit fixture default/order/risk facts | Production default tab/sort/time/SLA Risk/All Tickets rule |

## 15. Completion Gate

TKT-1 is complete at mock capability level when:

- every TKT-FR-10 filter is represented;
- five TKT-SC-01 tabs render;
- My Tickets/Team Queue security facts pass contract tests;
- paging is bounded and there is no client full scan;
- stale results cannot replace newer results;
- loading/empty/error/retry/forbidden states work;
- mobile/tablet/desktop checkpoints pass;
- no source-feature implementation dependency is added;
- default-filter performance/concurrency and maximum-three-step navigation
  evidence pass;
- unresolved production predicates remain explicit.

## 16. Handoff

TKT-1 hands TKT-6:

- immutable query examples;
- read-port contract suite;
- UI/ViewModel test evidence;
- expected indexed filter list;
- unresolved `TKT-BA-OPEN-001`, `TKT-BA-OPEN-004`,
  `TKT-BA-OPEN-007`, `TKT-BA-OPEN-018`;
- proof that no full scan is used on the new path.
