# Employee Capability Excel Import Implementation Plan

> **For agentic workers:** Implement the tasks in order with focused tests. Do not delegate onward.

**Goal:** Add Excel template download, validation preview, and bulk creation for employee capabilities.

**Architecture:** Keep the workflow inside `supportOrganization`. A focused Excel service owns workbook generation/parsing, the existing capability service owns business validation and bulk orchestration, and a dialog plus the existing ViewModel own UI state. Reuse the current repository persistence contract and existing ExcelJS dependency.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, ExcelJS, Jest.

**Spec:** `docs/superpowers/specs/2026-09-09-employee-capability-excel-import-design.md`

## Global Constraints

- Preserve `Page/Component -> ViewModel -> Service -> Repository` and keep `src/core/**` read-only.
- Use Vietnamese-only UI labels and the established Excel green action style.
- Use `LST_Employees.Title` for display and `EmployeeKey` for import matching.
- Do not add dependencies or change package/lock/config files.
- Preserve existing worktree changes and do not run Git state-changing commands.
- Verify mobile `390px`, tablet `900px`, and desktop `1440px` behavior.

---

### Task 1: Excel template and preview parser

**Files:**
- Create: `src/features/supportOrganization/services/EmployeeCapabilityExcelService.ts`
- Modify: `src/features/supportOrganization/domain/models/EmployeeCapability.ts`
- Create: `test/features/supportOrganization/services/EmployeeCapabilityExcelService.test.ts`

**Interfaces:**
- Produce `IEmployeeCapabilityImportIssue`, `IEmployeeCapabilityImportPreview`, and `IEmployeeCapabilityImportArtifact` domain contracts.
- Produce `EmployeeCapabilityExcelService.buildTemplate(snapshot)` returning `{ fileName, bytes }`.
- Produce `EmployeeCapabilityExcelService.preview(file, snapshot)` returning normalized drafts, duplicates, and row-level errors.

- [ ] Write tests that build workbooks in memory and prove valid rows parse, catalog mismatches fail with row messages, hierarchy/date constraints are enforced, and existing/in-file duplicates are skipped.
- [ ] Run the focused test and confirm it fails because the service does not exist.
- [ ] Implement the two-sheet template with readable headers, frozen header row, filters, widths, date formats, instructions, and current reference data.
- [ ] Implement strict `.xlsx` parsing with exact Vietnamese headers, normalized matching, Excel/string date handling, and no formula execution.
- [ ] Run the focused test and confirm it passes.

### Task 2: Bulk capability creation use case

**Files:**
- Modify: `src/features/supportOrganization/services/EmployeeCapabilityService.ts`
- Modify: `src/features/supportOrganization/ui/viewModels/EmployeeCapabilityViewModel.ts`
- Modify: `test/features/supportOrganization/services/EmployeeCapabilityService.test.ts`

**Interfaces:**
- Produce `EmployeeCapabilityService.importMany(drafts)` returning the created records while skipping identities that already exist.
- Produce `EmployeeCapabilityViewModel.importMany(drafts)` with saving, error, refresh, and success handling consistent with current mutations.

- [ ] Add service tests for one-snapshot validation, duplicate skipping, duplicate rows in one request, inactive references, and permission enforcement.
- [ ] Run the focused service test and confirm the new expectations fail.
- [ ] Implement one-snapshot validation, reference lineage checks, capability key construction, and a single repository `createMany` call for new rows.
- [ ] Add the ViewModel orchestration and reload behavior.
- [ ] Run focused service/ViewModel tests and confirm they pass.

### Task 3: Import actions and responsive dialog

**Files:**
- Create: `src/features/supportOrganization/ui/components/EmployeeCapabilityImportDialog.tsx`
- Modify: `src/features/supportOrganization/ui/components/EmployeeCapabilityFilters.tsx`
- Modify: `src/features/supportOrganization/ui/components/EmployeeCapabilityManagementPanel.tsx`
- Modify: `test/features/supportOrganization/ui/EmployeeCapabilityManagementPanel.test.tsx`
- Create: `test/features/supportOrganization/ui/EmployeeCapabilityImportDialog.test.tsx`

**Interfaces:**
- `EmployeeCapabilityImportDialog` receives the current snapshot, open/saving/error state, and callbacks for close and confirm.
- `EmployeeCapabilityFilters` accepts `actionButtons?: React.ReactNode` and keeps them responsive in the unified toolbar.

- [ ] Add UI tests for opening the importer, template download callback, file validation states, blocked confirmation with errors, duplicate summary, successful confirmation, and action visibility at 390/900/1440px.
- [ ] Run focused UI tests and confirm the new behavior fails.
- [ ] Implement the Excel-green `Nhập Excel` action and a secondary `Tải file mẫu` action in the filter toolbar while preserving the existing create action and mobile action registration.
- [ ] Implement a responsive SidePanel with file selection, validation summary, row-level issues, disabled/loading submit feedback, and success close behavior.
- [ ] Run focused UI tests and confirm they pass.

### Task 4: Verification

- [ ] Review the full diff for architecture, SharePoint field correctness, formula/input safety, performance, accessibility, and unrelated changes.
- [ ] Run focused Jest tests with the local binary and `--runInBand`.
- [ ] Run the repository type check/build command appropriate to the changed production code.
- [ ] Verify rendered production components at 390px, 900px, and 1440px, including overflow and keyboard-accessible actions.
- [ ] Leave all changes unstaged in the worktree for user review.
