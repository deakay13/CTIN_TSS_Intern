# RMA Multi-Device Create Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a safe single-device flow and a bounded multi-device flow that creates one independent Draft RMA per eligible Device on the Ticket Project, reports each result, and retries failures without duplication.

**Architecture:** Extend `RmaCaseService.prepareCreate` so one canonical preparation result describes every Project Device, its eligibility, the Ticket Device, and existing Ticket RMAs. Add `RmaBulkCreateService` as a sequential coordinator over the existing idempotent `RmaCaseService.create` path; keep selection, confirmation, progress, and retry state in `useRmaCreateVM`, while `RmaCreatePanel` only renders ViewModel state and actions.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, SharePoint REST/OData, Jest with ts-jest and react-test-renderer.

**Spec:** `docs/superpowers/specs/2026-09-21-rma-multi-device-create-panel-design.md`

## Global Constraints

- Preserve `Page/Component → ViewModel → Service → Repository`; React must not construct repositories, inspect SharePoint internal fields, or decide authorization/workflow rules.
- Keep `src/core` read-only and reuse its UI components where their contracts fit.
- Use React 17, TypeScript 4.7, Fluent UI v8, and the existing design tokens; add no dependency or design system.
- All new UI labels and messages must be Vietnamese, except established technical abbreviations such as RMA and SLA.
- Action buttons must remain visually distinct from passive status badges, with visible hover/focus and accessible names.
- Support and test mobile `390×844`, tablet `820×1180`, and desktop `1440×900`; primary mobile actions must not require horizontal scrolling.
- Bulk mode creates Draft cases only, permits at most 25 Devices, runs sequentially, and retains partial successes.
- Each Device creates one independent RMA code, event, Ticket activity, and notification through the existing single-create path.
- Keep the one-active-RMA-per-Device rule authoritative and revalidate every submitted Device against the Ticket Project at write time.
- SharePoint lookup/person reads require child `$select` plus matching `$expand`; do not introduce `$top >= 5000` or OData `ne`.
- Do not expose raw SharePoint responses, tokens, or RBAC internals in UI errors or logs.
- Do not modify `.gitignore`, dependencies, package manager, generated environment config, or unrelated dirty files.
- Do not run `git add`, commit, push, merge, rebase, tag, or create a PR unless the user explicitly authorizes it.

## Review Focus

- The Ticket Device becomes unavailable between preparation and submit: its row must fail safely while other selected rows still complete.
- A response is lost after SharePoint persisted a Case: retry with the same per-Device operation key must reconcile instead of creating a duplicate.
- A filtered “select all” operation must select only eligible visible results and never disabled or hidden rows.
- Changing from multiple to single mode with several selections must require confirmation before discarding selections.
- A successful Case whose post-commit notification reports warnings must remain a success and must not be offered as a failed creation retry.

---

## File Structure

### Create

- `src/features/rma/services/RmaBulkCreateService.ts` — validate a bulk command, call the existing single-create service sequentially, and return ordered per-Device results.
- `src/features/rma/components/RmaDeviceMultiSelect.tsx` — bounded, searchable, accessible Device selection UI with eligible-only select-all behavior.
- `test/features/rma/services/RmaBulkCreateService.test.ts` — command validation, ordering, partial success, and idempotent reconciliation tests.
- `test/features/rma/components/RmaDeviceMultiSelect.test.tsx` — search, disabled rows, selected count, and filtered select-all tests.

### Modify

- `src/features/rma/domain/RmaCommands.ts` — bulk command, item, and result contracts plus the limit constant.
- `src/features/rma/services/RmaCaseService.ts` — canonical Device preparation options, Ticket Device metadata, and existing Ticket RMA history.
- `src/features/rma/contracts/IRmaRuntime.ts` — expose the composed bulk-create service.
- `src/features/rma/viewmodels/useRmaCreateVM.ts` — mode, selections, stable keys, confirmation, progress, results, and retry state.
- `src/features/rma/components/RmaCreatePanel.tsx` — single-mode safety UX, multi-mode sections, confirmation, and result summary.
- `src/features/rma/components/TicketRmaExtension.tsx` — pass the bulk service through the existing runtime contract.
- `src/features/rma/styles/RmaForms.module.scss` — responsive selection rows, result rows, warnings, and sticky footer behavior.
- `src/features/rma/styles/RmaForms.module.scss.ts` — regenerate the typed CSS-module export with the existing SPFx style build after SCSS changes.
- `src/webparts/tss/composition/rma/RmaRuntime.ts` — instantiate one `RmaBulkCreateService` from the existing `RmaCaseService` and expose it.
- `src/features/rma/index.ts` — export the new service/component contracts required by composition.
- `test/features/rma/services/RmaCaseService.test.ts` — preparation options, Ticket Device, blocked reasons, and Ticket history tests.
- `test/features/rma/viewmodels/useRmaCreateVM.test.tsx` — mode transitions, confirmation, progress, single-flight submit, partial success, and retry tests.
- `test/features/rma/components/RmaCreatePanel.test.tsx` — panel copy, mode rendering, confirmation, history, and result UI tests.
- `test/features/rma/components/RmaResponsiveAndAccessibility.test.tsx` — required breakpoints, keyboard/focus semantics, and non-color-only result state.
- `test/features/rma/components/TicketRmaExtension.test.tsx` — runtime-prop wiring regression.
- `test/features/rma/services/RmaPostCommitEffects.test.ts` — one activity/notification path per successful Case and warning semantics regression.

