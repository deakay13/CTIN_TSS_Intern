# Project multi-PO Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Execute this plan task-by-task in the current workspace. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a Project carry zero or more Purchase Orders (`POId`), matching the multi-lookup pattern already proven by `DeviceId`, across the model, mapper, command repository, form UI, and the project import pipeline.

**Architecture:** `TSS_Projects.POId` becomes a SharePoint multi-value lookup. `SupportProjectMapper` reads it with the existing generic `lookupCollection`/`lookupIds` helpers (already used for `DeviceId`), producing `poIds: number[]` and a joined `poCode` display string, plus the retained scalar `poId`/`poCode` for backward compatibility. `SupportProjectCommandRepository` resolves each selected PO and writes `POIdId: { results: [...] }`. The form gains a multi-select PO picker mirroring `ProjectDevicePicker`. The import pipeline continues to read one PO code per row from the existing `PO` column and accumulates PO references across rows sharing the same `ProjectCode`; no `;`-delimited parsing is required.

**Tech Stack:** SPFx 1.20, TypeScript 4.7, React 17, Fluent UI v8, Jest 29.

**Spec:** `docs/superpowers/specs/2026-09-17-project-multi-po-design.md`

## Global Constraints

- Preserve React 17, Fluent UI v8, TypeScript 4.7 and the existing SPFx build pipeline.
- Add no new dependency.
- Keep `poId`/`poCode` (scalar) on `ISupportProject` working for any caller that has not been updated to the array shape yet.
- Do not change `TSS_ProjectPOs` schema, `TSS_Devices`, or the Device relationship.
- The `TSS_Projects.POId` SharePoint column change (single lookup → multi-value lookup) is a **manual, out-of-band schema change** — verify it on a non-prod list first; code changes in this plan assume it has already been applied when the app first reads/writes multi-value `POId`.
- Do not stage, commit, or push any change.

---

### Task 1: Map multi-value PO from SharePoint

**Files:**
- Modify: `src/features/supportCatalog/models/ISupportProject.ts`
- Modify: `src/features/supportCatalog/helpers/SupportProjectMapper.ts`
- Modify: `test/features/supportCatalog/helpers/SupportProjectMapper.test.ts`

**Interfaces:**
- Produces `ISupportProject.poIds: number[]`, `poCodes: string[]`, plus unchanged `poId`/`poCode` (now first-item / joined-string derived values).
- Consumes raw SharePoint item shapes for `POId` (single object, `{ results: [...] }`, or absent) via the existing `lookupCollection`/`lookupIds` private helpers.

- [ ] **Step 1: Write failing mapper tests**

Add cases to `SupportProjectMapper.test.ts` asserting:
- `item.POId = { results: [{ Id: 1, POCode: "PO-1" }, { Id: 2, POCode: "PO-2" }] }` maps to `poIds: [1, 2]`, `poCodes: ["PO-1", "PO-2"]`, `poCode: "PO-1; PO-2"`, `poId: 1`.
- The existing single-object shape (`item.POId = { Id: 1, POCode: "PO-1" }`, `item.POIdId = 1`) still maps to `poIds: [1]`, `poCode: "PO-1"`, `poId: 1` (backward compatibility).
- No `POId` present maps to `poIds: []`, `poCode: ""`, `poId: undefined`.

