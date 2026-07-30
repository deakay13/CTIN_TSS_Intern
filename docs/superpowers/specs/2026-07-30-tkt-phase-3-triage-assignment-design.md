# TKT Phase 3 — Triage And Assignment Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** Draft from the user-approved design; awaiting consolidated document review<br>
> **Execution status:** Blocked until TKT-0 contract is reviewed and implemented<br>
> **Authority:** BA-locked<br>
> **Module:** TKT — Vòng đời Ticket

## 1. Purpose

TKT-3 giao TKT-FR-03, TKT-FR-04, TKT-BR-02, TKT-BR-04 và TKT-FL-02:
triage Ticket, lấy routing suggestion, assign/reassign Support Team, Primary
Assignee và Collaborator, đồng thời giữ history và notification intent.

TKT-3 phát triển độc lập bằng mock ADM/MDM/SLA và mock transition port.
Transition engine thật thuộc TKT-5A; production adapter thuộc TKT-6.

## 2. Sources And Precedence

1. [`TKT SRS`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-tkt).
2. [`TKT Data Contract`](../../../.docs/documents/tss-tkt-sharepoint-lists-srs-v2.md).
3. [`TKT roadmap`](./2026-07-30-tkt-phased-delivery-roadmap-design.md).
4. [`TKT-0 contract`](./2026-07-30-tkt-phase-0-contract-foundation-design.md).
5. [`AGENTS.md`](../../../AGENTS.md).
6. Current triage/detail/workflow UI and context/catalog validation services as
   non-authoritative evidence only.

## 3. BA Trace

| BA source | TKT-3 responsibility |
| --- | --- |
| `TKT-FR-03` | Confirm data; classify Technology/TicketType/Severity; service check; ADM team suggestion |
| `TKT-FR-03` actor | Điều phối HTKT, Team Lead |
| `TKT-FR-03` validation | Customer/Project or permitted exception/reason; active reference/service |
| `TKT-FR-03` derived acceptance | Display service/SLA/routing suggestion and reason triage cannot continue |
| `TKT-FR-04` | Assign/reassign Team, Primary Assignee, Collaborator; history and notification |
| `TKT-FR-04` validation | Active assignee, correct Team/scope; concurrent reload |
| `TKT-BR-04` | Team and Primary Assignee before In Progress except emergency audit |
| `TKT-FL-02` | Confirm classification → select Team/Assignee/Collaborator → Assign |
| `TKT-SC-02` | Assignment and valid actions on Ticket Detail |
| NFR 14.5/14.7 | Notification failure does not rollback Ticket; integration result has correlation/status/retry count/safe error |

## 4. Prerequisites

TKT-0 must provide:

- Ticket detail/read/write seam;
- canonical status;
- triage and assignment commands/results;
- authorization, master-data, routing and notification ports;
- participant/activity contracts;
- expected-version/stale result;
- deterministic Ticket/staff/routing fixtures.

TKT-3 does not require TKT-2 implementation; it uses a TKT-0 Ticket fixture.
It does not require TKT-5A implementation; it uses a mock transition port.

## 5. Triage Input And Output

Triage must let authorized actor:

- review/confirm existing Ticket data;
- select/confirm Technology;
- select/confirm TicketType;
- select/confirm Severity;
- see Customer/Project/service validation;
- see SLA information supplied by SLA port;
- request/see routing suggestion supplied by ADM port;
- see a safe reason when triage cannot proceed.

TKT-3 must not:

- invent Technology/TicketType lists;
- add their SharePoint fields before BA/schema approval;
- require an SLA policy for every Ticket;
- calculate ADM routing itself;
- automatically assign the suggested Team.

## 6. Triage Orchestration

```text
Open triage
  → authorize capability and scope
  → read Ticket + version
  → load allowed master/reference facts
  → validate Customer/Project/service
  → display SLA facts if configured
  → request ADM routing suggestion
  → actor confirms classification
  → recheck permission/scope/version
  → request allowed transition through transition port
  → persist triage facts
  → append Activity/Audit intent
  → return updated Ticket
```

