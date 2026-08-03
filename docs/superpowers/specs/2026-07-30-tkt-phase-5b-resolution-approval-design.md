# TKT Phase 5B — Resolution And Approval Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** Draft from the user-approved design; awaiting consolidated document review<br>
> **Execution status:** Blocked until TKT-5A workflow core is reviewed and implemented<br>
> **Authority:** BA-locked<br>
> **Module:** TKT — Vòng đời Ticket

## 1. Purpose

TKT-5B giao TKT-FR-08, TKT-BR-05, TKT-BR-06, TKT-FL-04 và
TKT-SC-03: Resolve/Close với Resolution Summary, versioned Dynamic Closure
Form, optional Team Lead approval, SLA outcome và closure notification intent.

Phase này dùng FRM/SLA/notification mock. Production form, approval policy,
schema và delivery nằm ở TKT-6.

## 2. Sources And Precedence

1. [`TKT SRS`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-tkt).
2. [`TKT Data Contract`](../../../.docs/documents/tss-tkt-sharepoint-lists-srs-v2.md).
3. [`TKT roadmap`](./2026-07-30-tkt-phased-delivery-roadmap-design.md).
4. [`TKT-0 contract`](./2026-07-30-tkt-phase-0-contract-foundation-design.md).
5. [`TKT-5A workflow core`](./2026-07-30-tkt-phase-5a-workflow-core-design.md).
6. [`AGENTS.md`](../../../AGENTS.md).

FRM owns template/version/field validation semantics. TKT owns Ticket
transition, response/evidence association, participant/activity and closure
orchestration.

## 3. BA Trace

| BA source | TKT-5B responsibility |
| --- | --- |
| `TKT-FR-08` | Resolve/Close requires Resolution Summary and suitable Dynamic Form; optional Team Lead approval |
| `TKT-FR-08` validation | Not Closed/Cancelled; required form valid; Project/TicketType approval policy |
| `TKT-FR-08` derived acceptance | Closed has Summary, versioned response, approval when applicable, SLA outcome, closure notification |
| `TKT-BR-05` | Close requires Summary + required Dynamic Form |
| `TKT-BR-06` | If approval required: Support Engineer → Pending Approval; Team Lead Close/Reject |
| `TKT-FL-04` | Resolve + Summary → Form → Pending Approval/Closed → Approve/Reject |
| `TKT-SC-03` | Close confirmation with TicketCode, Summary/Form reminder, Cancel/Close and service recheck |
| NFR 14.3/14.5/14.7 | Closure audit; notification failure does not rollback Closed Ticket; logged correlation/status/retry |

## 4. Prerequisites

- TKT-0 ports/contracts/fixtures.
- TKT-5A workflow core and action availability.
- Mock `TicketClosureFormPort`.
- Approval-required/not-required fixtures.
- Activity/participant/notification/SLA intent seams.

TKT-5B can run without FRM production implementation.

## 5. Resolution Input

Resolve command represents:

- Ticket identity and expected version;
- Resolution Summary;
- resolved Dynamic Form template/version reference;
- form response/evidence;
- actor;
- approved approval-policy result supplied through port/config.

Do not:

- invent Dynamic Form fields;
- serialize form response to a production JSON shape;
- select a default template;
- infer approval from role alone;
- use legacy `closureEvidence` string as the full BA contract.

## 6. Dynamic Closure Form Boundary

TKT asks FRM port to:

- resolve the applicable published version;
- return its field contract;
- validate submitted response against that version;
- return version/evidence facts needed by TKT.

TKT:

- displays the supplied form through approved renderer contract;
- keeps the resolved version associated with response;
- blocks when required fields are invalid;
- does not modify a published FRM version;
- does not design fields/templates.

Exact response persistence and version fields are `TKT-BA-OPEN-005` and
`TKT-BA-OPEN-015`.

## 7. Approval Decision

BA states approval depends on Project/TicketType policy. The policy port returns
an explicit decision:

- approval required; or
- approval not required.

TKT-5B must not recreate Project/TicketType rules.

If required:

- Support Engineer can only reach `Pending Approval`;
- an Approver participant must be represented;
- Team Lead performs Approve or Reject;
- Reject requires reason and returns to `In Progress` under the SRS-derived
  matrix;
- Approve closes and records closure effects.

Approver selection and exact policy source remain BA-OPEN.

## 8. Resolve/Close Flows

### Approval required

```text
Resolve
  → recheck permission/scope/version/current state
  → require Resolution Summary
  → resolve/validate Dynamic Form version/response
  → receive approval-required decision
  → transition through TKT-5A to Pending Approval
  → persist resolution/evidence + Approver participant
  → append Activity/Audit
  → create notification intent when required
```

### Approval not required

```text
Resolve
  → same validation/form steps
  → transition to Resolved
  → Direct Close only through configured transition/policy
  → Close confirmation/service recheck
  → record ClosedAt/SLA outcome/Activity/notification intent
```

The SRS allows direct close from Resolved when policy permits. TKT-5B must not
skip `Resolved` or auto-close unless resolved configuration explicitly allows
that exact behavior.

### Reject

```text
Reject
  → Team Lead authorization + Approver/context validation
  → recheck Pending Approval + version
  → require reason
  → transition to In Progress
  → append Activity/Audit
  → notification intent to approved recipient rule
```

## 9. Close Confirmation UI

TKT-SC-03 requires:

- desktop and mobile dialog;
- TicketCode;
- reminder for Resolution Summary;
- reminder for required Dynamic Closure Form;
- Cancel;
- Close.

Close submit must recheck at service layer:

- permission;
- Data Scope;
- current state/version;
- Resolution Summary;
- form evidence/version;
- approval decision/status.

UI state captured before opening the dialog is never sufficient authority.

## 10. Closure Effects

On an approved Closed transition, orchestration must represent:

- canonical `Closed`;
- `ClosedAt`;
- SLA outcome supplied/recorded through SLA port;
- immutable Activity/Audit;
- versioned form response/evidence association;
- approval evidence when applicable;
- closure notification intent.

Exact multi-write order, fields and recovery belong to TKT-6. No full success
is returned if required persisted effects are missing. A downstream
notification delivery failure after the close result is persisted does not
rollback the Closed Ticket; it is logged and retried.

## 11. ViewModel And UI

Ticket Detail resolution area must support:

- Resolution Summary;
- loading the applicable Dynamic Form;
- required-field feedback from FRM validation;
- Resolve submit;
- Pending Approval state;
- Approve/Reject for valid actor;
- reject reason;
- Close confirmation;
- temporary failure preserving Summary/form/reason;
- stale reload.

Do not add:

- form designer;
- approval delegation;
- bulk approval;
- arbitrary approver selection unless BA/config supplies it;
- custom closure checklist outside Dynamic Form.

### Responsive

- Mobile: form fields stack; close dialog fits viewport and actions remain
  reachable.
- Tablet: form sections readable without overflow.
- Desktop: integrate existing Ticket Detail/modal pattern.

## 12. Current Mock Replacement

Current resolve/close:

- validates only Summary or `closureEvidence`;
- transitions legacy statuses directly;
- has no FRM/approval/versioned evidence;
- has no stale recheck at close dialog boundary.

TKT-5B replaces this path with:

- TKT-5A workflow contract;
- FRM mock port;
- approval policy result;
- participant/activity/SLA/notification intents;
- version-aware ViewModel.

Legacy `closureEvidence` may be removed from the new contract; do not map it
silently to Dynamic Form response.

## 13. Parallel Ownership

After TKT-5A:

- 5B-1 resolution/close prerequisite policies;
- 5B-2 FRM port mock/form rendering seam;
- 5B-3 approval/participant flow;
- 5B-4 close confirmation UI;
- 5B-5 closure effect/failure tests.

5B runs in parallel with 5C and must not edit exception-action policy.