No new repository or SharePoint List is required. Existing `IRmaCaseRepository.listPage` is sufficient for Ticket history when called with the verified Ticket filter already supported by `IRmaListQuery`; if inspection during Task 1 shows that filter is absent, add the smallest typed query field and repository mapping in that same task with a focused repository test.

## UI Reference Matrix

Implementation must reuse or visually follow these verified repository patterns:

| RMA area | Reuse/reference | Existing source | Decision |
| --- | --- | --- | --- |
| Panel shell, header, overlay, footer, blocking close and responsive width | `SidePanel` | `src/core/ui/SidePanel/SidePanel.tsx`; current `src/features/rma/components/RmaCreatePanel.tsx` | Reuse directly with `width="extra-wide"`; do not introduce Fluent UI `Panel` or another drawer implementation. |
| Text/date/textarea inputs | `CustomTextField` | `src/core/ui/fields/CustomTextField.tsx`; current RMA create panel | Reuse directly so labels, errors, required marks and spacing remain consistent with the current RMA form. |
| Single-select Owner, Vendor and alternate Device | `DropdownField` | `src/core/ui/fields/DropdownField.tsx`; current RMA create panel | Reuse directly with searchable mode where applicable. |
| Search inside the multi-Device area | `SearchBox` | `src/core/ui/SearchBox/SearchBox.tsx`; `src/features/rma/components/RmaFilter/RmaFilter.tsx`; `src/features/supportCatalog/components/ProjectManager/ProjectDetailPanel.tsx` | Reuse directly; follow the existing RMA filter for styling and Project detail panel for Device-search behavior. |
| Device row checkbox and selected/all-selected state | `CustomCheckbox` plus the interaction pattern from `PermissionActionPickerPanel` | `src/core/ui/Checkbox/CustomCheckbox.tsx`; `src/features/supportAccess/ui/components/PermissionActionPickerPanel.tsx` | Reuse `CustomCheckbox`; follow the 44px row, hover, focus-within and group select-all pattern. Do not create a new checkbox primitive. |
| Bounded Device list and empty presentation | Paginated/bounded list behavior | `src/features/supportCatalog/components/ProjectManager/ProjectDetailPanel.tsx` | Follow its search + bounded list/pagination behavior, adapted to selectable RMA rows and mobile cards. |
| Confirmation | `ConfirmDialog` | `src/core/ui/fields`; current close-confirmation flow in `RmaCreatePanel.tsx` | Reuse directly for alternate-Device, multi-create and discard-selection confirmation. |
| Buttons | `ActionButton` | `src/core/ui/buttons`; current RMA create panel | Reuse directly and keep solid primary/clear ghost-secondary affordances under the project action-button rule. |
| Loading/error/warning/success | `InlineAlert` | `src/core/ui/InlineAlert`; current RMA create panel | Reuse directly with text/icon semantics; color is supplementary only. |
| Existing RMA/result rows | RMA form cards and operational table language | `src/features/rma/styles/RmaForms.module.scss`; `src/features/rma/components/RmaListPageContent.tsx` | Use the established white surface, subtle border, compact metadata and status text; do not copy list-page navigation logic into the panel. |

`src/core/ui/MultiSelectDropdown/MultiSelectDropdown.tsx` was evaluated but is not the final Device selector. It supports basic searchable multi-selection, but its current contract cannot represent disabled options with explicit business reasons, an existing-RMA action, eligible-only filtered select-all, or bounded rendering for hundreds of rows. The RMA-specific selector must compose the core `SearchBox` and `CustomCheckbox` instead of duplicating their primitives or modifying `src/core`.

---

### Task 1: Canonical preparation model for Project Devices and Ticket history

**Files:**
- Modify: `src/features/rma/services/RmaCaseService.ts`
- Modify if required by the verified query contract: `src/features/rma/domain/RmaTypes.ts`
- Modify if required by the verified query contract: `src/features/rma/repositories/sharepoint/SharePointRmaCaseRepository.ts`
- Test: `test/features/rma/services/RmaCaseService.test.ts`
- Test if repository query changes: `test/features/rma/repositories/SharePointRmaCaseRepository.test.ts`

