# Project multi-PO design

## Goal

Let a Project (`TSS_Projects`) reference more than one Purchase Order, instead of the single PO it holds today, so a project spanning several purchase orders can be represented and filtered correctly.

## Current state

- `TSS_Projects.POId` is a **single-value SharePoint lookup** to `TSS_ProjectPOs`.
- `ISupportProject.poId` / `poCode` are scalar (`number` / `string`), see [ISupportProject.ts:20-21](../../../src/features/supportCatalog/models/ISupportProject.ts).
- `SupportProjectMapper.mapProject` reads `item.POIdId` / `item.POId` as a single object ([SupportProjectMapper.ts:52-58](../../../src/features/supportCatalog/helpers/SupportProjectMapper.ts)).
- `SupportProjectCommandRepository.preparePayload` resolves one PO reference and writes a single `POIdId` ([SupportProjectCommandRepository.ts:71-75](../../../src/features/supportCatalog/repositories/SupportProjectCommandRepository.ts)).
- The Project form uses a single-select searchable dropdown (`FeatureDropdownField2`, [ProjectFormModal.tsx:179-186](../../../src/features/supportCatalog/components/ProjectManager/ProjectFormModal.tsx)) — unlike Device, which already has a dedicated multi-select control, `ProjectDevicePicker` ([ProjectDevicePicker.tsx](../../../src/features/supportCatalog/components/ProjectManager/ProjectDevicePicker.tsx)).
- The project import (`ProjectDataImportRepository`, `ProjectDataParser`) reads one `PO` column per row ([project-data-import-design.md](2026-08-18-project-data-import-design.md)). **Confirmed against real data** (`Only-Project-DB 2.xlsx`, sheet `Tổng hợp`, project `DUMBCBB24033`: 3,817 device rows, 1,910 with `PO1` and 1,907 with `PO2`): a cell never holds more than one PO code — multiple POs per project arise because *different device rows of the same `ProjectCode` carry different single PO values*, the same shape that already produces multiple devices per project. There is no `;`-or-similar delimiter convention in the source file to design for.
- With today's single-PO handling, this real file already breaks: `ProjectDataImportRepository.upsertProject`'s `fillEmpty` ([ProjectDataImportRepository.ts:86-99](../../../src/features/supportImport/repositories/ProjectDataImportRepository.ts)) sets `POIdId` from the first row seen for a `ProjectCode` and then treats every later row with a *different* PO as an unresolved conflict (never patched); separately, `ProjectImportComparison.findProjectFieldConflicts` ([ProjectImportComparison.ts:180-210](../../../src/features/supportImport/services/ProjectImportComparison.ts)) flags `po` as one of the `PROJECT_FIELDS` checked for cross-row agreement, so the import preview reports *"PO của dự án DUMBCBB24033 không thống nhất trong Excel: PO1 và PO2."* for this project today. This is the concrete case multi-PO needs to fix.
- `Device` already proves the multi-lookup pattern end to end: `DeviceId`/`DeviceIdId` is a SharePoint multi-lookup, mapped via `ISupportProject.deviceIds: number[]`, `SupportProjectMapper.lookupCollection`/`lookupIds`, and a dedicated picker component. Multi-PO should follow the same shape rather than invent a new one.

## Scope

- Change `TSS_Projects.POId` from single-value lookup to multi-value lookup, mirroring `DeviceId`.
- Model, mapper, command repository, form, list/detail UI, filters/search, and the project import pipeline all move from "one PO" to "zero or more POs" per project.
- Existing single-PO data must keep working unchanged after the schema change (a project with one PO today must read/save identically after migration).

## Data model changes

`ISupportProject` ([ISupportProject.ts](../../../src/features/supportCatalog/models/ISupportProject.ts)):

```ts
poId?: number;       // kept for backward compat: first/primary PO id
poIds?: number[];    // new
poCode?: string;     // kept: joined display string (mirrors deviceName)
poCodes?: string[];  // new
```

This mirrors the existing `deviceId` / `deviceIds` / `deviceName` / `fullDevices` split exactly.

`IProjectFormValues` ([useProjectForm.ts:5-17](../../../src/features/supportCatalog/viewmodels/useProjectForm.ts)): add `poIds: string[]`, alongside the existing `poId` field, following the same pattern as `deviceId`/`deviceIds`.

## Mapper changes

`SupportProjectMapper.mapProject` ([SupportProjectMapper.ts:52-58](../../../src/features/supportCatalog/helpers/SupportProjectMapper.ts)): replace the single-object read with the same helpers already used for devices:

```ts
const poLookups = this.lookupCollection(item.POId);
const poCodes = poLookups
  .map((po) => po.POCode || po.Title || "")
  .filter((code): code is string => Boolean(code));
const poCode = poCodes.length > 3 ? `${poCodes.slice(0, 3).join("; ")}; ...` : poCodes.join("; ");
const poIds = this.lookupIds(item.POIdId).length > 0
  ? this.lookupIds(item.POIdId)
  : this.lookupIds(item.POId);
const poId = poIds[0];
```

No new helper methods needed — `lookupCollection`/`lookupIds` are already generic ([SupportProjectMapper.ts:162-173](../../../src/features/supportCatalog/helpers/SupportProjectMapper.ts)).

## Command repository changes

`SupportProjectCommandRepository.preparePayload` ([SupportProjectCommandRepository.ts:71-75](../../../src/features/supportCatalog/repositories/SupportProjectCommandRepository.ts)): replace the single `resolvePoId` call with per-item resolution and a multi-lookup payload, mirroring the `DeviceIdId` block immediately above it:

```ts
const poReferences = Array.isArray(draft.poIds)
  ? draft.poIds
  : draft.poId ? [draft.poId] : [];
const resolvedPoResults = await Promise.all(
  poReferences.map(async (ref) => ({
    reference: String(ref),
    id: await SupportProjectLookupHelper.resolvePoId(this.repo, String(ref)),
  })),
);
const unresolvedPo = resolvedPoResults.find(({ id }) => !Number.isInteger(id) || (id as number) <= 0);
if (unresolvedPo) throw new Error(`Đơn hàng (PO) "${unresolvedPo.reference}" chưa có trên danh sách TSS_ProjectPOs của SharePoint.`);
const resolvedPoIds = Array.from(new Set(
  resolvedPoResults.map(({ id }) => id).filter((id): id is number => Number.isInteger(id) && id > 0),
));
if (resolvedPoIds.length > 0) {
  payload.POIdId = { results: resolvedPoIds };
} else if (Array.isArray(draft.poIds)) {
  payload.POIdId = { results: [] };
}
```

`SupportProjectLookupHelper.resolvePoId` ([SupportProjectLookupHelper.ts:71](../../../src/features/supportCatalog/helpers/SupportProjectLookupHelper.ts)) stays as-is (resolves one code/id at a time); it is just called once per selected PO instead of once total.

## UI changes

- **Form** ([ProjectFormModal.tsx:179-186](../../../src/features/supportCatalog/components/ProjectManager/ProjectFormModal.tsx)): replace the single `FeatureDropdownField2` for "Đơn hàng (PO)" with a multi-select picker. Reuse the `ProjectDevicePicker` pattern — either generalize it into a shared component or duplicate it as `ProjectPoPicker` — instead of writing a new multi-select from scratch.
- **List table** ([ProjectTable.tsx:121-122](../../../src/features/supportCatalog/components/ProjectManager/ProjectTable.tsx)): render `item.poCode` (already a joined string once the mapper changes land) — column itself needs no structural change, same as how `deviceName` already displays multiple devices joined by `"; "`.
- **Detail panel** ([ProjectDetailPanel.tsx:193](../../../src/features/supportCatalog/components/ProjectManager/ProjectDetailPanel.tsx)): `DetailRow label="PO" value={project.poCode}` keeps working as a joined string. Decision: **no dedicated PO table** — a PO code carries no other attributes today (unlike Device, which has Vendor and a "view device" action), so a list/table treatment would be premature; revisit only if PO gains its own displayable fields (date, value, etc.).
- **Search** ([useProjectList.ts:80](../../../src/features/supportCatalog/viewmodels/useProjectList.ts)): `matchesSearch(project.poCode, term)` keeps working unchanged since `poCode` stays a joined string.

## Import pipeline changes

No parsing change needed: `ProjectDataParser.ts` and `ProjectDataTemplateService.ts` keep reading exactly one PO code per row — the source file never combines codes in one cell (see "Current state" above). The import service already groups rows by `ProjectCode` for one project write, so it must carry every resolved PO ID from that group into `upsertProject`; the repository then accumulates those IDs across existing data, mirroring how it already accumulates `DeviceIdId`:

```ts
// Existing DeviceIdId merge, ProjectDataImportRepository.ts:100-102 — apply the same shape to POIdId
const currentDeviceIds = this.lookupIds(existing.DeviceIdId);
const mergedDeviceIds = Array.from(new Set([...currentDeviceIds, ...refs.deviceIds]));
if (mergedDeviceIds.length !== currentDeviceIds.length) patch.DeviceIdId = mergedDeviceIds;
```

Concretely:

