# TKT Phase 6 — Production Integration And Cutover Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** Draft from the user-approved design; awaiting consolidated document review<br>
> **Execution status:** Blocked until capability phases pass the Mock Integration Gate and production BA-OPEN items are resolved<br>
> **Authority:** BA-locked<br>
> **Module:** TKT — Vòng đời Ticket

## 1. Purpose

TKT-6 replaces mock ports with verified SharePoint and module adapters,
finalizes multi-write consistency/recovery, connects approved notification
transport, runs security/performance/responsive/E2E verification and enables
the SharePoint runtime.

TKT-6 does not redesign capability behavior. If real integration exposes a
missing field, action or rule, it must return to the BA-OPEN/change-control
process rather than adding a production assumption.

## 2. Sources And Precedence

1. [`TKT SRS`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-tkt).
2. [`TKT Data Contract`](../../../.docs/documents/tss-tkt-sharepoint-lists-srs-v2.md).
3. [`TKT roadmap`](./2026-07-30-tkt-phased-delivery-roadmap-design.md).
4. [`TKT-0`](./2026-07-30-tkt-phase-0-contract-foundation-design.md).
5. TKT-1 through TKT-5C phase designs in this directory.
6. [`AGENTS.md`](../../../AGENTS.md).
7. Existing SharePoint repositories/configuration and composition/runtime code.

Internal field names must be discovered/verified. Display names or current
legacy mapper constants are not authority.

## 3. BA Trace

TKT-6 does not own new user behavior. It must provide production evidence for:

- TKT-FR-01 through TKT-FR-10;
- TKT-BR-01 through TKT-BR-09;
- TKT-FL-01 through TKT-FL-05;
- TKT-SC-01 through TKT-SC-03;
- TKT Ticket/Activity/Participant Data Contract;
- cross-module dependency statements in TKT 10.1;
- NFR 14.1: default-filter Ticket list `≤5 giây` with at least `50`
  concurrent users;
- NFR 14.2–14.3: Microsoft 365/site access, service-layer RBAC/Data Scope,
  snapshots, Close evidence and important-change audit;
- NFR 14.4–14.5: Teams desktop/responsive, clear action state/form retention,
  retry, notification non-rollback and multi-list consistency;
- NFR 14.6–14.8: no SPFx background work, correlation/timeout/retry,
  integration logs, separated services/tests and versioned schema deployment.

Each integration task must name the phase contract it implements and the
BA-OPEN resolutions it relies on.

## 4. Entry Gate

TKT-6 starts only when:

- TKT-0 contract suite passes;
- TKT-1/2/3/4/5A/5B/5C mock completion gates pass;
- Mock Integration Gate covers FL-01–FL-05;
- production-blocking BA-OPEN required by the selected adapter has a recorded
  BA/Owner resolution;
- SharePoint lists/libraries/permissions are available for discovery;
- no unresolved dirty worktree conflict overlaps the target files.

An individual adapter lane may begin when its own prerequisites are met, but
TKT-6E cutover waits for all mandatory lanes.

## 5. Workstream TKT-6A — SharePoint Discovery And Adapters

### 5.1 Schema discovery

For every list/library:

1. Record list identity/title and environment variable.
2. Read actual field metadata.
3. Verify internal name, type, required, unique and indexed attributes.
4. Verify Choice values.
5. Verify Lookup target and ID payload.
6. Verify Person field multiplicity and payload.
7. Verify DateTime storage/serialization.
8. Verify attachment library path, metadata and permissions.
9. Compare actual schema with SRS Data Contract and approved schema-gap
   decisions.
10. Stop on mismatch; do not adapt by guessing.

`CustomerId/Code`, `ProjectId/Code`, `DeviceId/Serial` in the Data Contract do
not authorize inventing exact pairs of physical field names. Discovery/approval
must resolve them.

### 5.2 Repository boundaries

Production repositories:

- Ticket read/query;
- Ticket create/update;
- Activity append/read;
- Participant read/write;
- attachment library;
- approved consistency/idempotency support.

Each repository:

- implements a TKT-0 port;
- maps external item to TKT-owned domain;
- contains no UI/RBAC/workflow rule;
- separates mapper/query/payload serializer when responsibilities are
  independent;
- normalizes raw technical errors without leaking OData to UI.

### 5.3 Query requirements

- Apply Data Scope and user filters at source.
- Use verified indexed fields.
- Select only required fields.
- Use bounded pages and `nextLink`/continuation.
- Never set `$top >= 5000`.
- Never use OData `ne` for large-list filtering.
- Never full-scan on the client.
- Avoid uncontrolled lookup/person expansion.
- Test each TKT-FR-10 filter and each queue mode against production-like data.