**Interfaces:**
- Consumes: `IRmaMdmPort.listEligibleDevices(projectId)`, `IRmaCaseRepository.getActiveByDeviceIds(deviceIds)`, `IRmaCaseRepository.listPage(query)`, and the loaded Ticket snapshot.
- Produces: `RmaCreateDeviceBlockReason`, `IRmaCreateDeviceOption`, and extended `IRmaPrepareCreateResult` fields `ticketDeviceId`, `deviceOptions`, and `existingTicketRmas`; retains `devices` temporarily as `deviceOptions.filter(x => x.eligible).map(x => x.device)`.

- [ ] **Step 1: Add failing preparation tests for Ticket identity, deterministic eligibility, and history**

```typescript
expect(result.ticketDeviceId).toBe(501);
expect(result.deviceOptions).toEqual(expect.arrayContaining([
  expect.objectContaining({ device: expect.objectContaining({ id: 501 }), isTicketDevice: true, eligible: true }),
  expect.objectContaining({ device: expect.objectContaining({ id: 502 }), eligible: false, disabledReason: "ACTIVE_RMA_EXISTS", existingRmaCaseId: 91 }),
]));
expect(result.existingTicketRmas).toEqual([
  expect.objectContaining({ id: 91, code: "RMA-91", oldDeviceId: 502, status: "Draft" }),
]);
```

Add separate cases for non-operating Device, missing serial, missing/inactive Vendor, and defensive project mismatch. Assert that an unavailable Ticket Device does not cause another Device to become `defaults.oldDeviceId`.

- [ ] **Step 2: Run the focused tests and confirm the new expectations fail**

Run:

```powershell
.\node_modules\.bin\jest test/features/rma/services/RmaCaseService.test.ts --runInBand
```

Expected: FAIL because `deviceOptions`, `ticketDeviceId`, and `existingTicketRmas` are absent and preparation currently drops blocked Devices.

- [ ] **Step 3: Define the preparation contracts beside `IRmaPrepareCreateResult`**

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

Extend the preparation result exactly as approved by the spec. Represent Ticket history with `Pick<IRmaCase, "id" | "code" | "oldDeviceId" | "oldSerialSnapshot" | "status">` or an explicitly named equivalent.

- [ ] **Step 4: Implement one canonical classification pass**

Build maps for active Vendors and active RMA Cases, then map every Project candidate once. Apply blocking precedence in this order so each row has one stable explanation: project mismatch, non-operating, serial missing, Vendor missing/inactive, active RMA. Derive `devices` only from eligible options and set the default Device only when the Ticket Device itself is eligible.

Load existing Ticket RMAs with a bounded/paged Ticket query and preserve only the compact fields needed by the panel. Do not infer eligibility from Ticket history; use the active-Device map.

- [ ] **Step 5: Remove the investigation-only full Device-ID console payload**

Delete or route `[RMA_ELIGIBLE_DEVICE_SCOPE]` through the existing diagnostic helper without serials, emails, or the full Device-ID array. Keep only bounded counts and Ticket/Project identifiers when diagnostic logging is enabled by the existing mechanism.

- [ ] **Step 6: Run service and repository tests**

```powershell
.\node_modules\.bin\jest test/features/rma/services/RmaCaseService.test.ts test/features/rma/repositories/SharePointRmaCaseRepository.test.ts --runInBand
```

Expected: PASS, including all five block reasons, unavailable Ticket Device behavior, and bounded Ticket history retrieval.

- [ ] **Step 7: Review the Task 1 diff**

Verify there is one eligibility source, lookup reads retain child `$select`/`$expand`, no unbounded query was added, and no unrelated `RmaCaseService` behavior changed.

---

### Task 2: Bulk command contracts and sequential orchestration service

**Files:**
- Modify: `src/features/rma/domain/RmaCommands.ts`
- Create: `src/features/rma/services/RmaBulkCreateService.ts`
- Modify: `src/features/rma/index.ts`
- Test: `test/features/rma/services/RmaBulkCreateService.test.ts`

**Interfaces:**
- Consumes: `Pick<RmaCaseService, "prepareCreate" | "create">` and the existing `IRmaCreateCommand` path.
- Produces: `RMA_BULK_CREATE_LIMIT`, `IRmaBulkCreateItem`, `IRmaBulkCreateCommand`, `RmaBulkCreateItemResult`, `IRmaBulkCreateResult`, and `RmaBulkCreateService.createMany(command, onProgress?)`.

- [ ] **Step 1: Write failing tests for command-level rejection before the first write**

