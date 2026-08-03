# TKT Phase 2 — Create And Snapshot Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** Draft from the user-approved design; awaiting consolidated document review<br>
> **Execution status:** Blocked until TKT-0 contract is reviewed and implemented<br>
> **Authority:** BA-locked<br>
> **Module:** TKT — Vòng đời Ticket

## 1. Purpose

TKT-2 giao TKT-FR-01, TKT-FR-02, TKT-BR-01, TKT-BR-02 và TKT-FL-01:
tạo Ticket thủ công, cấp TicketCode duy nhất, lưu reference/snapshot và cho
phép retry mà không tạo Ticket một phần hoặc trùng.

Phase này hoàn thiện domain/service/ViewModel/Mock UI bằng TKT-0 ports. Cấp mã,
schema và consistency thật chỉ được cut over tại TKT-6.

## 2. Sources And Precedence

1. [`TKT SRS`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-tkt).
2. [`TKT Data Contract`](../../../.docs/documents/tss-tkt-sharepoint-lists-srs-v2.md).
3. [`TKT roadmap`](./2026-07-30-tkt-phased-delivery-roadmap-design.md).
4. [`TKT-0 contract`](./2026-07-30-tkt-phase-0-contract-foundation-design.md).
5. [`AGENTS.md`](../../../AGENTS.md).
6. Current Ticket intake form/route, Ticket number/context services and mock
   intake source as non-authoritative implementation evidence.

## 3. BA Trace

| BA source | TKT-2 responsibility |
| --- | --- |
| `TKT-FR-01` | Subject, Description, Channel, Customer, Project, Device/SN, Severity, Priority, Requester |
| `TKT-FR-01` validation | `ticket.create`, required/master/service validity, permission+reason override |
| `TKT-FR-01` derived acceptance | No partial Ticket; form retry |
| `TKT-FR-02` | Unique TicketCode; Customer/Project/SLA/Device snapshot |
| `TKT-FR-02` validation | Service-layer code, non-reuse, atomic/idempotent create |
| `TKT-BR-01` | TicketCode unique and not reused |
| `TKT-BR-02` | Customer Ticket requires Customer/Project; exception permission+reason |
| `TKT-FL-01` | Manual input/master/SN/Severity/Type/create and acknowledgement if configured |
| `TKT-SC-01` | Mobile Create Ticket navigation target |

TKT-FL-01 mentions Severity/Type while TKT-FR-01 names Severity/Priority. TKT-2
must not infer whether “Type” means TicketType at create time; classify
TicketType remains TKT-FR-03 unless BA resolves the ambiguity.

## 4. Prerequisites

TKT-0 must provide:

- canonical status/channel;
- create command/result;
- Ticket write/read ports;
- authorization/master-data/SLA/code allocator ports;
- snapshot seam;
- deterministic create fixtures;
- error/idempotency contract.

TKT-2 uses mock adapters for ADM, MDM and SLA.

## 5. Form Contract

Render only the inputs required by TKT-FR-01:

1. Subject;
2. Description;
3. Channel;
4. Customer;
5. Project;
6. Device/SN;
7. Severity;
8. Priority;
9. Requester.

Rules:

- Channel uses exactly Manual/Email/Chat/Hotline/Portal.
- Device/SN follows Data Contract optionality.
- Data Contract marks Customer/Project required, while BR-02 allows exception;
  exception behavior must go through policy, not optional UI alone.
- Priority source/value remains `TKT-BA-OPEN-002`.
- Requester persistence remains `TKT-BA-OPEN-005`.
- Do not add Region, Category, SLA policy selector, acknowledgement toggle or
  custom fields unless a BA contract supplies them.

## 6. Create Orchestration

Observable order:

```text
Submit create form
  → freeze one immutable command and correlation/idempotency identity
  → validate required input
  → authorize ticket.create
  → resolve/validate Customer, Project, Device, Severity and service facts
  → evaluate Customer/Project exception policy
  → resolve snapshot inputs
  → allocate TicketCode through TicketCodeAllocator
  → create Ticket + reference/snapshot + SLA snapshot if configured
  → return one success result with TicketCode
  → acknowledgement intent only if an approved/configured contract requires it
```

