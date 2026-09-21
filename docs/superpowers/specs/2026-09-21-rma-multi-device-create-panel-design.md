# RMA Multi-Device Create Panel — Design Spec

> **Date:** 2026-09-21  
> **Design status:** Draft for user review  
> **Execution status:** No implementation until this spec and the follow-up implementation plan are approved  
> **Module:** RMA  
> **Target stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8

## 1. Purpose

Improve the Ticket RMA creation panel so that it is safe for a single Device
and efficient for multiple Devices in the same Ticket Project.

The completed panel must:

- default to the Device linked directly to the Ticket;
- make selecting a different Device explicit;
- support selecting multiple eligible Devices from the Ticket Project;
- create one independent RMA Case and RMA code per Device;
- preserve successful rows when another row fails;
- report success or failure per Device and retry failed rows safely;
- preserve the existing authorization, workflow, audit and email behavior for
  every RMA Case.

The design addresses the observed TestSite case where Ticket 85 belongs to
Project `TOFBCTS21216`, which exposes 144 eligible Devices in the current
single-select dropdown.

## 2. Current Behavior and Problem

The existing flow is:

```text
TicketRmaExtension
  → RmaCreatePanel
    → useRmaCreateVM
      → RmaCaseService.prepareCreate(ticketId, actor)
      → RmaCaseService.create(command)
```

`prepareCreate` loads eligible Devices from the Ticket Project. The current
panel then renders every eligible Device in one searchable dropdown. It prefers
the Ticket Device when that Device remains eligible, but the UI does not explain
that preference and permits an immediate change to any other Project Device.

Observed risks:

- a Project may contain hundreds of Devices;
- a user can accidentally create an RMA for a Device other than the Ticket
  Device;
- the footer says only `Tạo RMA`, so the final action does not repeat the
  selected serial;
- the panel does not show RMAs already created for the Ticket;
- creating several legitimate RMAs requires reopening and completing the panel
  repeatedly;
- the current success state represents only one RMA ID.

## 3. Product Decisions

### 3.1 One Ticket may have many RMA Cases

Each selected Device creates a separate RMA Case with its own:

- internal RMA code;
- old Device and serial snapshot;
- lifecycle status and events;
- active-Device uniqueness key;
- NotificationLog/email delivery;
- retry and reconciliation state.

The system must not create one shared RMA Case containing multiple Devices.

### 3.2 One active RMA per Device

The existing active-Device uniqueness rule remains authoritative. A Device with
an active RMA is unavailable regardless of whether that RMA belongs to the
current Ticket or another Ticket.

### 3.3 Two creation modes

The panel offers:

```text
● Một thiết bị
○ Nhiều thiết bị
```

`Một thiết bị` is always the default when the panel opens. Mode selection is
local form state and is never inferred from how many Devices the Project has.

### 3.4 Bulk creation creates Draft cases only

Bulk mode creates each RMA at `Draft`. Existing backfill remains available in
single mode only.

Reason: backfill beyond Draft can require per-Device dates, outcome-specific
fields and replacement serials. Treating these as shared values could create
incorrect historical records. Bulk backfill is explicitly out of scope until a
separate per-row data-entry design is approved.

### 3.5 Partial success is retained

Bulk creation is not an all-or-nothing transaction. Each Device is an
independent business operation. If one row fails, successful RMAs remain
created and are shown to the user.

## 4. User Experience

### 4.1 Shared panel structure

The panel retains the current sections but changes their order:

1. Ticket context;
2. creation mode;
3. Device selection;
4. common ownership and plan fields;
5. backfill fields in single mode only;
6. pre-submit review;
7. result summary.

The Ticket, Customer and Project are read-only and always originate from the
loaded Ticket snapshot.

### 4.2 Single-Device mode

When the Ticket Device is eligible:

- select it automatically;
- place it first;
- show `Thiết bị của Ticket` next to it;
- keep the normal selector closed until the user chooses
  `Chọn thiết bị khác trong dự án`.

The footer action includes the selected serial:

```text
Tạo RMA cho AGM1903J0D6
```

If the user selects another Device, show a visible warning:

> Thiết bị được chọn khác với thiết bị của Ticket. Một hồ sơ RMA riêng sẽ được
> tạo cho serial này.