Exact action code and production transition mapping remain BA-OPEN. No update
occurs when reference/service is inactive or required exception evidence is
missing.

## 7. Routing Suggestion Contract

Routing suggestion is advisory:

- input is stable Ticket/classification/customer/project/service facts;
- output can contain suggested Team and explanation/failure reason supplied by
  ADM contract;
- no result is a valid display outcome;
- actor explicitly confirms or selects Team during assignment;
- TKT does not recreate ADM priority/conflict/default routing rule;
- repeated same input/config should rely on ADM deterministic contract, not a
  TKT algorithm.

TKT-3 may use fixtures with explicit expected Team/reason. Fixture rules must
not be copied into production.

## 8. Assignment Contract

Assignment command represents:

- Ticket identity and expected version;
- assigned Support Team;
- Primary Assignee;
- zero or more Collaborators as allowed by UI contract;
- actor;
- reason when the operation is a reassign if required by approved contract.

Validation:

- actor is authorized and inside effective scope;
- Ticket is still in the expected state/version;
- Team is valid for the operation;
- Primary Assignee is active;
- Primary Assignee belongs to Team/scope;
- Collaborators pass approved participant validation;
- transition is allowed;
- Team and Primary Assignee exist before In Progress.

The Data Contract does not define participant identity or lifecycle fields.
Mock participant facts are allowed; production persistence is
`TKT-BA-OPEN-007` and `TKT-BA-OPEN-013`.

## 9. Reassignment Semantics

BA requires history instead of silently overwriting it. Observable behavior:

- current assignment changes only after validation and stale check;
- previous assignment remains reconstructable through Activity/history;
- a new assignment Activity is appended;
- participant mutation follows the approved lifecycle contract;
- notification intent is emitted only for a successful logical reassignment;
- stale assignment does not overwrite a newer actor's result.

Exact participant row closing/versioning and required reason are BA-OPEN. Do
not implement deletion of historical Activity.

## 10. Notification Intent

TKT-3 may create intent for successful assign/reassign because TKT-FR-04
requires notification. It must not:

- choose Email/Teams/Telegram;
- hard-code recipient/template/body;
- send before the Ticket/participant/history mutation has a successful logical
  outcome;
- use an in-memory `Set` as production deduplication.

If delivery fails after a successful assignment, the assignment is not rolled
back; the failure is logged and retried through the approved dispatcher.
Channel/template/recipient/retry configuration/deduplication remains
`TKT-BA-OPEN-019` and TKT-6D.

## 11. ViewModel And UI

TKT-SC-02 area must expose:

- current Customer/Project;
- Severity and SLA facts;
- Technology/TicketType classification controls;
- service validation result;
- routing suggestion;
- Team, Primary Assignee and Collaborator controls;
- safe reason when triage/assign cannot proceed;
- loading/error/retry;
- reload prompt for stale status/assignment.

Temporary error keeps unsaved form data. Reload after stale must fetch the
latest Ticket before allowing resubmit.

### Responsive

- Mobile: stack classification/assignment groups; actions remain reachable.
- Tablet: groups may use two columns without horizontal overflow.
- Desktop: fit existing Ticket Detail layout; do not add a second detail page.

## 12. Current Mock Migration

Current code:

- uses `supportProjectId/categoryId/assetId`;
- requires SLA policy during triage;
- transitions to legacy `Triaged`;
- assigns only `assigneeEmail`;
- imports supportAccess/supportCatalog/supportSla internals directly.

New path:

- uses TKT-0 DTO/ports;
- uses canonical status;
- separates triage from assignment;
- represents Team/Primary/Collaborator;
- calls mock transition port;
- emits history/notification intent;
- keeps current component shell only where compatible.

Do not add compatibility aliases to new public contract.

## 13. Parallel Ownership

TKT-3 may split:

- TKT-3A: triage policy/form/ViewModel;
- TKT-3B: routing port mock and suggestion UI;
- TKT-3C: assignment/participant policy;
- TKT-3D: history and notification intent;
- TKT-3E: orchestration/stale integration tests.

