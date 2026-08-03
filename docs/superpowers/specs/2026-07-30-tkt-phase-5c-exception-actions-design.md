# TKT Phase 5C — Escalate, Reopen And Cancel Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** Draft from the user-approved design; awaiting consolidated document review<br>
> **Execution status:** Blocked until TKT-5A workflow core is reviewed and implemented<br>
> **Authority:** BA-locked<br>
> **Module:** TKT — Vòng đời Ticket

## 1. Purpose

TKT-5C giao TKT-FR-09, TKT-BR-03, TKT-BR-09 và TKT-FL-05:
Escalate ở các mức L1/L2/L3/Lãnh đạo, Reopen và Cancel với permission, reason,
transition/concurrency validation, Activity/Audit và notification intent.

Phase này không tự chọn escalation routing, assignee/status/SLA side effect,
Reopen SLA rule hoặc notification transport.

## 2. Sources And Precedence

1. [`TKT SRS`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-tkt).
2. [`TKT roadmap`](./2026-07-30-tkt-phased-delivery-roadmap-design.md).
3. [`TKT-0 contract`](./2026-07-30-tkt-phase-0-contract-foundation-design.md).
4. [`TKT-5A workflow core`](./2026-07-30-tkt-phase-5a-workflow-core-design.md).
5. [`AGENTS.md`](../../../AGENTS.md).
6. Current Escalation service and workflow actions as non-authoritative
   evidence only.

## 3. BA Trace

| BA source | TKT-5C responsibility |
| --- | --- |
| `TKT-FR-09` | Escalate L1/L2/L3/Lãnh đạo, Reopen, Cancel |
| `TKT-FR-09` validation | Permission, required reason/content, transition rule, unchanged current status |
| `TKT-FR-09` derived acceptance | Activity/Audit; appropriate status/assignee/SLA; notification |
| `TKT-BR-03` | Configured and permitted transition only |
| `TKT-BR-09` | No physical delete; preserve history |
| State machine “Suy ra” | Closed → In Progress for Reopen; Cancel to Cancelled where configured; Escalate target by config |
| `TKT-FL-05` | Choose action → enter reason → confirm; deny/reload on permission/transition/stale |
| `TKT-SC-02` | Valid action visibility and stale reload on Ticket Detail |
| NFR 14.5/14.7 | Notification failure does not rollback Ticket action; logged correlation/status/retry |

## 4. Prerequisites

- TKT-0 exception-action commands/results and ports.
- TKT-5A authorization/transition/concurrency core.
- Activity/Audit and notification intent seams.
- Mock escalation route and SLA-result fixtures.

TKT-5C can run parallel with TKT-5B.

## 5. Shared Action Rules

Escalate, Reopen and Cancel all:

- require an authorized actor;
- require non-empty reason/content;
- require Ticket inside effective Data Scope;
- read current Ticket/state/version;
- reject stale status/version and request reload;
- pass transition/action through TKT-5A;
- append immutable Activity/Audit;
- create notification intent when required by approved contract;
- return no full success when required side effects are incomplete.

UI hiding does not replace service enforcement.

A downstream notification delivery failure does not rollback a successfully
persisted Escalate/Reopen/Cancel result; it is logged and retried.

## 6. Escalate

Supported BA levels:

- L1;
- L2;
- L3;
- Lãnh đạo.

Rules:

- The new contract must include L1; current mock behavior beginning at L2 is
  not authoritative.
- TKT uses routing/level decision supplied by approved config/adapter.
- Exact order, whether levels must be sequential, whether actor selects level,
  and whether an existing level can be repeated are BA-OPEN.
- Status may stay or change only as configured.
- Team/Primary Assignee/SLA changes occur only when an approved routing result
  supplies those side effects.
- Activity/Audit records requested/result level and reason facts available in
  the approved contract.
- Notification recipient/template is supplied through approved adapter.

Do not use a hard-coded `getNextLevel()` algorithm as production policy.

## 7. Escalate Flow

```text
Confirm Escalate
  → validate reason
  → authorize/scope
  → read current Ticket/version
  → reject stale
  → resolve configured escalation decision/route
  → validate returned level is one of BA levels
  → evaluate workflow action through TKT-5A
  → persist only configured Ticket/assignment/SLA effects
  → append Activity/Audit
  → create notification intent
  → return effect result
```

No route/config means safe blocked/configuration result, not a fallback team or
recipient.

## 8. Reopen

BA-derived baseline:

- current status is `Closed`;
- target is `In Progress`;
- permission and reason required;
- stale status/version blocked;
- Activity/Audit and notification required;
- SLA is processed according to an approved rule.

TKT-5C must not:

- delete or replace closure history;
- erase Resolution Summary/form/approval evidence;
- infer whether SLA restarts, resumes, keeps outcome or creates a new clock;
- infer Team/Assignee changes.

All such effects are explicit configuration/adapter outputs.

## 9. Cancel

Rules:

- Cancel only from a state allowed by runtime transition config.
- Permission and reason required.
- Target is canonical `Cancelled`.
- Ticket and all historical Activity/evidence remain.
- No physical delete.
- Do not create a `Deleted` status.
- Any separate deleted-logic field/representation is BA-OPEN.
- SLA/assignment/notification effects occur only through approved contract.

## 10. ViewModel And UI

Ticket Detail action area:

- shows Escalate/Reopen/Cancel only from TKT-5A action availability;
- asks for required reason/content;
- displays/accepts escalation level only according to approved configuration;
- confirms before submit;
- disables duplicate submit;
- preserves reason on temporary error;
- reloads current Ticket after stale result;
- does not display raw routing/SLA/adapter errors.

Do not add:

- bulk escalation/cancel;
- scheduled escalation;
- auto-reopen;
- delete action;
- arbitrary Team/Assignee editor inside action dialog unless approved flow
  supplies it.

### Responsive

- Mobile: dialog/form fits viewport; reason and actions remain reachable.
- Tablet: no horizontal overflow.
- Desktop: reuse Ticket Detail/dialog pattern; no separate exception page.

## 11. Current Mock Replacement

Current `EscalationService`:

- supports only L2/L3/Leadership;
- chooses next level by hard-coded order;
- resolves recipient and hard-coded email intent;
- imports supportAccess implementation;
- does not cover Reopen/Cancel.

TKT-5C must:

- represent all BA levels including L1;
- move route/side effect to port/config;
- use TKT-5A authorization/transition/concurrency;
- use generic approved notification intent;
- add Reopen/Cancel policies;
- avoid turning current hard-coded email behavior into contract.

## 12. Parallel Ownership

- 5C-1 shared exception command/validation seam;
- 5C-2 escalation route/result policy;
- 5C-3 reopen policy;
- 5C-4 cancel/soft-delete policy;
- 5C-5 UI, Activity/Audit/notification and stale tests.

These may progress in parallel after TKT-5A. They must not edit 5B
resolution/approval behavior.

## 13. Error And Concurrency Handling

| Case | Required behavior |
| --- | --- |
| Empty reason/content | Block before read/mutation where possible |
| Permission/scope denied | No mutation |
| Stale status/version | No mutation; reload |
| Missing escalation route/config | Safe blocked result; no fallback |
| Unknown escalation level | Reject; no mutation |
| Reopen from disallowed state | Block |
| Cancel from disallowed state | Block |
| Required Activity/SLA/intent persistence fails | No full success; recovery deferred |
| Notification transport fails after successful action | Keep business result; log/retry notification |

## 14. Out Of Scope

- Escalation routing rule authoring.
- On-call/recipient management.
- SLA reopen/cancel formula.
- Notification channel/template/delivery.
- Physical delete.
- New escalation levels.
- New statuses.
- Resolve/Approval/Close.
- Production schema/config persistence.

## 15. Test Matrix

### Shared

- Empty reason blocked for all three actions.
- Permission/scope/stale paths make zero mutation.
- Service rechecks action even if UI displays it.
- Temporary error preserves reason.

### Escalate

- Fixtures support L1/L2/L3/Lãnh đạo.
- Unknown level rejected.
- Missing route blocked without fallback.
- Configured keep/change status effect followed exactly.
- No hard-coded sequential algorithm in policy.
- Activity/Audit and one notification intent on success.

### Reopen

- Closed → In Progress through TKT-5A fixture.
- Non-Closed fixture blocked unless future approved config says otherwise.
- Closure history/evidence retained.
- SLA result comes from explicit fixture, not formula.

### Cancel

- Configured valid state → Cancelled.
- Disallowed state blocked.
- Ticket remains readable with full history.
- No delete repository call and no `Deleted` status.

### Responsive

- `390×844`;
- `820×1180`;
- `1440×900`.

## 16. BA-OPEN Gates

| ID | Allowed before resolution | Forbidden before resolution |
| --- | --- | --- |
| `TKT-BA-OPEN-001` | Mock exception capabilities | Invent action codes |
| `TKT-BA-OPEN-003`, `TKT-BA-OPEN-006` | Activity/Audit intents | Production Activity/event mapping |
| `TKT-BA-OPEN-011` | Explicit transition fixtures | Production eligible-state/action matrix |
| `TKT-BA-OPEN-016` | Explicit escalation route/effect fixtures | Routing/sequence/recipient/side-effect algorithm |
| `TKT-BA-OPEN-017` | Explicit Reopen/Cancel SLA/delete facts | Production SLA/deleted representation |
| `TKT-BA-OPEN-019` | Notification intent and NFR non-rollback behavior | Channel/template/recipient/dispatcher/retry configuration/deduplication |

## 17. Completion Gate

TKT-5C is complete at mock capability level when:

- all three actions enforce reason, permission, scope and stale checks;
- all four BA escalation levels are representable;
- escalation route/side effect comes from config/port, not hard-code;
- Reopen retains closure history/evidence;
- Cancel uses `Cancelled` and never physically deletes;
- successful actions append Activity/Audit and intent;
- unresolved SLA/routing/action/schema behavior remains explicit;
- three responsive checkpoints pass.

## 18. Handoff

TKT-5C hands Mock Integration Gate/TKT-6:

- exception command/result examples;
- configured-route/side-effect fixture suite;
- stale/security/no-delete tests;
- Activity/Audit/notification intent examples;
- unresolved `TKT-BA-OPEN-001`, `TKT-BA-OPEN-003`,
  `TKT-BA-OPEN-006`, `TKT-BA-OPEN-011`, `TKT-BA-OPEN-016`,
  `TKT-BA-OPEN-017` and `TKT-BA-OPEN-019`.