```typescript
await expect(service.createMany({ ...command, items: [] })).rejects.toMatchObject({
  code: "RMA_REQUIRED_FIELD_MISSING",
});
expect(caseService.create).not.toHaveBeenCalled();

await expect(service.createMany({
  ...command,
  items: [item501, { ...item501, openOperationKey: "different-key-12345678" }],
})).rejects.toMatchObject({ code: "RMA_DUPLICATE_DEVICE_SELECTION" });
```

Also test duplicate/missing operation keys, more than 25 items, missing owner/date, and a Ticket whose preparation returns `eligible: false`.

- [ ] **Step 2: Write failing tests for ordered partial success and retry reconciliation**

```typescript
caseService.create
  .mockResolvedValueOnce(case501)
  .mockRejectedValueOnce(new RmaDomainError("RMA_ACTIVE_CASE_EXISTS", "Đã có RMA."))
  .mockResolvedValueOnce(case503);

const result = await service.createMany(command, onProgress);
expect(result.items.map((item) => [item.deviceId, item.kind])).toEqual([
  [501, "created"],
  [502, "failed"],
  [503, "created"],
]);
expect(onProgress.mock.calls.map(([value]) => value.completed)).toEqual([1, 2, 3]);
```

Add a test where `RmaCaseService.create` returns an existing Case for the same operation key and the bulk result classifies it as `already-created` using an explicit reconciliation signal. If the current `create` return type cannot expose that signal, add a minimal `createWithResult` wrapper to `RmaCaseService` while preserving `create(): Promise<IRmaCase>` for existing callers.

- [ ] **Step 3: Run the new service test and confirm failure**

```powershell
.\node_modules\.bin\jest test/features/rma/services/RmaBulkCreateService.test.ts --runInBand
```

Expected: FAIL because bulk contracts and service do not exist.

- [ ] **Step 4: Add exact bulk contracts and stable error codes**

```typescript
export const RMA_BULK_CREATE_LIMIT = 25;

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

Add only the stable validation codes actually asserted by tests, such as `RMA_BULK_LIMIT_EXCEEDED` and `RMA_DUPLICATE_DEVICE_SELECTION`, to `RmaErrors.ts` when existing codes cannot describe the condition accurately.

- [ ] **Step 5: Implement sequential `createMany` using the existing create path**

```typescript
for (let index = 0; index < command.items.length; index += 1) {
  const item = command.items[index];
  try {
    const rmaCase = await this.caseService.create({
      actor: command.actor,
      ticketId: command.ticketId,
      oldDeviceId: item.oldDeviceId,
      ownerId: command.ownerId,
      vendorId: item.vendorId,
      rmaCreatedAt: command.rmaCreatedAt,
      outcomeType: command.outcomeType,
      notes: command.notes,
      openOperationKey: item.openOperationKey,
    });
    results.push({ deviceId: item.oldDeviceId, kind: "created", rmaCase });
  } catch (error) {
    results.push(toSafeFailure(item.oldDeviceId, error));
  }
  onProgress?.({ completed: index + 1, total: command.items.length, deviceId: item.oldDeviceId });
}
```

Validate the whole command and re-run Ticket-level preparation before entering the loop. Convert `RmaDomainError` to stable per-row failures and unexpected errors to `RMA_OPERATION_FAILED` without raw error bodies.

- [ ] **Step 6: Run the bulk service and existing single-create tests**

```powershell
.\node_modules\.bin\jest test/features/rma/services/RmaBulkCreateService.test.ts test/features/rma/services/RmaCaseService.test.ts --runInBand
```

Expected: PASS; call order remains stable and single-create behavior is unchanged.

- [ ] **Step 7: Review the Task 2 diff**

Confirm the coordinator contains no SharePoint calls, duplicates no authorization or notification logic, never rolls back successful rows, and caps input at exactly 25.

---

### Task 3: ViewModel mode, selection, progress, results, and retry state

**Files:**
- Modify: `src/features/rma/viewmodels/useRmaCreateVM.ts`
- Test: `test/features/rma/viewmodels/useRmaCreateVM.test.tsx`

**Interfaces:**
- Consumes: extended `IRmaPrepareCreateResult`, `RmaCaseService.create`, and `RmaBulkCreateService.createMany`.
- Produces: mode and selection actions, confirmation model, progress model, ordered result state, failed-row retry, and existing single-mode fields/actions.

- [ ] **Step 1: Add failing tests for initial selection and mode transitions**

```typescript
expect(hook.getResult().mode).toBe("single");
expect(hook.getResult().selectedDeviceIds).toEqual([501]);

act(() => hook.getResult().setMode("multiple"));
expect(hook.getResult().selectedDeviceIds).toEqual([501]);