TKT-3 branches must not edit TKT-5A transition implementation. The final
TKT-3 assembly uses the same mock transition contract.

## 14. Error And Concurrency Handling

| Case | Required behavior |
| --- | --- |
| Permission/scope denied | Stop before mutation |
| Customer/Project/service invalid | Explain safe reason; no triage |
| No routing suggestion | Show supplied reason/empty suggestion; allow only behavior BA permits |
| Assignee inactive/outside Team | Block assignment |
| Ticket/assignment stale | No write; prompt reload |
| Participant/history write failure | No success result; recovery strategy deferred |
| Notification delivery unavailable after successful assignment | Keep assignment; log safe integration result and retry through approved dispatcher |
| Temporary load/save failure | Preserve form; Retry |

## 15. Out Of Scope

- Create Ticket.
- Query/queue.
- Transition matrix implementation.
- Start Work/Waiting/Resolve/Close.
- Worklog/SLA milestone.
- ADM routing algorithm/UI.
- MDM master CRUD.
- Production participant/activity schema.
- Real notification delivery.

## 16. Test Matrix

### Triage

- Authorized actor with valid references can produce mock triage result.
- Missing Customer/Project exception evidence blocks.
- Inactive reference/service blocks.
- SLA absent when not configured does not fail automatically.
- No routing suggestion is represented safely.
- Suggested Team is not auto-assigned.
- Canonical status/transition port used; no `Triaged`.

### Assignment

- Valid Team + active Primary Assignee succeeds through mock ports.
- Missing Team or Primary blocks move toward In Progress.
- Inactive/outside-Team/outside-scope assignee blocked.
- Collaborator represented through participant contract.
- Reassign appends history and creates one notification intent.
- Stale version makes zero assignment mutation.

### ViewModel/component

- Loading/ready/error/retry/stale-reload.
- Temporary error preserves fields.
- All BA classification and assignment areas appear.
- No legacy Region/Category field exposed as BA requirement.

### Responsive

- `390×844`;
- `820×1180`;
- `1440×900`.

## 17. BA-OPEN Gates

| ID | Allowed before resolution | Forbidden before resolution |
| --- | --- | --- |
| `TKT-BA-OPEN-001` | Mock triage/assign capabilities | Invent production action codes |
| `TKT-BA-OPEN-003` | Generic Activity intent | Production ActivityType Choice mapping |
| `TKT-BA-OPEN-005` | Domain Technology/TicketType facts | Add persistence columns |
| `TKT-BA-OPEN-007` | Participant fixtures | Production participant schema |
| `TKT-BA-OPEN-010` | Explicit exception fixture | Invent exception rule/action |
| `TKT-BA-OPEN-011` | Mock transition result | Hard-code runtime matrix/action mapping |
| `TKT-BA-OPEN-013` | Expected-version mock/history facts | Production concurrency/lifecycle design |
| `TKT-BA-OPEN-019` | Notification intent and NFR non-rollback behavior | Channel/template/recipient/dispatcher/retry configuration/deduplication |

## 18. Completion Gate

TKT-3 is complete at mock capability level when:

- triage covers exact BA classification/service/routing behavior;
- routing stays advisory;
- assignment includes Team, Primary Assignee and Collaborator;
- inactive/out-of-team/out-of-scope/stale operations are blocked;
- reassign preserves history and emits one intent;
- no SLA policy is required when not configured;
- no cross-feature implementation import is added;
- three responsive checkpoints pass;
- unresolved schema/action/side-effect details remain explicit.

## 19. Handoff

TKT-3 hands TKT-5A/TKT-6:

- triage/assignment command examples;
- mock transition expectations;
- routing/participant/history contract tests;
- stale-assignment evidence;
- notification intent examples;
- unresolved `TKT-BA-OPEN-001`, `TKT-BA-OPEN-003`,
  `TKT-BA-OPEN-005`, `TKT-BA-OPEN-007`, `TKT-BA-OPEN-010`,
  `TKT-BA-OPEN-011`, `TKT-BA-OPEN-013` and `TKT-BA-OPEN-019`.
