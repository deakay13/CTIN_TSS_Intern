# Project Data Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Execute this plan task-by-task in the current workspace. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Import project `.xlsx` or CSV files into SharePoint with the approved defaults, correct lookup payloads, and independent row outcomes.

**Architecture:** `ProjectDataParser` converts the source file to typed records. `ProjectDataImportService` validates and coordinates each record. A new `ProjectDataImportRepository` is the sole SharePoint REST boundary for pagination, reference resolution, and upsert payloads. The ViewModel and page render parsing/import results only.

**Tech Stack:** SPFx 1.20, TypeScript 4.7, React 17, Fluent UI v8, `ExcelJS`, Jest 29.

**Spec:** `docs/superpowers/specs/2026-08-18-project-data-import-design.md`

## Global Constraints

- Preserve React 17, Fluent UI v8, TypeScript 4.7 and the existing SPFx build pipeline.
- Add no dependency; use installed `exceljs`.
- SharePoint reads select/expand lookup child fields; writes use numeric lookup IDs and serialize the Device multi-lookup as `{ results: [id] }`.
- Keep every query page below 5,000 items and follow `@odata.nextLink`.
- Never write `TSS_Projects.Title`; map source `Supplier` only to Vendor.
- Do not stage, commit, or push any change.

---

### Task 1: Parse source files and validate records

**Files:**
- Modify: `src/features/supportImport/services/ProjectDataParser.ts`
- Create: `test/features/supportImport/services/ProjectDataParser.test.ts`

**Interfaces:**
- Produces `ProjectDataParser.parse(file): Promise<IParsedProjectRecord[]>` and typed `sourceRow` metadata.
- Consumes browser `File` and `ExcelJS.Workbook` APIs.

- [x] **Step 1: Write failing parser tests**

Cover an Excel worksheet called `Tổng hợp` containing these headers and a row:

```ts
["ID", "ProjectCode", "ProjectName", "PO", "DeviceName", "PartNumbet", "SerialNumber", "Customer", "StartDate", "EndDate", "Supplier", "StartDateSup", "EndDateSup", "CustomerWarning", "VendorWarning", "S/N warranty"]
```

Assert header-based mapping, Excel date conversion to `YYYY-MM-DD`, support for quoted CSV values, and an error for a workbook without `Tổng hợp`.

- [x] **Step 2: Run parser tests to verify failure**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportImport/services/ProjectDataParser.test.ts --runInBand
```

Expected: failure because `parse` does not recognize XLSX or source headers.

- [x] **Step 3: Implement source-format parsing**

Add a public `parse(file)` dispatcher. For `.xlsx`, use `File.arrayBuffer()` and `ExcelJS.Workbook.xlsx.load`, require `Tổng hợp`, read row one as headers and read non-empty later rows. For CSV, retain UTF-8 parsing. Normalize known headers by name rather than column offset and retain `sourceRow` for results.

- [x] **Step 4: Add record validation helper**

Expose a pure validation function or parser result validation that returns Vietnamese field messages for missing `ProjectCode`, `ProjectName`, `PO`, `SerialNumber`, `Customer`, start/end dates, and both warning columns. Do not discard invalid rows; service receives their errors and source row.

- [x] **Step 5: Run parser tests**

Run the command from Step 2. Expected: PASS.

### Task 2: Add SharePoint import repository

**Files:**
- Create: `src/features/supportImport/repositories/ProjectDataImportRepository.ts`
- Create: `test/features/supportImport/repositories/ProjectDataImportRepository.test.ts`

**Interfaces:**
- Produces `findOrCreateCustomer`, `findOrCreateVendor`, `findOrCreateProjectPo`, `findOrCreateDevice`, and `upsertProject` methods returning numeric item IDs.
- Consumes `SPHttpClient`, `siteUrl`, and typed import record input.

- [x] **Step 1: Write failing repository payload tests**

Mock `SPHttpClient.get` and `post`; assert created entities use:

```ts
Customer: { CustomerCode: "KH-1", CustomerName: "KH-1", Region: "Toàn quốc", ServiceGroup: "Bảo hành", CustomerEmail: "", IsActive: true }
PO: { Title: "PO-1", POCode: "PO-1", Status: "Active" }
Device: { DeviceCode: "SN-1", SerialNumberNormalized: "SN-1", Status: "Đang hoạt động", VendorIdId: 7 }
Project: { VendorIdId: 7, POIdId: 8, DeviceIdId: { results: [9] } }
```

Assert project payload has `ProjectCode` but no `Title` or `SupplierIdId`; assert existing IDs skip creates; assert a next-link page is read.

- [x] **Step 2: Run repository tests to verify failure**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportImport/repositories/ProjectDataImportRepository.test.ts --runInBand
```