act(() => hook.getResult().toggleDevice(502));
expect(hook.getResult().requestModeChange("single")).toBe(false);
expect(hook.getResult().discardSelectionConfirmation).toBeDefined();
```

Add the Review Focus case where a blocked Ticket Device yields no automatic fallback selection.

- [ ] **Step 2: Add failing tests for filtered eligible-only selection and limit enforcement**

Set search text to a serial/code fragment, call `selectAllFiltered()`, and assert only matching `eligible: true` IDs are selected. Attempt a 26th selection and assert a Vietnamese validation message while retaining the prior 25.

- [ ] **Step 3: Add failing tests for confirmation, single-flight progress, partial success, and retry**

```typescript
expect(hook.getResult().submit()).resolves.toBeUndefined();
expect(hook.getResult().confirmation).toMatchObject({ caseCount: 2, ticketCode: "TKT-42" });

await act(async () => hook.getResult().confirmSubmit());
expect(hook.getResult().progress).toEqual({ completed: 2, total: 2 });
expect(hook.getResult().resultState).toBe("partial-success");

await act(async () => hook.getResult().retryFailed());
expect(bulkService.createMany.mock.calls[1][0].items).toEqual([
  expect.objectContaining({ oldDeviceId: 502, openOperationKey: originalKey502 }),
]);
```

Assert a second submit while `submitting` does not invoke either service again. Assert a post-commit warning attached to a created Case remains in the successful result group.

- [ ] **Step 4: Run the ViewModel tests and confirm failure**

```powershell
.\node_modules\.bin\jest test/features/rma/viewmodels/useRmaCreateVM.test.tsx --runInBand
```

Expected: FAIL because the current ViewModel supports only one Device and one success ID.

- [ ] **Step 5: Introduce explicit ViewModel state types**

```typescript
export type RmaCreateMode = "single" | "multiple";
export type RmaCreateResultState = "none" | "success" | "partial-success" | "failed";