The exact persistence transaction is not implemented in this phase. Mock
orchestration must expose failure points so TKT-6 can prove no partial result.

## 7. Validation Rules

### Direct BA rules

- Actor has `ticket.create`.
- Required inputs are present.
- Referenced master data is valid/active.
- Service is valid.
- Customer Ticket has Customer and Project.
- Override requires permission and reason.

### No-guess rules

- Do not derive override permission code.
- Do not infer what qualifies as a Customer Ticket.
- Do not infer service-active override conditions.
- Do not treat missing Device as invalid.
- Do not force an SLA policy when none is configured.
- Do not use the existing `region`, `categoryId` or `slaPolicyId` form fields as
  BA-required inputs.

## 8. TicketCode Contract

Mock behavior must prove:

- code is unique;
- code is never reissued after allocation;
- retry of the same idempotent request does not create a second Ticket;
- concurrent requests cannot receive the same code;
- caller cannot provide or edit generated code.

Current `prefix-YYYYMMDD-####` behavior has no BA authority. It may be kept only
inside a test fixture clearly marked mock; it cannot become production format
without resolving `TKT-BA-OPEN-008`.

## 9. Snapshot Contract

At creation, capture:

- Customer reference and snapshot;
- Project reference and snapshot;
- Device reference/serial snapshot when present;
- SLA snapshot when configured.

Rules:

- Snapshot is immutable historical data for the created Ticket.
- Later master-data edits do not alter the fixture snapshot.
- Reference identity and snapshot are distinct concepts.
- Exact snapshot fields/storage are not inferred from current JSON or code.
- Ticket creation without configured SLA is valid if other BA validation
  passes.

## 10. Idempotency And Failure Semantics

| Failure point | Required observable result |
| --- | --- |
| Validation/permission/master data | No code allocation and no Ticket |
| Code allocation unavailable | No Ticket; same form can retry |
| Ticket/snapshot write fails | No successful Ticket result |
| SLA snapshot write fails when required | No successful partial create |
| Response lost after successful create | Retry resolves to same logical Ticket |
| Duplicate correlation | No second Ticket/code |
| Acknowledgement/notification delivery unavailable after Ticket creation | Do not rollback Ticket; record/retry through approved integration contract |

Mock tests may represent compensation/recovery results, but SharePoint strategy
is deferred to `TKT-BA-OPEN-009` and TKT-6C.

## 11. ViewModel And UI

Required state:

- editable form values;
- field validation;
- submitting;
- safe dependency/persistence error;
- successful TicketCode result.

Required behavior:

- temporary failure keeps entered values;
- double-submit cannot create two in-flight logical requests;
- retry reuses the same correlation/idempotency identity until the form is
  deliberately reset after success;
- success navigates/displays only through an existing route behavior confirmed
  during implementation planning;
- raw SharePoint/adapter errors are not shown.

### Responsive

- Mobile `<=768px`: fields stack, primary action remains reachable.
- Tablet `769–1024px`: grouped fields remain readable without overflow.
- Desktop `>=1025px`: use existing page layout; no new dashboard or wizard.

No multi-step wizard is required by BA.

## 12. Current Mock Migration

Current intake flow has Summary/requester/source/severity and creates a
simplified Ticket directly. TKT-2 must:

- replace Summary with distinct Subject and Description behavior;
- use canonical Channel;
- add exact BA inputs;
- route validation through service/policy;
- stop creating simplified Ticket directly from data source;
- stop requiring legacy region/category shape;
- treat current TicketNumberService format as mock only;
- preserve useful layout/test harness where compatible.

INT source integration is not implemented here. TKT-2 exposes the same
idempotent create boundary that TKT-6B can adapt for confirmed Intake.

## 13. Parallel Ownership