Expected: failure because the repository does not exist.

- [x] **Step 3: Implement paged SharePoint reads and checked writes**

Implement a private paged-list reader that follows `@odata.nextLink`, reads at a page size such as 500, validates `response.ok`, and reports list context on errors. Implement find-or-create methods using exact normalized business keys. Use `$select` and `$expand` for any lookup fields read.

- [x] **Step 4: Implement Project upsert payload**

Create or MERGE `TSS_Projects` by `ProjectCode`. Include required date/warning values and lookup fields; serialize the Device multi-lookup as `DeviceIdId: { results: [deviceId] }`. Do not include Project `Title`; do not mutate existing PO status.

- [x] **Step 5: Run repository tests**

Run the command from Step 2. Expected: PASS.

### Task 3: Coordinate independent record imports

**Files:**
- Modify: `src/features/supportImport/services/ProjectDataImportService.ts`
- Modify: `test/features/supportImport/services/ProjectDataImportService.test.ts`

**Interfaces:**
- Produces `importData(records, onProgress): Promise<IProjectDataImportResult>` with `completedRows` and `failedRows`.
- Consumes the repository and record-validation outcomes from Tasks 1–2.

- [x] **Step 1: Write failing service outcome tests**

Use a fake repository. Assert a row creates Customer → Vendor → PO → Device → Project in order, a malformed row is reported without repository calls, and a repository error in row one does not prevent row two from completing.

- [x] **Step 2: Run service tests to verify failure**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportImport/services/ProjectDataImportService.test.ts --runInBand
```

Expected: failure because the service currently throws globally and returns no row results.

- [x] **Step 3: Replace REST work in the service with repository orchestration**

Inject the repository through a constructor-friendly interface for unit tests. Validate each source row, resolve/create dependencies, call `upsertProject`, and collect `{ sourceRow, message }` failures. Preserve progress callbacks and return the aggregate outcome after all rows.

- [x] **Step 4: Run service tests**

Run the command from Step 2. Expected: PASS.

### Task 4: Wire the importer to the page and display outcomes

**Files:**
- Modify: `src/features/supportImport/viewmodels/useProjectDataImportVM.ts`
- Modify: `src/features/supportImport/pages/ProjectDataImportPage.tsx`
- Modify/Create: corresponding ViewModel/Page tests under `test/features/supportImport/`

**Interfaces:**
- Consumes `ProjectDataParser.parse` and `IProjectDataImportResult`.
- Produces a page accepting `.xlsx,.csv`, Vietnamese parser/import state, and a per-row failure list.

- [ ] **Step 1: Write failing ViewModel/Page tests**

Assert the file input accepts `.xlsx,.csv`, parsing calls `parse`, and a partial result displays completed count plus each failed source row and message.

- [x] **Step 2: Implement ViewModel state**

Replace `parseCSV` with `parse`; save the returned import result; show parser errors and partial-import results in Vietnamese. Instantiate the production repository at the ViewModel composition point rather than in UI render logic.

- [x] **Step 3: Implement page text and result list**

Update the title/description and input accept list. Replace English visible copy with Vietnamese and render a loading state, summary, and failed-row list; retain accessible labels and disabled feedback.

- [ ] **Step 4: Run focused feature tests**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportImport --runInBand --passWithNoTests
```

Expected: PASS; the known `TS151001` ts-jest warning is non-blocking.

### Task 5: Final verification and documentation alignment

**Files:**
- Modify if needed: `.docs/knowledge/features/project-data-import-behavior.md`

- [x] **Step 1: Run formatting-safe diff check**

Run:

```powershell
git diff --check
```

Expected: no whitespace errors.

- [x] **Step 2: Review changed import paths against the spec**

Confirm every approved default and mapping is represented exactly once in code, and that no output payload contains `SupplierIdId` or Project `Title`.

- [x] **Step 3: Update knowledge note only if behavior text is now stale**

Adjust the existing behavior note to state that the actual importer accepts XLSX/CSV, creates the approved references, and reports partial results. Do not alter the SRS.

- [x] **Step 4: Report final verification**

Report changed files, targeted test commands/results, and any unverified risk (live SharePoint permissions/schema drift). Leave all changes unstaged.