### 5.4 Mapper tests

- Choice/status/channel canonical mapping.
- Lookup/person/date payload round trip.
- Snapshot/reference separation.
- Missing optional Device/SLA.
- Rejected unknown/legacy values on the new production path.
- Activity/participant fields after approved schema gap resolution.

## 6. Workstream TKT-6B — Cross-Module Adapters

Adapters live at a public integration/composition boundary, not inside source
feature implementations.

### ADM

- map approved TKT capabilities to exact action codes;
- resolve current Data Scope;
- route Team suggestion;
- provide permitted Team/Region/Project facts.

TKT does not read ADM internal repositories directly.

### MDM

- validate/resolve Customer, Project, Device, Severity and service;
- return immutable snapshot inputs;
- distinguish inactive/invalid references;
- do not let TKT modify MDM masters.

### SLA

- resolve applicable policy snapshot when configured;
- create/read deadlines and status through SLA public contract;
- record milestone/Event and closure outcome;
- apply Waiting/Reopen/Cancel behavior only from approved SLA rule.

TKT does not embed or duplicate the SLA engine.

### FRM

- resolve published Dynamic Closure Form version;
- render/validate versioned response through approved contract;
- resolve Project/TicketType approval policy if FRM is the approved owner;
- resolve notification template only when approved;
- keep historical version/response association.

TKT does not implement FRM designer/template lifecycle.

### INT

- accept only confirmed intake;
- map source correlation/idempotency to TKT create command;
- preserve source linkage according to approved schema;
- return Ticket acknowledgement/result contract;
- never let INT bypass `ticket.create`, validation or snapshot rules.

### Adapter contract rule

Every real adapter must pass the same reusable contract suite as its mock.
Cross-feature implementation imports are forbidden.

## 7. Workstream TKT-6C — Consistency, Idempotency And Recovery

### 7.1 Multi-write inventory

| Use case | Required logical writes/effects |
| --- | --- |
| Create | Code allocation, Ticket, references/snapshots, SLA snapshot, optional acknowledgement intent |
| Triage | Ticket classification, transition, Activity/Audit |
| Assign/Reassign | Ticket assignment, participants, history, notification intent |
| Worklog | Activity and optional attachment/link |
| Milestone | first value, SLA Event, audit on correction |
| Resolve/Approval/Close | Ticket state/timestamps/Summary, form response/version, participant/approval, SLA outcome, Activity, notification |
| Exception actions | Ticket/assignment/SLA configured effects, Activity/Audit, notification |

### 7.2 Required properties

For every use case:

- stable correlation/idempotency identity;
- retry behavior documented and tested;
- duplicate side effects detectable/prevented;
- expected-version check where state can race;
- partial failure never reported as full success;
- downstream notification delivery failure is the NFR exception: it does not
  rollback an already successful Ticket mutation and is logged/retried;
- recoverable state identifiable;
- approved compensation/reconciliation behavior;
- audit evidence linking one logical operation.

### 7.3 No assumed SharePoint transaction

SharePoint multi-list writes are not declared atomic by this design. The
production strategy may require an operation record, outbox, compensation or
external flow, but any new persistence field/list must be approved under
`TKT-BA-OPEN-004`, `TKT-BA-OPEN-005`, `TKT-BA-OPEN-009` and
`TKT-BA-OPEN-019`.

Implementation must not hide best-effort writes behind a success response.

### 7.4 Failure-injection suite

Inject failure after every write/effect boundary and verify:

- reported outcome;
- data left behind;
- retry result;
- duplicate prevention;
- recovery action;
- Activity/Audit truthfulness;
- notification deduplication.

## 8. Workstream TKT-6D — Notification Integration

TKT-FR-04, TKT-FR-08 and TKT-FR-09 require notification outcomes. TKT
capability phases create `NotificationIntent`; this workstream connects an
approved dispatcher.

Required before connection:

- event-to-template mapping;
- recipient rule;
- channel;
- template owner/version;
- delivery/integration logging behavior;
- retry schedule/limit;
- idempotency/deduplication store;
- audit/integration result.

Rules:

- Email or Teams is used only if BA/config explicitly selects it.
- FRM template is used only where an approved FRM contract owns it.
- Telegram is not implemented because TKT BA does not require it.
- No secret/token is stored in `.env` or `.env.staging`.
- No hard-coded email subject/body remains on the production path.
- In-memory deduplication is insufficient for production.
- Notification delivery failure does not rollback the Ticket.
- Delivery failure writes Notification/Integration Log with correlation,
  channel, status, retry count and a shortened safe error, then follows the
  approved retry configuration.
- Customer content, token and secret are never written to console or
  notification log.

If channel/template/recipient/dispatcher/retry configuration/deduplication is
unresolved, production notification remains integration-blocked rather than
silently dropping it.

## 9. Workstream TKT-6E — Runtime, E2E And Cutover

### 9.1 Composition

- Construct adapters at the existing composition/runtime boundary.
- Feature UI receives ViewModel/service contracts, not SharePoint clients.
- Register one Ticket route/detail/create route set only.
- Keep mock runtime for tests/local development.
- Keep SharePoint runtime rejected until every adapter required by visible TKT
  flow is available.
- SPFx does not run background dispatch/retry. Any required background delivery
  uses an approved Power Automate/Graph/Azure Function integration.

### 9.2 Environment

- List/library configuration is changed through `.env` and `.env.staging`.
- Keep variable names synchronized between environments.
- Do not put password/token/client secret in these files.
- Do not edit generated `src/config/EnvConfig.ts` directly.

### 9.3 Cutover sequence

1. Verify schema discovery evidence.
2. Run mock and real adapter contract suites.
3. Run security/large-list/failure-injection tests.
4. Run FL-01–FL-05 E2E against production-like environment.
5. Run SC-01–SC-03 responsive/accessibility checkpoints.
6. Verify audit/Activity/SLA/notification evidence.
7. Verify no mock or legacy contract is reachable in SharePoint mode.
8. Enable SharePoint runtime through the existing data-source switch.
9. Execute smoke test.
10. Keep a reversible switch back to mock/non-production path according to the
    approved deployment procedure; do not destroy production data.

Mock data migration is not required.

## 10. Security Verification

- Every query applies current ADM Data Scope at source.
- Every command rechecks permission and scope at service boundary.
- User must be authenticated to Microsoft 365 and authorized for the TSS Site.
- UI action visibility is not treated as authorization.
- Assignment validates Team/scope/active staff.
- Approval validates Team Lead/Approver context.
- Attachment access follows verified library permission.
- Error messages do not expose raw OData, internal field, stack or identity
  detail.
- Token/secret is not stored in SharePoint Lists, SPFx bundle or environment
  files, and sensitive customer content is not written to console/log.
- Do not use broad item-level permissions as the TKT authorization model.
- Export/bulk mutation does not exist in TKT scope.
- Cross-module adapters expose least necessary data.

## 11. Performance And Large-List Verification

- Test bounded first page and continuation.
- Test combined indexed filters used by queue modes.
- Verify no full scan or unbounded `$top`.
- Test stale response cancellation/ignore on rapid query changes.
- Prove the default-filter Ticket list loads in `≤5 giây` with at least `50`
  concurrent users.
- Verify minimal `$select` and no deep lookup/person expansion on large query.
- Record list size, query shape, selected fields and continuation evidence.
- Stop if required filter cannot use an approved indexed strategy.

## 12. E2E Matrix

### FL-01

- manual create success;
- invalid/inactive service;
- permitted/unpermitted Project exception;
- idempotent retry after lost response;
- unique/non-reused TicketCode;
- snapshots including optional SLA.

### FL-02

- triage classification/service/SLA/routing;
- no suggestion;
- assign Team/Primary/Collaborator;
- inactive/out-of-team assignee;
- concurrent reassign reload;
- history/notification intent and delivery result.

### FL-03

- Start Work;
- Worklog with file success;
- Worklog with file failure under approved policy;
- milestone first value/duplicate/correction;
- Waiting/Resume under approved SLA policy;
- ordered timeline.

### FL-04

- Resolve with required Summary/form;
- missing form field;
- approval not required/direct close policy;
- approval required/Approve;
- Reject with reason to In Progress;
- stale Close dialog;
- SLA outcome/closure notification.

### FL-05

- configured Escalate for each BA level;
- missing route/reason;
- Reopen and approved SLA behavior;
- Cancel from allowed/disallowed state;
- stale action;
- history retained/no physical delete.

### FR-10 and screens

- all five queue tabs;
- every filter;
- My Tickets/Team Queue scope leakage tests;
- pagination/large list;
- Ticket Detail action availability;
- SC-03 Close confirmation.

## 13. Responsive And Accessibility Gate