- [ ] **Step 2: Run mapper tests to verify failure**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportCatalog/helpers/SupportProjectMapper.test.ts --runInBand
```

Expected: failure on the new multi-value assertions (current mapper only reads `POId` as a single object).

- [ ] **Step 3: Add `poIds`/`poCodes` fields to `ISupportProject`**

Add `poIds?: number[]` and `poCodes?: string[]` next to the existing `poId?: number` / `poCode?: string` in `ISupportProject.ts`.

- [ ] **Step 4: Implement multi-value PO mapping**

In `SupportProjectMapper.mapProject`, replace the single-object `POId` read with the same `lookupCollection`/`lookupIds` pattern used for `deviceLookups`/`deviceIds` (see lines 24–45 for the exact shape to mirror). Join `poCodes` with `"; "` into `poCode`, matching how `deviceName` truncates/joins with `"; "` for more than 3 values.

- [ ] **Step 5: Run mapper tests**

Run the command from Step 2. Expected: PASS.

### Task 2: Write multi-value PO on save

**Files:**
- Modify: `src/features/supportCatalog/repositories/SupportProjectCommandRepository.ts`
- Modify: `test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts`

**Interfaces:**
- Consumes `ISupportProjectDraft.poIds?: number[]` (new) alongside the existing `poId`/`poCode`.
- Produces a `POIdId: { results: number[] }` payload, mirroring the existing `DeviceIdId` block.

- [ ] **Step 1: Write failing command repository tests**

Add cases to `SupportProjectCommandRepository.test.ts` asserting:
- `draft.poIds = [1, 2]` (or codes resolvable via `SupportProjectLookupHelper.resolvePoId`) produces `payload.POIdId = { results: [1, 2] }`.
- `draft.poIds = []` with no `draft.poId` produces `payload.POIdId = { results: [] }` (explicit clear, matching the existing `DeviceIdId` empty-array behavior).
- Legacy `draft.poId`/`draft.poCode` alone (no `poIds`) still resolves to a single-element `POIdId`.

- [ ] **Step 2: Run command repository tests to verify failure**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts --runInBand
```

Expected: failure — `preparePayload` currently resolves one `poReference` and writes a scalar `POIdId`.

- [ ] **Step 3: Implement multi-PO payload construction**

In `preparePayload`, replace the single `resolvePoId` call with resolution over `draft.poIds` (falling back to `[draft.poId]` when `poIds` is absent), calling `SupportProjectLookupHelper.resolvePoId` once per reference, failing with a field-level PO error when a selected reference cannot be resolved, and writing `payload.POIdId = { results: [...] }` (or `{ results: [] }` when `draft.poIds` was explicitly provided but empty) — mirror the `DeviceIdId` block immediately above it.

- [ ] **Step 4: Run command repository tests**

Run the command from Step 2. Expected: PASS.

### Task 3: Multi-select PO picker in the Project form

**Files:**
- Modify: `src/features/supportCatalog/viewmodels/useProjectForm.ts`
- Modify: `test/features/supportCatalog/viewmodels/useProjectForm.test.tsx`
- Create: `src/features/supportCatalog/components/ProjectManager/ProjectPoPicker.tsx` (adapted copy of `ProjectDevicePicker.tsx`, without the paged `loadOptions`/infinite-scroll behavior — PO option lists are small and already loaded via `dynamicPoOptions`)
- Modify: `src/features/supportCatalog/components/ProjectManager/ProjectFormModal.tsx`
- Modify: `test/features/supportCatalog/components/ProjectFormModalLayout.test.ts`

**Interfaces:**
- `IProjectFormValues.poIds: string[]` (new), alongside the existing `poId: string`.
- `ProjectPoPicker` props: `{ options: {key, text}[]; value: string[]; onChange: (value: string[]) => void; error?: string }`.

- [ ] **Step 1: Write failing viewmodel tests**

Add cases to `useProjectForm.test.tsx` asserting:
- `openEditModal` seeds `draft.poIds` from `project.poIds` (falling back to `[project.poId]` when `poIds` is absent), mirroring the existing `deviceIds` seeding.
- `saveDraft`/`handleSave` de-duplicates and forwards `poIds: number[]` to `onSave`, mirroring the existing `selectedDeviceIds` handling.

- [ ] **Step 2: Run viewmodel tests to verify failure**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportCatalog/viewmodels/useProjectForm.test.tsx --runInBand
```

Expected: failure — `IProjectFormValues` has no `poIds`, and `poId`/`poCode` are still scalar throughout.

- [ ] **Step 3: Add `poIds` to `IProjectFormValues` and wire it through `useProjectForm`**

Add `poIds: string[]` to `IProjectFormValues` and `EMPTY_DRAFT`. In `openEditModal`, seed it the same way `deviceIds` is seeded. In `saveDraft`/`handleSave`, de-duplicate and convert to `number[]` the same way `selectedDeviceIds` is built, and pass both `poId: selectedPoIds[0]` and `poIds: selectedPoIds` to `onSave`. Update `hasProjectFieldsChanged` to compare `poIds` (array equality) instead of/alongside `poId`.

- [ ] **Step 4: Create `ProjectPoPicker`**

Copy `ProjectDevicePicker.tsx` to `ProjectPoPicker.tsx`, dropping the `loadOptions`/pagination/`DeviceLoadMoreSentinel` pieces (not needed since PO options are a small, fully-loaded list via `dynamicPoOptions`), keeping the search-filter-and-multi-select-with-removable-tags behavior.

- [ ] **Step 5: Wire `ProjectPoPicker` into `ProjectFormModal`**

Replace the single `FeatureDropdownField2` for "Đơn hàng (PO)" with `ProjectPoPicker`, sourcing `options` from `dynamicPoOptions` and binding `value`/`onChange` to `draft.poIds`.

- [ ] **Step 6: Run viewmodel and form layout tests**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportCatalog/viewmodels/useProjectForm.test.tsx test/features/supportCatalog/components/ProjectFormModalLayout.test.ts --runInBand
```