If the Ticket Device is unavailable, do not silently select the first Project
Device. Show the specific reason and require the user to choose another Device
explicitly.

### 4.3 Multi-Device mode

Multi mode replaces the single dropdown with a searchable selection list.

Each row shows:

- checkbox;
- Device code;
- serial;
- Device name when present;
- warranty Vendor;
- `Thiết bị của Ticket` badge when applicable;
- eligibility state or blocking reason.

Controls:

- search by Device code, serial or Device name;
- `Chọn tất cả kết quả hợp lệ đang lọc`;
- `Bỏ chọn tất cả`;
- selected count;
- eligible/total Project Device count;
- pagination or bounded virtualized rendering for large Projects.

`Chọn tất cả` applies only to the current filtered eligible set. It never
selects disabled rows.

### 4.4 Unavailable Devices

Unavailable Project Devices remain visible when the user requests to view them,
but are disabled with one explicit reason:

- `DEVICE_NOT_OPERATING` — Device is not Operating;
- `DEVICE_SERIAL_MISSING` — serial is missing or invalid;
- `DEVICE_VENDOR_MISSING` — active Vendor cannot be resolved;
- `ACTIVE_RMA_EXISTS` — an active RMA already owns the Device key;
- `DEVICE_PROJECT_MISMATCH` — defensive failure if the Device no longer belongs
  to the Ticket Project.

Default list presentation shows eligible rows first. A filter lets the user
include unavailable rows.

### 4.5 Common fields

The following fields apply to every selected Device:

- Owner;
- RMA created date;
- expected outcome;
- notes.

In single mode, Vendor remains visible and editable as it is today, defaulted
from the Device.

In multi mode, Vendor is resolved per Device and displayed per row. There is no
global Vendor override. A Device without a valid active Vendor cannot be
selected.

Vendor SR number and Vendor RMA number remain available in single mode. They are
hidden in multi mode because each Case may receive different external numbers;
users update them on the individual RMA detail after creation.

### 4.6 Existing Ticket RMAs

The panel shows a compact read-only section for existing RMAs linked to the
Ticket:

```text
RMA đã có của Ticket
• RMA-20260921-OPEN9D31 · FCH16237DZC · Đang tạo
• RMA-20260921-OPENC021 · AGM1903J0D6 · Đang tạo
```

The section is informational. Device eligibility remains determined by the
active-Device rule, not merely by Ticket history.

### 4.7 Confirmation

Single mode for the unchanged Ticket Device does not add another confirmation.

Single mode with a different Device and all multi-mode submissions require a
confirmation dialog containing:

- Ticket code;
- number of independent RMA Cases;
- selected serials;
- reminder that each Device receives a separate RMA code;
- Cancel and Confirm actions.

The confirm button is disabled while submission is running.

### 4.8 Result state

Single success keeps the current detail action.

Bulk result shows one row per Device:

```text
AGM1903J0D6  ✓ RMA-20260921-ABC123  Mở chi tiết
FCH16237DZC  ✓ RMA-20260921-DEF456  Mở chi tiết
FOX1621GXZC  ✕ Thiết bị đã có RMA đang hoạt động
```

Available actions:

- open each successful RMA;
- open the Ticket-filtered RMA list;
- retry failed rows;
- close the panel;
- start another selection after all pending results are resolved.

The panel must never describe a partially successful operation as a total
failure.

## 5. Domain and Service Contracts

### 5.1 Prepared Device option

Preparation must distinguish all Project Devices from selectable Devices.

```typescript
export type RmaCreateDeviceBlockReason =
  | "DEVICE_NOT_OPERATING"
  | "DEVICE_SERIAL_MISSING"
  | "DEVICE_VENDOR_MISSING"
  | "ACTIVE_RMA_EXISTS"
  | "DEVICE_PROJECT_MISMATCH";

export interface IRmaCreateDeviceOption {
  readonly device: IRmaDeviceSnapshot;
  readonly isTicketDevice: boolean;
  readonly eligible: boolean;
  readonly disabledReason?: RmaCreateDeviceBlockReason;
  readonly existingRmaCaseId?: number;
}
```

`IRmaPrepareCreateResult` adds:

```typescript
readonly ticketDeviceId?: number;
readonly deviceOptions: readonly IRmaCreateDeviceOption[];
readonly existingTicketRmas: readonly {
  id: number;
  code: string;
  oldDeviceId: number;
  oldSerialSnapshot: string;
  status: RmaStatus;
}[];
```

The existing `devices` field may be retained during migration as the eligible
projection of `deviceOptions`, but there must be one canonical eligibility
calculation.

### 5.2 Bulk command

```typescript
export interface IRmaBulkCreateItem {
  readonly oldDeviceId: number;
  readonly vendorId: number;
  readonly openOperationKey: string;
}

export interface IRmaBulkCreateCommand {
  readonly actor: IRmaActor;
  readonly ticketId: number;
  readonly ownerId: number;
  readonly rmaCreatedAt: string;
  readonly outcomeType: RmaOutcome;
  readonly notes?: string;
  readonly items: readonly IRmaBulkCreateItem[];
}
```

Every item carries a stable unique `openOperationKey`. The ViewModel retains
the key for that Device across retries while the panel remains open.

### 5.3 Bulk result

```typescript
export type RmaBulkCreateItemResult =
  | {
      readonly deviceId: number;
      readonly kind: "created" | "already-created";
      readonly rmaCase: IRmaCase;
    }
  | {
      readonly deviceId: number;
      readonly kind: "failed";
      readonly errorCode: RmaErrorCode;
      readonly message: string;
    };

export interface IRmaBulkCreateResult {
  readonly items: readonly RmaBulkCreateItemResult[];
  readonly createdCount: number;
  readonly failedCount: number;
}
```

`already-created` is a successful idempotent reconciliation result, not a
failure.

## 6. Target Architecture

```text
RmaCreatePanel
  → useRmaCreateVM
    → RmaCaseService.prepareCreate
    → RmaCaseService.create                  (single)
    → RmaBulkCreateService.createMany        (multi)
      → RmaCaseService.create                (one call per Device)
        → repositories + event + post-commit effects
```

`RmaBulkCreateService` is a separate use-case coordinator because
`RmaCaseService` already contains several responsibilities and exceeds the
project's soft file-size review threshold. The bulk service must reuse the
existing single-Case `create` path rather than duplicate authorization,
uniqueness, persistence, event or notification rules.

The React component does not construct services, inspect SharePoint fields or
make authorization decisions.

## 7. Bulk Execution Semantics

### 7.1 Validation before execution

The bulk service rejects the whole command before creating any Case when:

- Ticket ID, Owner, date or item list is missing;
- the item list is empty;
- duplicate Device IDs exist in the command;
- duplicate or missing operation keys exist;
- the selected count exceeds the configured UI/service limit;
- the Ticket itself is not eligible for RMA creation.

Recommended initial maximum: 25 Devices per confirmation. This is a product
safety limit, not a SharePoint page-size substitute.

### 7.2 Per-item execution

After command-level validation, items execute sequentially in stable selection
order. Sequential processing avoids bursts against SharePoint and preserves a
clear result order.

For each item, `RmaCaseService.create` revalidates:

- current `rma.create` permission and Data Scope;
- Ticket state/type/scope;
- Device membership in the Ticket Project;
- Operating status and serial;
- Vendor/Owner/date requirements;
- active RMA uniqueness.

### 7.3 Failure handling

Expected `RmaDomainError` failures become safe per-row results. Unexpected
errors become `RMA_OPERATION_FAILED` without exposing raw SharePoint responses
to the UI.

Successful previous rows are not deleted or rolled back. Retry submits only
failed rows using their original operation keys.

Closing and reopening the panel generates a new set of operation keys. If a
prior request actually succeeded but its response was lost, active-Device
uniqueness prevents a second active RMA; same-session retry additionally
reconciles by the retained operation key.

## 8. Email, Activity and Audit

Each successful RMA uses the existing post-commit path:

- append one RMA Created activity to the Ticket;
- create one NotificationLog item for the RMA Owner;
- dispatch that notification through the existing Power Automate email sender;
- retain existing warning/retry behavior when post-commit effects fail.

