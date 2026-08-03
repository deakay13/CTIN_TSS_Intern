# TKT Phase 4 — Worklog And SLA Milestone Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** Draft from the user-approved design; awaiting consolidated document review<br>
> **Execution status:** Blocked until TKT-0 contract is reviewed and implemented<br>
> **Authority:** BA-locked<br>
> **Module:** TKT — Vòng đời Ticket

## 1. Purpose

TKT-4 giao TKT-FR-06, TKT-FR-07, TKT-BR-07, TKT-BR-08, TKT-FL-03 và
phần Worklog/Timeline của TKT-SC-02.

Phase này tạo append-only Activity/Worklog, attachment/link result, SLA
milestone first-value/correction policy và timeline UI bằng Ticket/SLA/file
mock ports. Nó không triển khai SLA formula hoặc workflow transition.

## 2. Sources And Precedence

1. [`TKT SRS`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-tkt).
2. [`TKT Data Contract`](../../../.docs/documents/tss-tkt-sharepoint-lists-srs-v2.md).
3. [`TKT roadmap`](./2026-07-30-tkt-phased-delivery-roadmap-design.md).
4. [`TKT-0 contract`](./2026-07-30-tkt-phase-0-contract-foundation-design.md).
5. [`AGENTS.md`](../../../AGENTS.md).
6. Current Ticket timeline/event repository and SLA projection code as
   non-authoritative evidence only.

## 3. BA Trace

| BA source | TKT-4 responsibility |
| --- | --- |
| `TKT-FR-06` | Activity time, type, content, duration, attachment/link, actor |
| `TKT-FR-06` validation | Append-only; valid attachment/library; file failure need not block Worklog |
| `TKT-FR-06` derived acceptance | Ordered history with actor/content; correction creates new Activity |
| `TKT-FR-07` | First Response, Onsite, Workaround, Resolved, Closed and corresponding SLA Event |
| `TKT-FR-07` validation | First value; correction requires permission/audit |
| `TKT-BR-07` | Immutable Activity |
| `TKT-BR-08` | First SLA milestone value |
| `TKT-FL-03` | Start Work → Worklog → milestone → Waiting when required |
| `TKT-SC-02` | Worklog and timeline; temporary failure keeps form |

Start Work/Waiting transitions are owned by TKT-5A. TKT-4 consumes a mock
workflow result when its UI needs to exercise FL-03.

## 4. Prerequisites

TKT-0 must provide:

- Activity/attachment/SLA ports;
- Worklog and milestone commands/results;
- actor/Ticket reference;
- append-only/correction model;
- canonical milestone values;
- safe error/result categories;
- deterministic ordered timeline fixtures.

TKT-4 can start without TKT-2, TKT-3 or TKT-5A implementations.

## 5. Worklog Command

The command must represent:

- Ticket identity;
- time;
- Activity type;
- content;
- duration;
- optional attachment or link;
- actor;
- expected Ticket/version fact only when required by approved concurrency
  contract.

Do not infer:

- duration unit/rounding;
- allowed ActivityType set;
- backdating/future-time limits;
- attachment size/type allowlist;
- URL normalization;
- permission action code.

Those items remain BA-OPEN where not supplied by another approved global
contract.

## 6. Append-Only Activity Rules

- Create a new Activity for every Worklog/history event.
- No normal update/delete operation is exposed through `TicketActivityPort`.
- Correction preserves the original Activity.
- Correction creates another Activity with an explicit relationship at domain
  seam.
- Timeline sorts deterministically by persisted time plus an adapter-provided
  stable tie-break; the production tie-break field is not invented.
- Actor and content shown in history come from persisted facts.

TKT-BR-07 mentions correction or special permission. Until an exact special
permission/in-place semantics is approved, the safe BA-derived path is new
correction Activity; do not add an in-place edit UI.

## 7. Attachment And Link Flow

```text
Submit Worklog
  → validate Worklog input
  → validate attachment/link through port
  → attempt file upload when present
  → append Worklog with truthful attachment result/link
  → return:
      Worklog saved with attachment,
      Worklog saved without failed attachment when approved policy permits,
      or operation failed
```

The SRS says file failure does not necessarily block Worklog. Therefore
contract must represent Worklog and file outcomes separately. Exact policy
for when Worklog continues is not guessed.

UI must never claim the file was saved when upload failed.

## 8. SLA Milestone Contract

Canonical milestones:

- First Response;
- Onsite;
- Workaround;
- Resolved;
- Closed.

Recording flow:

```text
Request milestone
  → authorize capability
  → read existing milestone facts
  → if absent: record first value + corresponding SLA Event
  → if present: preserve first value
  → correction path requires approved permission and audit
  → return current first value and event result
```

TKT-4 does not:

- calculate SLA deadlines;
- decide breach/risk;
- change Ticket status;
- infer Waiting pause/resume;
- rewrite first value;
- invent correction action code/event schema.

Resolved/Closed status transition and outcome assembly belong to TKT-5/TKT-6;
TKT-4 provides milestone command/intent used by those flows.

## 9. Timeline Read Contract

- Timeline reads a bounded page of Activity/history.
- Ordering is stable and preserves historical sequence.
- Continuation is opaque to UI.
- Loading, empty, safe error and retry are independent of Ticket header.
- Correction displays as a new entry; original remains visible.
- Attachment/link state is truthful.
- No full list scan on client.