## 14. Error And Concurrency Handling

| Case | Required behavior |
| --- | --- |
| Missing Summary | Block before mutation |
| Form missing/invalid | Block; preserve Summary/response |
| Ticket already Closed/Cancelled | Block/reload |
| Approval required but direct Close attempted | Block |
| Non-Team-Lead Approve/Reject | Block |
| Reject reason missing | Block |
| Stale status/version | No mutation; reload |
| Form service temporary failure | Preserve input; Retry |
| Required persisted closure effect/intent fails | No full success; recovery deferred |
| Notification transport fails after successful Close | Keep Closed; log/retry notification |

## 15. Out Of Scope

- FRM designer/template lifecycle.
- Approval policy authoring UI.
- SLA formula/outcome definition.
- Email/Teams transport.
- Escalate/Reopen/Cancel.
- Production response/participant/schema mapping.
- New status or approval role.

## 16. Test Matrix

### Resolution/form

- Missing Summary blocked.
- Missing/invalid required form blocked.
- Correct form version retained in result.
- Closed/Cancelled cannot Resolve.
- Temporary form error preserves input.

### Approval

- Required policy reaches Pending Approval.
- Required policy cannot direct Close.
- Non-required policy reaches Resolved and only configured direct Close.
- Valid Team Lead Approve reaches Closed.
- Reject requires reason and returns In Progress through core.
- Unauthorized/non-Approver action blocked.

### Close

- Dialog shows TicketCode and both reminders.
- Cancel makes no mutation.
- Close service rechecks permission/state/evidence/version.
- Closed result includes closure effect intents.
- Stale dialog submission makes no mutation.

### Responsive

- `390×844`;
- `820×1180`;
- `1440×900`.

## 17. BA-OPEN Gates

| ID | Allowed before resolution | Forbidden before resolution |
| --- | --- | --- |
| `TKT-BA-OPEN-001` | Mock resolve/close/approve/reject capabilities | Invent action codes |
| `TKT-BA-OPEN-003`, `TKT-BA-OPEN-006`, `TKT-BA-OPEN-007` | Activity/participant fixtures | Production Choice/participant/activity schema |
| `TKT-BA-OPEN-005` | Domain versioned response/evidence | Add response/outcome fields |
| `TKT-BA-OPEN-011` | SRS-derived transition fixture | Hard-code direct-close/submit mapping |
| `TKT-BA-OPEN-014` | SLA outcome intent | Production SLA outcome/event mapping |
| `TKT-BA-OPEN-015` | Explicit approval/form fixtures | Production policy/approver/persistence |
| `TKT-BA-OPEN-019` | Closure intent and NFR non-rollback behavior | Channel/template/recipient/dispatcher/retry configuration/deduplication |

## 18. Completion Gate

TKT-5B is complete at mock capability level when:

- Resolve/Close always validates Summary and applicable versioned form;
- approval-required and not-required fixtures follow distinct paths;
- only authorized Team Lead can Approve/Reject;
- Reject requires reason and returns through workflow core;
- close dialog/service rechecks fresh state/evidence;
- Closed result contains SLA/activity/evidence/notification intents;
- stale/error paths preserve form and do not overwrite;
- three responsive checkpoints pass;
- no FRM field/policy/action/schema is invented.

## 19. Handoff

TKT-5B hands Mock Integration Gate/TKT-6:

- resolution/approval commands and effect examples;
- FRM port contract tests;
- close-dialog/state-recheck tests;
- approval/no-approval flow evidence;
- multi-write failure matrix;
- unresolved `TKT-BA-OPEN-001`, `TKT-BA-OPEN-003`,
  `TKT-BA-OPEN-005`, `TKT-BA-OPEN-006`, `TKT-BA-OPEN-007`,
  `TKT-BA-OPEN-011`, `TKT-BA-OPEN-014`, `TKT-BA-OPEN-015` and
  `TKT-BA-OPEN-019`.