Expected: PASS.

### Task 4: Accumulate multiple PO codes across a project's rows during import

> **Confirmed against real data** (`Only-Project-DB 2.xlsx`, sheet `Tổng hợp`, project `DUMBCBB24033`: 3,817 device rows — 1,910 with `PO1`, 1,907 with `PO2`): a `PO` cell always holds exactly one code. Multiple POs per project come from different device rows of the same `ProjectCode` carrying different single PO values — the same shape that already produces multiple devices per project. **No delimiter parsing is needed**; `ProjectDataParser.ts` and `ProjectDataTemplateService.ts` are unchanged. The fix spans `ProjectDataImportService` and `ProjectDataImportRepository`: the service must carry every resolved PO ID from a project group into its single batched `upsertProject` call, and the repository must merge those IDs into the existing lookup with set semantics, plus remove `po` from the cross-row conflict check it currently fails.

**Files:**
- Modify: `src/features/supportImport/repositories/ProjectDataImportRepository.ts`
- Modify: `test/features/supportImport/repositories/ProjectDataImportRepository.test.ts`
- Modify: `src/features/supportImport/services/ProjectDataImportService.ts`
- Modify: `test/features/supportImport/services/ProjectDataImportService.test.ts`
- Modify: `src/features/supportImport/services/ProjectImportComparison.ts`
- Modify: `test/features/supportImport/services/ProjectImportComparison.test.ts`
- Modify: `src/features/supportImport/repositories/ProjectImportPreviewRepository.ts`
- Modify: `test/features/supportImport/repositories/ProjectImportPreviewRepository.test.ts`

**Interfaces:**
- `findOrCreateProjectPo(poCode: string)` is unchanged — still called once per row, exactly as today.
- The `TSS_Projects` upsert payload's `POIdId` moves from a scalar id (fill-once-else-conflict) to an accumulated `{ results: number[] }` / array, matching `DeviceIdId`.
- `findProjectFieldConflicts`'s `PROJECT_FIELDS` no longer includes `po`.
- `ProjectImportPreviewRepository`'s `po` preview field moves from a single joined string read off one `POId/POCode` to a `"; "`-joined string over multiple expanded `POId` entries.
- `ProjectDataImportService` still resolves one PO per input row, but passes the de-duplicated PO IDs from all rows sharing a `ProjectCode` in the one batched project write.

- [ ] **Step 1: Write failing import repository tests**

Add cases to `ProjectDataImportRepository.test.ts` asserting:
- Two rows with the same `ProjectCode` and different `record.po` values (`"PO1"` then `"PO2"`) result in the `TSS_Projects` item ending up with `POIdId` containing **both** resolved ids (mirror the existing test shape that asserts `DeviceIdId` accumulates across multiple device rows for one project).
- A second row repeating the same `record.po` as an existing row does not duplicate the id in `POIdId` (set semantics, same as `DeviceIdId`).
- The existing single-PO-per-project fixture (one row, one `po`) still resolves to `POIdId` containing that one id — no behavior change for the common case.