export interface IRmaCreateProgress {
  readonly completed: number;
  readonly total: number;
}
```

Add `bulkService` to `IRmaCreateVMOptions`; store `selectedDeviceIds`, a `Map<number, string>` of operation keys, search/include-unavailable filters, confirmation state, per-item results, and retryable failed IDs. Do not place business eligibility checks in the hook; consume `deviceOptions`.

- [ ] **Step 6: Implement stable selection keys and safe mode transitions**

Generate a per-Device key only when first selected and retain it through same-panel retries. Single mode continues using one stable key. Preserve one selection when changing modes; expose confirmation callbacks before discarding extra selections.

- [ ] **Step 7: Implement submit branching and retry**

Single mode keeps `RmaCaseService.create` and backfill behavior. Multiple mode forces Draft semantics, maps selected eligible options to their own Vendor and operation key, and calls `createMany`. `retryFailed` sends only failed items with their original keys. Treat `created` and `already-created` as success.

- [ ] **Step 8: Run ViewModel and single-create regression tests**

```powershell
.\node_modules\.bin\jest test/features/rma/viewmodels/useRmaCreateVM.test.tsx test/features/rma/services/RmaCaseService.test.ts --runInBand
```

Expected: PASS, including the five Review Focus behaviors owned by the ViewModel/service layers.

- [ ] **Step 9: Review the Task 3 diff**

Check that state resets only when a newly opened panel starts, retry keeps keys/form values, all submit paths are single-flight, and single-mode backfill tests remain unchanged.

---

### Task 4: Single-device safety UX and existing Ticket RMA context

**Files:**
- Modify: `src/features/rma/components/RmaCreatePanel.tsx`
- Modify: `src/features/rma/styles/RmaForms.module.scss`
- Test: `test/features/rma/components/RmaCreatePanel.test.tsx`

**Interfaces:**
- Consumes: `mode`, `selectedDevice`, `prepared.ticketDeviceId`, `prepared.deviceOptions`, `prepared.existingTicketRmas`, `requestDevicePicker`, and confirmation actions from the ViewModel.
- Produces: explicit Ticket Device presentation, explicit alternate-Device choice, warning/confirmation, serial-specific submit label, and read-only Ticket history.

- [ ] **Step 1: Write failing component tests for the safe default**

Assert that the eligible Ticket Device renders with `Thiết bị của Ticket`, the alternate selector is initially hidden, and the primary button says `Tạo RMA cho OLD-1`. For an unavailable Ticket Device, assert its Vietnamese reason is visible and no alternate Device is silently selected.

- [ ] **Step 2: Write failing tests for alternate Device warning and Ticket history**

After invoking `Chọn thiết bị khác trong dự án`, select Device 502 and assert the warning mentions its serial and a confirmation dialog is required before submit. Assert the history section renders code, serial, and text status for each existing Ticket RMA.

- [ ] **Step 3: Run the panel test and confirm failure**

```powershell
.\node_modules\.bin\jest test/features/rma/components/RmaCreatePanel.test.tsx --runInBand
```

- [ ] **Step 4: Implement single-mode presentation using existing core controls**

Keep Ticket/Customer/Project read-only. Render the Ticket Device summary first and reveal `DropdownField` only after the explicit alternate action. Use `InlineAlert` for unavailable and alternate-device messages. Keep Vendor editable only in single mode and keep external Vendor codes/backfill fields unchanged there.

- [ ] **Step 5: Add the compact existing-RMA section and confirmation content**

Render each history row with code, old serial, and a text/icon status so color is never the only signal. Confirmation must contain Ticket code, exactly one serial, and the statement that it creates one independent RMA code.

- [ ] **Step 6: Run the panel test**

```powershell
.\node_modules\.bin\jest test/features/rma/components/RmaCreatePanel.test.tsx --runInBand
```

Expected: PASS without changing the current visible validation summary, discard confirmation, or Ticket/SLA warning.

- [ ] **Step 7: Review the Task 4 diff**

Verify all labels are Vietnamese, action/button styling follows project rules, unavailable reasons are textual, and no Service or repository is constructed in React.

---

### Task 5: Accessible bounded multi-Device selector

**Files:**
- Create: `src/features/rma/components/RmaDeviceMultiSelect.tsx`
- Modify: `src/features/rma/components/RmaCreatePanel.tsx`
- Modify: `src/features/rma/styles/RmaForms.module.scss`
- Test: `test/features/rma/components/RmaDeviceMultiSelect.test.tsx`
- Test: `test/features/rma/components/RmaCreatePanel.test.tsx`

**Interfaces:**
- Consumes: prepared `IRmaCreateDeviceOption[]`, selected IDs, search/include-unavailable state, maximum 25, and ViewModel callbacks.
- Produces: accessible search/filter controls, bounded rows, filtered eligible-only select-all, clear-all, count text, and selection events.

- [ ] **Step 1: Add failing selector tests**

```typescript
expect(renderer.root.findByProps({ "aria-label": "Tìm thiết bị" })).toBeDefined();
expect(text(renderer)).toContain("2/144 thiết bị đã chọn");
expect(blockedRow.props["aria-disabled"]).toBe(true);
```

Test search by code, serial, and name; hidden unavailable rows by default; include-unavailable filter; filtered select-all; clear-all; Ticket badge; Vendor text; and a 26th selection rejection.

- [ ] **Step 2: Run selector tests and confirm failure**

```powershell
.\node_modules\.bin\jest test/features/rma/components/RmaDeviceMultiSelect.test.tsx --runInBand
```

- [ ] **Step 3: Implement bounded rendering**

Reuse `@core/ui/SearchBox/SearchBox` and follow the bounded search/list behavior in `ProjectDetailPanel`. Use a constant page/window size such as 50 and render only the current filtered slice, with `Hiển thị thêm` until all matching rows are visible. Reset the visible count when search or unavailable filtering changes. This satisfies bounded rendering without adding a virtualization dependency.

- [ ] **Step 4: Implement accessible selection semantics**

Compose `@core/ui/Checkbox/CustomCheckbox` for each row and for the all-selected/indeterminate control. Follow `PermissionActionPickerPanel` for 44px rows, hover feedback, visible focus and grouped select-all semantics. Disabled rows expose `aria-disabled`, reason text, and an existing-RMA link callback when `existingRmaCaseId` is present. `Chọn tất cả kết quả hợp lệ đang lọc` must pass only eligible filtered IDs to the ViewModel.

- [ ] **Step 5: Integrate multi mode into the panel**

Add the visible `Một thiết bị`/`Nhiều thiết bị` mode control. In multiple mode render the selector, common Owner/date/outcome/notes fields, per-row Vendor, and hide global Vendor, Vendor SR/RMA numbers, and all backfill fields.

- [ ] **Step 6: Run selector and panel tests**

```powershell
.\node_modules\.bin\jest test/features/rma/components/RmaDeviceMultiSelect.test.tsx test/features/rma/components/RmaCreatePanel.test.tsx --runInBand
```

Expected: PASS; tests prove filtered select-all never includes blocked rows.

- [ ] **Step 7: Review the Task 5 diff**

Confirm large Projects do not render every row per keystroke, the 25 limit is visible, keyboard focus remains visible, and primary interactions have accessible names.

---

### Task 6: Multi-create confirmation, progress, result summary, and failed-row retry

**Files:**
- Modify: `src/features/rma/components/RmaCreatePanel.tsx`
- Modify: `src/features/rma/styles/RmaForms.module.scss`
- Test: `test/features/rma/components/RmaCreatePanel.test.tsx`

**Interfaces:**
- Consumes: ViewModel `confirmation`, `progress`, `bulkResults`, `resultState`, `confirmSubmit`, `cancelConfirmation`, and `retryFailed`.
- Produces: consequential confirmation UI, progress text, per-row success/failure UI, open-detail actions, and retry-failed action.

- [ ] **Step 1: Write failing confirmation and progress tests**

Assert the dialog states `Bạn sắp tạo 3 hồ sơ RMA độc lập và 3 mã RMA khác nhau`, lists selected serials, includes Ticket code, and disables confirmation while submitting. Assert progress renders `Đang tạo 2/3 hồ sơ RMA` with an accessible live region.

- [ ] **Step 2: Write failing result tests**

Provide two successful results and one failure. Assert the panel says partial success, renders each serial, RMA code or safe error message, exposes `Mở chi tiết` only for successful rows, and calls retry with failed rows only. Add all-success and all-failed assertions so neither state is mislabeled.

- [ ] **Step 3: Run the panel tests and confirm failure**

```powershell
.\node_modules\.bin\jest test/features/rma/components/RmaCreatePanel.test.tsx --runInBand
```

- [ ] **Step 4: Implement confirmation and progress UI**

Use the existing `ConfirmDialog`; do not create a second modal primitive. Put progress text in `role="status"` with `aria-live="polite"`. Keep cancel/close disabled while the current item is being submitted.

- [ ] **Step 5: Implement ordered result rows and actions**

Render success with icon plus text, failure with icon plus Vietnamese safe message, and `already-created` as success with reconciliation wording. Add `Thử lại các thiết bị lỗi`, `Mở danh sách RMA của Ticket` when the existing caller can supply that callback, `Tạo đợt khác`, and `Đóng` actions according to result state.

- [ ] **Step 6: Run the panel tests**

```powershell
.\node_modules\.bin\jest test/features/rma/components/RmaCreatePanel.test.tsx --runInBand
```

Expected: PASS for confirmation, progress, success, partial success, all failure, and retry rendering.

- [ ] **Step 7: Review the Task 6 diff**

Verify no partial success is presented as total failure, created rows cannot be retried, raw exception text is absent, and consequential actions use confirmation.

---

### Task 7: Runtime composition and per-Case side-effect regression

**Files:**
- Modify: `src/features/rma/contracts/IRmaRuntime.ts`
- Modify: `src/webparts/tss/composition/rma/RmaRuntime.ts`
- Modify: `src/features/rma/components/TicketRmaExtension.tsx`
- Test: `test/features/rma/components/TicketRmaExtension.test.tsx`
- Test: `test/features/rma/services/RmaPostCommitEffects.test.ts`
- Test: `test/features/rma/services/RmaBulkCreateService.test.ts`

**Interfaces:**
- Consumes: one existing `RmaCaseService` instance and its existing `RmaPostCommitEffects` dependency.
- Produces: `runtime.bulkCreateService` and panel prop `bulkService`; no new email adapter or SharePoint repository.

- [ ] **Step 1: Add a failing runtime wiring test**

Mock `RmaCreatePanel` and assert `TicketRmaExtension` passes both `service={runtime.caseService}` and `bulkService={runtime.bulkCreateService}` without constructing either service in the component.

- [ ] **Step 2: Add side-effect regression tests**

Create three bulk items where two succeed and one fails. Assert the underlying single-create path invokes post-commit effects exactly twice, once per successful Case, with distinct operation keys. Assert a notification warning does not change either bulk item from success to failure.

- [ ] **Step 3: Run focused tests and confirm failure**

```powershell
.\node_modules\.bin\jest test/features/rma/components/TicketRmaExtension.test.tsx test/features/rma/services/RmaBulkCreateService.test.ts test/features/rma/services/RmaPostCommitEffects.test.ts --runInBand
```

- [ ] **Step 4: Compose and expose the bulk service**

```typescript
const caseService = new RmaCaseService(/* existing dependencies */);
const bulkCreateService = new RmaBulkCreateService(caseService);