TKT-2 may split:

- TKT-2A: form/ViewModel;
- TKT-2B: create validation and Project exception policy seam;
- TKT-2C: TicketCode allocator mock and concurrency tests;
- TKT-2D: snapshot builder and MDM/SLA fixtures;
- TKT-2E: orchestration/idempotency/failure tests.

TKT-2 does not edit queue, triage, activity or transition implementation.

## 14. Out Of Scope

- Triage classification/routing: TKT-3.
- Assignment/participants.
- Worklog/SLA milestone.
- Workflow beyond initial BA result.
- INT ingestion, parsing or source attachment.
- SharePoint allocator/schema/transaction.
- Real acknowledgement/template/notification.
- TicketCode format decision.
- New field or permission definition.

## 15. Test Matrix

### Validation/policy

- `ticket.create` deny stops before mutation.
- Required Subject/Description/Channel/Customer/Project/Severity/Priority/
  Requester paths.
- Optional Device path.
- Invalid/inactive master or service blocked.
- Exception without permission/reason blocked.
- Approved exception fixture allowed without turning BA-OPEN into algorithm.

### Code/idempotency

- Sequential codes unique in mock.
- Concurrent allocation unique.
- Allocated code not reused after downstream failure.
- Same correlation retry returns same logical outcome.
- New correlation creates a different Ticket.

### Snapshot

- Customer/Project/Device reference and snapshot preserved.
- SLA snapshot only when configured.
- Later source fixture mutation does not change Ticket snapshot.

### ViewModel/component

- Submit loading and double-submit guard.
- Temporary error preserves form.
- Retry reuses correlation.
- Success exposes TicketCode.
- Only nine BA input groups render.
- Canonical five Channel values.

### Responsive

- `390×844`;
- `820×1180`;
- `1440×900`.

## 16. BA-OPEN Gates

| ID | Allowed before resolution | Forbidden before resolution |
| --- | --- | --- |
| `TKT-BA-OPEN-001` | Exact `ticket.create`; mock override capability | Invent override action code |
| `TKT-BA-OPEN-002` | Fixture-supplied Priority | Production Choice/source/order |
| `TKT-BA-OPEN-004`, `TKT-BA-OPEN-005` | Domain/mock snapshot and Requester facts | Add/map SharePoint fields |
| `TKT-BA-OPEN-008` | Deterministic mock allocator | Production code format/sequence |
| `TKT-BA-OPEN-009` | Failure seam and expected atomic result | Claim SharePoint atomicity |
| `TKT-BA-OPEN-010` | Explicit exception fixture | Production Customer-ticket/override rule |
| `TKT-BA-OPEN-019` | Optional intent seam | Choose notification channel/template |
| `TKT-BA-OPEN-020` | Create contract callable by mock INT | Real INT handoff/acknowledgement |

## 17. Completion Gate

TKT-2 is complete at mock capability level when:

- form contains all and only TKT-FR-01 input groups;
- authorization/validation happen before mutation;
- Customer/Project exception is policy-driven and unresolved parts stay open;
- mock TicketCode is unique/non-reused/idempotent under tests;
- reference/snapshot facts are immutable;
- configured SLA snapshot is represented without requiring SLA for every Ticket;
- failure never returns a partial success;
- retry preserves form and logical request identity;
- all three responsive checkpoints pass;
- no production schema/format/notification behavior is guessed.

## 18. Handoff

TKT-2 hands TKT-6:

- create command/result contract examples;
- code allocator contract suite;
- snapshot fixtures;
- failure-point and retry matrix;
- create UI/ViewModel evidence;
- unresolved `TKT-BA-OPEN-001`, `TKT-BA-OPEN-002`,
  `TKT-BA-OPEN-004`, `TKT-BA-OPEN-005`, `TKT-BA-OPEN-008`,
  `TKT-BA-OPEN-009`, `TKT-BA-OPEN-010`, `TKT-BA-OPEN-019` and
  `TKT-BA-OPEN-020`.