- [ ] **Step 2: Run import repository tests to verify failure**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportImport/repositories/ProjectDataImportRepository.test.ts --runInBand
```

Expected: failure — `upsertProject` currently routes `POIdId` through `fillEmpty`, which only sets it once and treats a later differing value as an unresolved conflict rather than merging it.

- [ ] **Step 3: Implement PO accumulation in `upsertProject`**

In `ProjectDataImportRepository.ts`:
- Remove the `POIdId` entry from the `fields` array built for `fillEmpty` (currently line ~91).
- After computing `mergedDeviceIds` (line ~100-102), collect incoming PO IDs from `refs.poIds` (falling back to the legacy `refs.poId`) and merge them with `currentPoIds` using `Array.from(new Set([...]))`; set `patch.POIdId = mergedPoIds` when it grew.
- Update `projectPayload` (line ~206) to write the normalized PO ID array as `POIdId`, using `[]` when no PO was supplied, matching how `DeviceIdId` is always written as an array there.
- In `ProjectDataImportService.writeProjectGroup`, de-duplicate every resolved `row.poId` in the group and pass the result as `poIds` so a project is still written once per group without losing PO values from later rows.

- [ ] **Step 4: Run import repository tests**

Run the command from Step 2. Expected: PASS.

- [ ] **Step 5: Write failing conflict-detection test**

Add a case to `ProjectImportComparison.test.ts` asserting that two rows sharing a `ProjectCode` with different `po` values produce **no** conflict message from `findProjectFieldConflicts`/`findProjectGroupConflicts` (this directly reproduces and fixes the `DUMBCBB24033`-style "PO không thống nhất" false positive).

- [ ] **Step 6: Run the conflict-detection test to verify failure, then remove `po` from `PROJECT_FIELDS`**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportImport/services/ProjectImportComparison.test.ts --runInBand
```

Remove `"po"` from the `PROJECT_FIELDS` array in `ProjectImportComparison.ts` (line ~25). Leave `po` in `FIELD_LABELS`/`RECORD_FIELDS` since it is still a valid per-row display field, just no longer cross-row-conflict-checked.

- [ ] **Step 7: Run the conflict-detection test**

Run the command from Step 6. Expected: PASS.

- [ ] **Step 8: Write failing preview repository test**

Add a case to `ProjectImportPreviewRepository.test.ts` asserting that a `TSS_Projects` item with `POId` expanded as multiple entries (array or `{ results: [...] }`) produces a `"; "`-joined `po` preview value.

- [ ] **Step 9: Run preview repository test to verify failure, then implement**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportImport/repositories/ProjectImportPreviewRepository.test.ts --runInBand
```

Update the `po` field construction in `ProjectImportPreviewRepository.ts` to collect all expanded `POId` entries the same way `lookupIds` already collects `DeviceId` entries, then join their `POCode`/`Title` with `"; "`, instead of reading a single `row.POId?.POCode`.

- [ ] **Step 10: Run preview repository test**

Run the command from Step 9. Expected: PASS.

### Task 5: Final verification

**Files:**
- None (verification only)

- [ ] **Step 1: Run the full affected test surface**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportCatalog test/features/supportImport --runInBand
```

Expected: PASS.

- [ ] **Step 2: Confirm the SharePoint schema change is applied before manual verification**

Confirm `TSS_Projects.POId` has been switched to a multi-value lookup on the target site (see spec's "SharePoint schema change" section) — this step is manual, out-of-band, and required before Step 3 will behave as designed against real data.

- [ ] **Step 3: Manual verification in the app**

Create/edit a project selecting 2+ POs; reload the Project list and confirm: the PO column shows both codes joined by `"; "`, the detail panel shows the same joined string, editing the project re-opens with both POs pre-selected in the picker, and removing one PO on save persists correctly (`POIdId: { results: [...] }` shrinks).

- [ ] **Step 4: Re-import a sample of the real file and confirm the fix**

Run the project import against a small slice of `Only-Project-DB 2.xlsx` covering `DUMBCBB24033` (or an equivalent multi-PO project), and confirm: the import preview no longer reports a "PO không thống nhất" conflict for it, and the resulting `TSS_Projects` item for `DUMBCBB24033` ends up with both `PO1` and `PO2` in `POIdId`.

- [ ] **Step 5: Report final verification**

Report changed files, targeted test commands/results, and any unverified risk (live SharePoint schema/permissions, and behavior on very large multi-row projects like `DUMBCBB24033`'s 3,817 rows — e.g. whether the per-row reference resolution and one-write-per-project batching stay performant at that row count during a full import). Leave all changes unstaged.