For SC-01/02/03:

- mobile `390×844`;
- tablet `820×1180`;
- desktop `1440×900`.

Verify:

- no page-level horizontal overflow;
- inputs/actions remain reachable;
- queue becomes compact list on mobile;
- Ticket Detail/Worklog sections stack correctly;
- dialogs fit viewport;
- keyboard/focus/labels/status/error semantics;
- color is not the only status/SLA signal.

These concrete sizes test project breakpoints; they do not add product
behavior.

## 14. Current Runtime Cutover

Current `TssRuntimeFactory` intentionally rejects `sharepoint`. TKT-6 must not
weaken this fail-fast guard early.

The guard changes only after:

- all TKT-visible production adapters exist;
- public contract suites pass;
- no `MockTicketDataSource`, `MockTicketCommands` or mock intake object is
  composed in SharePoint mode;
- legacy Ticket status/channel/model is not consumed on new path;
- all required environment values validate at startup;
- missing adapter/config still fails safely instead of falling back to mock.

No silent production fallback to mock is allowed.

## 15. Parallel Ownership

TKT-6 can split:

- 6A Ticket/Activity/Participant/attachment SharePoint adapters;
- 6B ADM/MDM/SLA/FRM/INT adapters;
- 6C consistency/idempotency/recovery;
- 6D notification dispatcher;
- 6E composition/E2E/cutover after the above.

Shared schema/contract changes require one owner and BA-OPEN resolution before
parallel implementation. Do not let two lanes edit runtime composition
simultaneously.

## 16. Out Of Scope

- New Ticket feature or screen.
- Changes to ADM/MDM/SLA/FRM/INT business behavior.
- Telegram.
- Data migration from mock.
- New SharePoint field/list without approval.
- New workflow status/action.
- Analytics/export/saved view/dashboard.
- Auto-escalation/scheduler not required by BA.

## 17. BA-OPEN Production Gate

Before final cutover, resolve all applicable roadmap entries:

- `TKT-BA-OPEN-001`: action mappings;
- `TKT-BA-OPEN-002` and `TKT-BA-OPEN-003`: Priority/ActivityType choices;
- `TKT-BA-OPEN-004` through `TKT-BA-OPEN-007`: physical schema and
  relations;
- `TKT-BA-OPEN-008` through `TKT-BA-OPEN-010`:
  code/idempotency/create/override;
- `TKT-BA-OPEN-011` through `TKT-BA-OPEN-017`:
  transitions/SLA/assignment/approval/escalation/reopen/cancel;
- `TKT-BA-OPEN-018`: query/tab/risk semantics;
- `TKT-BA-OPEN-019`: notification;
- `TKT-BA-OPEN-020`: INT handoff;
- `TKT-BA-OPEN-021`: attachment.

An entry can remain unresolved only if the affected behavior is not exposed in
SharePoint mode. Since TKT-6 aims at full TKT cutover, mandatory FR behavior
cannot be waived silently.

## 18. Completion Gate

TKT-6 completes only when:

- every production adapter passes its mock-shared contract suite;
- schema/internal names/payloads are verified, not inferred;
- Data Scope/permission is enforced at query/service boundaries;
- large-list query uses indexes, bounded paging and continuation;
- every multi-write failure point has approved recovery and passing test;
- no duplicate TicketCode/Activity/milestone/notification under retry tests;
- FRM version/approval and SLA outcome paths pass;
- notification uses only approved channel/template/recipient;
- notification delivery failure keeps the Ticket result and has
  correlation/status/retry evidence;
- important Ticket/assignment/status/SLA/approval changes audit
  actor/time/action/entity/before-after as applicable;
- default-filter list meets `≤5 giây` at minimum `50` concurrent users;
- FL-01–FL-05 and SC-01–SC-03 pass E2E/responsive checks;
- SharePoint mode has no mock/legacy fallback;
- mock mode remains available for independent development/tests;
- no physical Ticket delete exists;
- every SharePoint schema change has version, migration script and deployment
  documentation;
- all mandatory BA-OPEN entries have recorded resolution.

## 19. Handoff

TKT-6 handoff must include:

- schema discovery matrix;
- approved schema-gap decisions;
- adapter contract test results;
- large-list query evidence;
- security/scope test evidence;
- failure-injection/recovery report;
- notification delivery/deduplication evidence;
- E2E and responsive evidence;
- environment/cutover checklist;
- remaining operational risks, if any.

No stage, commit, push, merge or PR is performed unless the user explicitly
requests it.