- Remove `POIdId` from the `fields` array passed to `fillEmpty` ([ProjectDataImportRepository.ts:91](../../../src/features/supportImport/repositories/ProjectDataImportRepository.ts)) — PO no longer belongs to the "fill only if empty, else conflict" path; it becomes a merged multi-value set like `DeviceIdId`.
- In `upsertProject`, compute `currentPoIds = this.lookupIds(existing.POIdId)` and merge with `refs.poIds` (falling back to the legacy `refs.poId` when needed), writing `patch.POIdId` only when the merged set grew — same condition style as `mergedDeviceIds`.
- `projectPayload` ([ProjectDataImportRepository.ts:206](../../../src/features/supportImport/repositories/ProjectDataImportRepository.ts)) writes `POIdId` as a normalized array on first creation, using `[]` when no PO is supplied, matching how `DeviceIdId` is always an array there.
- `ProjectDataImportService` passes a de-duplicated `poIds` array from all resolved rows in each `ProjectCode` group, while keeping `findOrCreateProjectPo` unchanged and still resolving one code per input row.
- `findOrCreateProjectPo` ([ProjectDataImportRepository.ts:14,54](../../../src/features/supportImport/repositories/ProjectDataImportRepository.ts)) is unchanged — it already runs once per row, exactly as needed.

`ProjectImportComparison.ts`: remove `po` from `PROJECT_FIELDS` ([ProjectImportComparison.ts:25](../../../src/features/supportImport/services/ProjectImportComparison.ts)) so `findProjectFieldConflicts` stops flagging "PO không thống nhất" across a project's rows — differing PO per device row is now the expected, valid shape, not a conflict to surface.

`ProjectImportPreviewRepository` ([ProjectImportPreviewRepository.ts:13,34,57](../../../src/features/supportImport/repositories/ProjectImportPreviewRepository.ts)) reads `POId/POCode` off the already-imported `TSS_Projects` item (one row per Project, already carrying the merged PO set once the schema and `upsertProject` change land) as a collection for the preview grid; it joins multiple `POCode` values with `"; "` using the same `lookupCollection`-style handling as the mapper.

## SharePoint schema change

- Change `TSS_Projects.POId` from single lookup to multi-value lookup (`AllowMultipleValues = true`) against `TSS_ProjectPOs`. This is a manual list-schema change (no code migrates it), and it is the one irreversible step: SharePoint does not support converting a multi-lookup back to single-value lookup without recreating the column.
- **Existing data migrates automatically**: SharePoint preserves a single-lookup field's existing values when the field is switched to multi-value: each item's one PO becomes a one-element collection. No data backfill script is required for this step alone.
- Confirm with a copy of the list (or a non-prod site) before applying to production, since this is listed as a non-goal ("No changes to SharePoint list schema") in the original import design and has never been exercised in this codebase.

## Validation and error handling

- Empty `poIds` stays valid (PO remains optional, per today's form which allows leaving PO unselected).
- Duplicate PO selections in the form should be de-duplicated client-side before save (mirror `saveDraft`'s `Array.from(new Set(...))` handling for `deviceIds`, [useProjectForm.ts:209-214](../../../src/features/supportCatalog/viewmodels/useProjectForm.ts)).
- A PO code that fails to resolve/create during save should produce the same row/field-level error surfaced today for a single failed PO, not silently drop from the selection.

## Verification

- Mapper tests: multi-`POId` SharePoint payload → `poIds`/`poCode` join, plus the existing single-PO shape still maps correctly (backward compatibility).
- Command repository tests: `POIdId` written as `{ results: [...] }` for 0, 1, and N selected POs.
- Form/viewmodel tests: adding/removing POs in `useProjectForm`, dedup behavior.
- Import tests: multiple rows sharing a `ProjectCode` with different `PO` values merge into `POIdId: { results: [...] }` (mirroring the existing multi-device merge test shape), the existing single-PO-per-project case still works unchanged, and `findProjectFieldConflicts` no longer reports a `po` conflict for a project whose rows carry different POs.
- Manual SharePoint verification: create a project with 2+ POs via the app, reload, confirm both persist and display correctly in list, detail panel, and filters.

## Non-goals

- No change to `TSS_ProjectPOs` itself (PO records stay flat; only the Project→PO relationship becomes multi-valued).
- No change to `TSS_Devices` or the Device relationship.
- No retroactive data cleanup beyond what the SharePoint single-to-multi lookup conversion does automatically.
- No generic "multi-lookup field" abstraction across the codebase — follow the Device precedent per-field, as already done.
- No dedicated PO list/table in the Project detail panel (see UI changes above) — the joined `poCode` string is sufficient for this change.