The exact combination of Activity, SLA Event and audit records into one
timeline projection is resolved at TKT-6 mapping; mock projection may contain
explicit unified rows.

## 10. ViewModel And UI

### Worklog form

- time/type/content/duration/attachment-or-link/actor context;
- validation;
- submit/loading;
- temporary failure preserves values;
- file failure message distinguishes Worklog result;
- success resets only after confirmed Activity append.

Actor is current context and is not an arbitrary editable identity unless BA
explicitly requires it.

### Timeline

- ordered entries;
- actor/time/type/content;
- attachment/link state;
- correction relationship;
- paging/retry.

### Responsive

- Mobile: Worklog fields stack; timeline is a vertical list.
- Tablet: form/timeline remain readable without overflow.
- Desktop: integrate into existing Ticket Detail; no second detail route.

## 11. Current Mock Migration

Current event repository writes `EventType`, `OccurredAt`, `ActorEmail`,
`NewValueJson`, while Data Contract only locks ActivityType/TicketId/Content.
Current timeline renders a simplified event shape.

TKT-4 must:

- use TKT-0 Activity domain instead of treating current schema as approved;
- add required Worklog UI/domain facts;
- make correction append-only;
- make timeline paged;
- use SLA port rather than direct SLA implementation import;
- defer mapper/internal field decisions to TKT-6.

Do not delete current event code in this phase unless an implementation plan
provides a safe mock cutover task.

## 12. Parallel Ownership

TKT-4 may split:

- TKT-4A: append Worklog service/policy;
- TKT-4B: timeline ViewModel/UI/paging;
- TKT-4C: attachment/link result flow;
- TKT-4D: milestone first-value/event policy;
- TKT-4E: correction/audit tests.

Branches share only TKT-0 contracts. TKT-4 does not modify transition policy.

## 13. Error And Concurrency Handling

| Case | Required behavior |
| --- | --- |
| Invalid/unauthorized Worklog | No Activity append |
| Activity append fails | Preserve form; no success |
| File upload fails | Report file failure truthfully; continue only per approved policy |
| Timeline page fails | Local Retry; Ticket header need not disappear |
| Duplicate milestone | Preserve first value; no silent overwrite |
| Concurrent first milestone | One first value; loser receives current/conflict result |
| Correction unauthorized | Preserve original; no new correction |
| SLA event fails after value write | No full success; recovery deferred to TKT-6C |

## 14. Out Of Scope

- Ticket create/triage/assignment.
- Workflow transition implementation.
- SLA policy/deadline/risk formula.
- Production Activity/SLA Event schema.
- Document Library configuration.
- In-place Activity editing/deletion.
- Chat/comment/reaction system.
- Notification transport.

## 15. Test Matrix

### Worklog/activity

- All six BA facts represented.
- Append success creates one Activity.
- No update/delete method used for correction.
- Correction preserves original and creates new row.
- Actor/content/order retained.
- Invalid/denied input creates zero Activity.

### Attachment/link

- Upload success attaches truthful URL fact.
- Upload failure never reports saved attachment.
- Contract supports separate Worklog/file outcomes.
- Retry does not silently duplicate Activity according to approved
  correlation seam.

### Milestone

- Each canonical milestone can record first value.
- Second normal write preserves first value.
- Concurrent first-write test has one winner.
- Correction requires permission and appends audit/event.
- No SLA formula/status transition in milestone policy.

### Timeline/ViewModel

- loading/empty/error/retry/page continuation;
- deterministic order;
- original and correction both visible;
- temporary Worklog failure preserves form.

### Responsive

- `390×844`;
- `820×1180`;
- `1440×900`.

## 16. BA-OPEN Gates

| ID | Allowed before resolution | Forbidden before resolution |
| --- | --- | --- |
| `TKT-BA-OPEN-001` | Mock AddWorklog/CorrectMilestone capabilities | Invent action codes |
| `TKT-BA-OPEN-003` | Fixture Activity type | Production Choice set |
| `TKT-BA-OPEN-004`, `TKT-BA-OPEN-006` | Domain/mock Activity rows | Production mapper/fields |
| `TKT-BA-OPEN-012` | Waiting/SLA pause explicit fixture | Invent pause/resume formula |
| `TKT-BA-OPEN-014` | First-value/correction seam | Production correction permission/event schema |
| `TKT-BA-OPEN-021` | Attachment mock result | Real allowlist/size/path/access behavior |

## 17. Completion Gate

TKT-4 is complete at mock capability level when:

- Worklog represents all TKT-FR-06 facts;
- Activity/correction is append-only;
- file and Worklog outcomes are distinct/truthful;
- timeline is ordered, paged and retryable;
- all five canonical milestones enforce first value;
- correction requires mock capability and audit intent;
- no SLA formula/transition/schema is invented;
- three responsive checkpoints pass;
- unresolved production fields/policies remain explicit.

## 18. Handoff

TKT-4 hands TKT-5/TKT-6:

- Activity/Worklog command/result examples;
- append-only contract suite;
- attachment partial-outcome matrix;
- milestone first-value/concurrency tests;
- timeline projection examples;
- unresolved `TKT-BA-OPEN-001`, `TKT-BA-OPEN-003`,
  `TKT-BA-OPEN-004`, `TKT-BA-OPEN-006`, `TKT-BA-OPEN-012`,
  `TKT-BA-OPEN-014` and `TKT-BA-OPEN-021`.