return {
  // existing runtime members
  caseService,
  bulkCreateService,
};
```

Use the same `caseService` instance so authorization, events, activities, notifications, and diagnostic behavior remain identical to single creation.

- [ ] **Step 5: Pass the service through Ticket extension and panel contracts**

Keep the action eligibility check in the existing extension/runtime flow. Do not move RBAC decisions into the panel.

- [ ] **Step 6: Run runtime and side-effect tests**

```powershell
.\node_modules\.bin\jest test/features/rma/components/TicketRmaExtension.test.tsx test/features/rma/services/RmaBulkCreateService.test.ts test/features/rma/services/RmaPostCommitEffects.test.ts --runInBand
```

Expected: PASS, proving one existing activity/notification path per successful RMA and none for failed rows.

- [ ] **Step 7: Review the Task 7 diff**

Confirm there is exactly one coordinator instance per runtime, no circular dependency, no email aggregation, and no change to Ticket Waiting/SLA behavior.

---

### Task 8: Responsive, accessibility, generated styles, and full RMA regression

**Files:**
- Modify: `src/features/rma/styles/RmaForms.module.scss`
- Modify/generated by the existing style build: `src/features/rma/styles/RmaForms.module.scss.ts`
- Modify: `test/features/rma/components/RmaResponsiveAndAccessibility.test.tsx`
- Review: all files changed by Tasks 1–7

**Interfaces:**
- Consumes: final panel and selector DOM/classes.
- Produces: verified responsive/accessibility behavior and a clean focused RMA regression result.

- [ ] **Step 1: Add failing responsive and accessibility assertions**

Assert the SCSS contains explicit rules covering `max-width: 768px`, the tablet range through `1024px`, visible `:focus-visible`, minimum 44px touch targets, stacked mobile result/selection rows, and no primary-action horizontal overflow. Component assertions must verify labeled mode controls, checkbox names, disabled reason text, `role="status"` progress, and focus-return handling after confirmation.

- [ ] **Step 2: Run the responsive/accessibility test and confirm failure**

```powershell
.\node_modules\.bin\jest test/features/rma/components/RmaResponsiveAndAccessibility.test.tsx --runInBand
```

- [ ] **Step 3: Complete responsive styles for all three checkpoints**

Desktop uses the compact list/table presentation. Tablet keeps two-column common fields and readable Device rows. Mobile stacks Device/result metadata, keeps footer actions visible, and uses full-width primary actions without horizontal scrolling. Keep action buttons solid/outlined and status badges pastel/read-only per project rules.

- [ ] **Step 4: Regenerate typed SCSS exports with the existing project build**

Run the repository's existing style/build command that produces `RmaForms.module.scss.ts`; inspect output so only the expected class-name export changes are retained. Do not hand-edit generated hashes or change build tooling.

- [ ] **Step 5: Run focused RMA tests**

```powershell
.\node_modules\.bin\jest test/features/rma --runInBand --passWithNoTests
```

Expected: all RMA suites pass. The known ts-jest `TS151001` warning is acceptable under project rules; test failures or newly introduced open handles are not.

- [ ] **Step 6: Run TypeScript validation**

```powershell
npx tsc --noEmit
```

Expected: exit code 0 with no new TypeScript errors.

- [ ] **Step 7: Perform browser verification at required viewport sizes**

Using the available browser/devtools runner against the local SPFx workbench and TestSite fixture, verify:

```text
390×844   — stacked fields/rows, sticky footer usable, no horizontal primary-action scroll
820×1180  — two-column common fields, readable selector, confirmation usable by keyboard
1440×900  — compact Device list, history, progress, and result actions visible
```

Exercise single Ticket Device, alternate Device confirmation, two-Device success, partial failure with retry, and unavailable-row reason. Capture console/network evidence that no raw SharePoint/RBAC error is exposed.

- [ ] **Step 8: Review diagnostics and the complete diff**

Search for `[RMA_CREATE_ELIGIBILITY]`, `[RMA_AUTHORIZATION_SNAPSHOT]`, `[RMA_AUTHORIZATION_RESOURCE]`, and `[RMA_ELIGIBLE_DEVICE_SCOPE]`. Remove investigation-only unconditional logs or route only bounded, non-sensitive data through the existing diagnostic mechanism. Run:

```powershell
git diff --check
git status --short
```

Confirm no unrelated dirty file, dependency, lockfile, `.gitignore`, environment, or package-solution change was introduced by this feature.

- [ ] **Step 9: Produce the implementation handoff**

Report the exact files changed, focused test/typecheck/browser results, any remaining open-handle warning, and the intentional limitations: maximum 25, Draft-only bulk, one email per successful RMA, no cross-project search, and no bulk Vendor SR/RMA entry. Leave all changes uncommitted for user review unless the user separately requests a Git operation.

---

## Self-Review Results

- **Spec coverage:** All approved sections map to Tasks 1–8: preparation and history; independent Cases; limit and sequential partial success; stable retry; single-mode safety; multi selection; confirmation/results; runtime side effects; authorization boundary; SharePoint constraints; responsive/accessibility; diagnostics cleanup.
- **Placeholder scan:** The plan contains no deferred implementation placeholders; every task names files, contracts, failing expectations, implementation boundaries, commands, and expected results.
- **Type consistency:** `IRmaBulkCreateCommand.items[].openOperationKey`, `RmaBulkCreateService.createMany`, ViewModel per-Device keys, and result kinds `created | already-created | failed` are consistent across service, ViewModel, component, and tests.
- **Review Focus coverage:** Ticket Device race is exercised in Tasks 1/2, lost-response reconciliation in Tasks 2/3, filtered select-all in Tasks 3/5, mode-discard confirmation in Task 3, and post-commit warning semantics in Tasks 3/7.