Bulk creation does not introduce digest email in this delivery. If five RMAs
are successfully created for the same Owner, the existing behavior produces
five independent notifications. This preserves current audit and retry
semantics; email aggregation requires a separate approved design.

A notification failure does not change a successfully created row into a
creation failure. The row remains successful and exposes its existing
consistency/warning state through the RMA detail flow.

## 9. Authorization and Security

- The panel may render actions only from the ViewModel/runtime contract.
- `rma.create` is checked at Ticket scope during preparation and again for every
  persisted Case.
- Data Scope is evaluated from current assignments; client-supplied scope is
  never trusted.
- Device IDs submitted by the browser are revalidated against the Ticket
  Project.
- Owner and Vendor IDs are revalidated by the existing service.
- UI errors contain stable domain codes/messages, never raw SharePoint bodies,
  tokens or authorization internals.
- Diagnostic logs added during the current investigation must be reviewed for
  removal or debug-gating before production delivery.

## 10. SharePoint and Performance

- Project/Device membership continues to originate from `TSS_Projects.DeviceId`.
- Device reads and active-RMA reads remain batched below SharePoint query-string
  limits.
- No `$top >= 5000` and no OData `ne` query is introduced.
- Lookup reads use child `$select` fields with matching `$expand`.
- Large Device lists use bounded rendering; the browser must not render all
  hundreds of rows on every keystroke.
- Search is local only after the bounded Project Device set is loaded; no
  database-wide Device search is allowed in this panel.
- Bulk writes run sequentially and update progress after each item.

## 11. ViewModel State

The ViewModel owns:

- `mode: "single" | "multiple"`;
- prepared Ticket/Project/Device options/history;
- selected Device IDs;
- per-Device operation keys;
- common draft fields;
- single-mode external reference/backfill fields;
- confirmation state;
- current item index and total during submission;
- per-item results;
- retryable failed Device IDs;
- dirty/loading/error/success/partial-success states.

React renders this state and invokes ViewModel actions only.

Mode changes behave as follows:

- single → multiple: retain the current Device as the first selected row;
- multiple → single with one selected Device: retain it;
- multiple → single with more than one selected Device: require confirmation
  before discarding the additional selections;
- closing a dirty panel retains the existing discard confirmation.

## 12. Validation and User-Facing Outcomes

| Case | Required behavior |
| --- | --- |
| Ticket Device eligible | Preselect and label it |
| Ticket Device unavailable | Show reason; do not silently select another |
| Different Device selected | Show warning and require confirmation |
| No Device selected | Block submit with field/summary error |
| Device missing active Vendor | Disable row with reason |
| Device already has active RMA | Disable row and link existing RMA when available |
| Duplicate selection | Prevent in ViewModel and service |
| More than 25 selected | Block confirmation with count message |
| Permission/Ticket invalid before bulk start | Create nothing |
| One row becomes invalid during bulk | Keep other successes; mark that row failed |
| Lost response then retry | Reconcile by operation key or active Device rule |
| Notification failure | Keep created result; show consistency warning where supported |
| All rows succeed | Show complete success summary |
| Some rows succeed | Show partial-success summary and retry failed rows |
| All rows fail | Show row failures; retain selections and form values |

## 13. Accessibility and Responsive UI

- Use Fluent UI v8 and existing `src/core/ui` components where suitable.
- Do not use color as the only eligibility/result signal.
- Mode controls, checkboxes and row actions have visible labels and accessible
  names.
- Keyboard users can search, select rows, open confirmation and return focus to
  the triggering control.
- Validation summary links or directs attention to invalid sections.
- Submission exposes progress text such as `Đang tạo 3/8 hồ sơ RMA`.
- Consequential multi-create requires confirmation.

Required responsive checkpoints:

- mobile `390×844`: stacked fields, Device cards/check rows, sticky footer;
- tablet `820×1180`: two-column common fields, readable Device list;
- desktop `1440×900`: full panel grid and compact selectable table.

Horizontal scrolling must not be required for the primary mobile actions.

## 14. Files Expected to Change

Expected production areas:

```text
src/features/rma/
├── components/RmaCreatePanel.tsx
├── viewmodels/useRmaCreateVM.ts
├── services/RmaCaseService.ts
├── services/RmaBulkCreateService.ts          (new)
├── domain/RmaCommands.ts
├── domain/RmaErrors.ts                       (only if new stable codes are needed)
├── contracts/IRmaIntegrationPorts.ts
├── contracts/IRmaRuntime.ts
└── styles/RmaForms.module.scss

src/webparts/tss/composition/rma/
├── RmaRuntime.ts
└── RmaMdmAdapter.ts
```

Expected focused tests:

```text
test/features/rma/components/RmaCreatePanel.test.tsx
test/features/rma/viewmodels/useRmaCreateVM.test.ts
test/features/rma/services/RmaCaseService.test.ts
test/features/rma/services/RmaBulkCreateService.test.ts
test/webparts/tss/composition/rma/RmaAdapters.test.ts
```

Exact files may change during planning after dependency inspection, but the
Page/Component → ViewModel → Service → Repository boundary must remain intact.

## 15. Test Matrix

### Domain/service

- preparation identifies the Ticket Device separately;
- all selectable Devices belong to the Ticket Project;
- each unavailable reason is deterministic;
- single creation behavior remains unchanged;
- bulk command rejects empty, duplicate and over-limit selections;
- bulk creates one Case/code/event per Device;
- bulk uses unique stable operation keys;
- partial success preserves successful Cases;
- retry does not duplicate successful or previously reconciled Cases;
- active-RMA race returns a safe per-row failure;
- permission or invalid Ticket before execution creates nothing;
- post-commit warning does not erase a created result.

### ViewModel

- defaults to single mode and the Ticket Device;
- does not silently fall back when the Ticket Device is blocked;
- retains/discards selections correctly during mode changes;
- search and select-all affect eligible filtered rows only;
- Vendor is derived per Device in multi mode;
- confirmation is required for different/multiple Devices;
- submit is single-flight;
- progress and per-row results update deterministically;
- retry submits failed rows only with stable keys;
- form values remain available after total or partial failure.

### Component/accessibility

- loading, retryable error and empty states;
- labels and validation summary;
- Ticket Device badge and different-Device warning;
- disabled Device reason is text-visible;
- confirmation contains Ticket and serials;
- complete, partial and failed result states;
- keyboard/focus behavior;
- mobile, tablet and desktop layout checkpoints.

### SharePoint/runtime

- Project membership comes from the Ticket Project lookup only;
- lookup `$select/$expand` is valid;
- batching remains below query-string limits;
- runtime injects single and bulk services;
- no repository mutation occurs for command-level validation failures.

## 16. Out of Scope

- one RMA Case containing multiple Devices;
- Devices from another Project or a database-wide search;
- bulk backfill beyond Draft;
- per-row Owner, outcome, notes or created date in the initial bulk delivery;
- Vendor SR/RMA number entry during bulk creation;
- consolidated/digest email;
- automatic Ticket transition to Waiting;
- automatic SLA pause;
- new SharePoint lists or columns;
- changes to RMA lifecycle states;
- background jobs or Power Automate orchestration for bulk creation.

## 17. Completion Gate

The implementation is complete only when:

- single and multiple modes are both available in the same delivered panel;
- single mode safely defaults to the Ticket Device;
- multi mode can create independent RMAs for valid Project Devices;
- Device scope cannot escape the Ticket Project;
- active-RMA uniqueness is rechecked at write time;
- partial success and safe retry work without duplicates;
- existing event, activity and notification behavior runs per successful Case;
- no raw authorization or SharePoint error is shown to users;
- required responsive and accessibility tests pass;
- focused RMA service, ViewModel, component and SharePoint tests pass;
- investigation-only console logging is removed or explicitly retained behind
  the project's diagnostic mechanism.

## 18. Handoff to Planning

After this spec is approved, the implementation plan must break delivery into
thin, independently verifiable tasks covering:

1. preparation/device eligibility contracts;
2. bulk command/result contracts and orchestration service;
3. ViewModel state and idempotent retry;
4. single-mode safety UX;
5. multi-select and confirmation UI;
6. result summary and retry UI;
7. runtime composition, email/activity regression coverage;
8. responsive, accessibility, SharePoint-query and final regression checks.

No implementation begins until the user approves this design spec and then
reviews the written implementation plan.
