# TKT Phase 5A — Workflow Core Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** Draft from the user-approved design; awaiting consolidated document review<br>
> **Execution status:** Blocked until TKT-0 contract is reviewed and implemented<br>
> **Authority:** BA-locked<br>
> **Module:** TKT — Vòng đời Ticket

## 1. Purpose

TKT-5A giao TKT-FR-05 và phần transition của TKT-BR-03, TKT-BR-04,
TKT-BR-06 cùng mọi TKT Flow. Nó tạo transition/authorization/concurrency
policies và workflow orchestration dùng chung.

TKT-5A không triển khai chi tiết Resolve/Approval hoặc
Escalate/Reopen/Cancel; TKT-5B và TKT-5C dùng core này.

## 2. Sources And Precedence

1. [`TKT SRS`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-tkt).
2. [`TKT roadmap`](./2026-07-30-tkt-phased-delivery-roadmap-design.md).
3. [`TKT-0 contract`](./2026-07-30-tkt-phase-0-contract-foundation-design.md).
4. [`AGENTS.md`](../../../AGENTS.md).
5. Current `TicketWorkflowService`, workflow actions and tests as
   non-authoritative source evidence.

Runtime transition configuration approved by BA/Owner wins over the SRS table
marked “Suy ra”. Code legacy never wins over canonical status.

## 3. BA Trace

| BA source | TKT-5A responsibility |
| --- | --- |
| `TKT-FR-05` | Nine canonical statuses; configured/authorized transitions via workflow service |
| `TKT-FR-05` derived acceptance | Invalid action hidden/blocked; concurrent status change does not overwrite |
| `TKT-BR-03` | Only configured transition with correct permission |
| `TKT-BR-04` | Team + Primary Assignee before In Progress except audited emergency |
| `TKT-BR-06` | Approval-required branch reaches Pending Approval; Team Lead closes/rejects |
| State machine “Suy ra” | Development fixture/baseline transitions |
| `TKT-SC-02` | Show only actions valid for current state/permission; stale reload |

## 4. Prerequisites

TKT-0 must provide:

- canonical status;
- workflow command/result;
- Ticket read/write and Activity ports;
- authorization and SLA ports;
- expected-version contract;
- state fixtures;
- safe error categories.

TKT-5A can start in parallel with TKT-1/2/3/4. TKT-3 consumes a mock of the
same transition contract until TKT-5A merges.

## 5. Canonical Status

Exactly:

```text
New
Triage
Assigned
In Progress
Waiting
Resolved
Pending Approval
Closed
Cancelled
```

Forbidden on the new path:

- `Triaged`;
- `InProgress`;
- `PendingCustomer`;
- `PendingVendor`;
- `PendingChange`;
- any implicit alias conversion hidden in policy.

Adapters may reject legacy fixture data; they must not silently reinterpret it
as a canonical business event without an approved mapping.

## 6. BA-Derived Transition Baseline

The SRS provides:

| From | Action label | To | Baseline condition/side effect |
| --- | --- | --- | --- |
| New | Start triage | Triage | Customer/Project or permitted exception |
| Triage | Assign | Assigned | Valid Team/Primary; Activity/notification |
| Assigned | Start Work | In Progress | Assignee inside scope; start Activity |
| In Progress | Wait | Waiting | Reason; SLA may pause by policy |
| Waiting | Resume | In Progress | End active pause; deadline compensation |
| In Progress/Waiting | Resolve | Resolved or Pending Approval | Summary/form; approval policy |
| Resolved | Submit Approval | Pending Approval | Policy requires approval |
| Pending Approval | Approve | Closed | Team Lead; ClosedAt/SLA outcome/notification |
| Pending Approval | Reject | In Progress | Reason; notify assignee |
| Resolved | Direct Close | Closed | Policy permits and evidence complete |
| Closed | Reopen | In Progress | Permission/reason; SLA rule |
| Valid configured state | Cancel | Cancelled | Permission/reason; keep history |
| Processing state | Escalate | Same or configured target | Level/assignee/notification; audit |

This table drives deterministic mocks/tests. It is not hard-coded as the final
production configuration while `TKT-BA-OPEN-011` is unresolved.

## 7. Policy Decomposition

### Transition policy

Pure input:

- current canonical status;
- requested workflow action/target;
- resolved transition configuration;
- use-case facts.

Pure output:

- allowed/denied;
- target status if configured;
- required precondition categories;
- side-effect intent categories already authorized by BA/config.

It performs no I/O.

### Authorization policy

- Consumes resolved capability/permission and Data Scope.
- Does not map arbitrary action labels to action codes.
- Deny occurs before mutation.
- UI visibility and service enforcement use the same decision contract, but
  service always rechecks.

### Assignment prerequisite policy

- Team and Primary Assignee required before In Progress.
- Emergency exception requires an approved capability and audit facts.
- Exact emergency permission/reason fields remain BA-OPEN.

### Concurrency policy

- Command carries expected/current version facts from TKT-0.
- Stale version returns conflict/reload.
- No last-write-wins fallback.

Approval/resolution/escalation-specific policy belongs to 5B/5C.

## 8. Workflow Service Orchestration

```text
Receive workflow command
  → validate command shape
  → resolve authorization + scope
  → read current Ticket/version
  → compare expected version
  → resolve transition configuration
  → evaluate pure transition/precondition policies
  → build Ticket mutation and required intents
  → persist Ticket with expected version
  → append Activity/Audit
  → invoke SLA/notification outbox intents when required by use case
  → return updated Ticket + side-effect results
```

Service does not contain OData, internal fields, JSX, email templates or
dependency-feature implementations.

## 9. Action Availability

TKT-SC-02 requires invalid actions hidden/blocked. TKT-5A supplies an action
availability result for:

- Triage;
- Assign;
- Start Work;
- Add Worklog;
- Wait/Resume;
- Resolve;
- Approve/Reject;
- Escalate/Reopen/Cancel.

The result may use internal capability identifiers from TKT-0. It must not
invent production ADM action codes. UI can hide/disable from this result;
service re-evaluates on submit.

## 10. Waiting And SLA Boundary

Workflow core may create pause/resume intent when resolved SLA policy says so.
It must not:

- assume every Waiting pauses SLA;
- create PendingCustomer/Vendor/Change statuses;
- calculate deadline compensation;
- choose Waiting reason set;
- update embedded SLA JSON directly.

Waiting reason and pause/resume policy remain `TKT-BA-OPEN-012`.

## 11. Multi-Write Semantics

Capability-level observable rules:

- validation/deny/stale makes zero Ticket mutation;
- Ticket mutation failure makes zero success result;
- Activity/Audit/SLA or notification-intent persistence failure after Ticket
  mutation cannot be reported as full success;
- downstream notification delivery failure does not rollback the Ticket; it
  produces a logged/retryable integration result;
- retry correlation must make duplicate side effects detectable.

Exact SharePoint transaction/compensation/outbox strategy belongs to TKT-6C.
TKT-5A tests failure seams and result categories only.

## 12. Current Service Replacement

Current `TicketWorkflowService`:

- hard-codes legacy status matrix;
- imports supportAccess/supportSla implementation types;
- maps to PascalCase actions;
- writes Ticket then Event without recovery;
- combines triage/assign/status/resolve/close.

TKT-5A implementation planning must:

- extract pure transition/authorization/concurrency policies;
- use TKT-0 ports/DTOs;
- retain only workflow orchestration in service;
- move Resolve/Close specifics to 5B;
- move Escalate/Reopen/Cancel specifics to 5C;
- avoid generic `changeStatus(target)` as a way to bypass use-case
  preconditions.

## 13. Parallel Ownership

Within TKT-5A:

- 5A-1 canonical transition config contract/fixtures;
- 5A-2 transition policy;
- 5A-3 authorization/action availability policy;
- 5A-4 assignment prerequisite/concurrency policy;
- 5A-5 orchestration/failure tests.

TKT-5B and TKT-5C start only after public workflow core/result is stable.

## 14. Error And Concurrency Handling

| Case | Required behavior |
| --- | --- |
| Invalid action/transition | Deny before mutation |
| Permission/scope denied | Deny before mutation |
| Missing Team/Primary before In Progress | Deny unless approved emergency facts |
| Stale status/version | No write; reload result |
| Ticket mutation fails | No success |
| Activity/SLA/intent fails after mutation | Partial/recovery result, not full success |
| Unknown status/action/config | Configuration-safe failure; no guessed fallback |

## 15. Out Of Scope

- Query/create/triage/assignment UI.
- Worklog/Activity implementation.
- Dynamic Form, resolution/approval/close details.
- Escalation/reopen/cancel details.
- Production action codes.
- Production transition storage/config UI.
- SLA calculation.
- SharePoint transaction/recovery implementation.

## 16. Test Matrix

### Canonical states

- Exactly nine statuses.
- Legacy values rejected on new policy path.

### Baseline transitions

- Each SRS-derived allowed path has fixture test.
- Representative disallowed paths denied.
- Unknown configuration denied safely.
- Runtime config input, not a hidden constant, controls production seam.

### Preconditions/security

- Permission deny makes no write.
- Scope deny makes no write.
- Missing Team/Primary blocks In Progress.
- Emergency fixture requires capability + audit facts.
- Service rechecks even if UI says allowed.

### Concurrency

- Expected version match succeeds through mock.
- Stale version makes zero mutation/Activity.
- Two concurrent transitions produce one accepted result.

### Failure

- Ticket write failure;
- Activity failure after write;
- SLA intent failure;
- duplicate retry correlation.

No test may convert a BA-OPEN behavior into a production constant.

## 17. BA-OPEN Gates

| ID | Allowed before resolution | Forbidden before resolution |
| --- | --- | --- |
| `TKT-BA-OPEN-001` | Mock capabilities/action labels | Production ADM action code mapping |
| `TKT-BA-OPEN-003`, `TKT-BA-OPEN-006` | Generic Activity intent/mock | Production Activity type/event mapping |
| `TKT-BA-OPEN-005` | Expected-version domain seam | Add concurrency field |
| `TKT-BA-OPEN-011` | SRS-derived fixture matrix | Hard-code production transition/emergency/cancel rules |
| `TKT-BA-OPEN-012` | Explicit pause/resume fixture result | Invent Waiting reason/SLA formula |
| `TKT-BA-OPEN-019` | Notification intent and NFR non-rollback behavior | Transport/template/recipient/retry configuration/deduplication |

## 18. Completion Gate

TKT-5A is complete at mock/core level when:

- all nine canonical statuses are enforced;
- SRS-derived transition fixtures pass without becoming production config;
- authorization, transition, assignment prerequisite and concurrency are pure
  policies;
- invalid/denied/stale paths make no mutation;
- action availability and service enforcement use compatible decisions;
- multi-write failure is not reported as full success;
- no generic status update bypass exists;
- no legacy status/direct dependency/internal field remains in the new core.

## 19. Handoff

TKT-5A hands TKT-5B/5C/TKT-6:

- transition request/result contract;
- action availability contract;
- baseline configuration fixture;
- policy and stale/failure tests;
- side-effect intent seam;
- unresolved `TKT-BA-OPEN-001`, `TKT-BA-OPEN-003`,
  `TKT-BA-OPEN-005`, `TKT-BA-OPEN-006`, `TKT-BA-OPEN-011`,
  `TKT-BA-OPEN-012` and `TKT-BA-OPEN-019`.
