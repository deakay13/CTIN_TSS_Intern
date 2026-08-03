# REP Lane B — Phase 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver SharePoint-backed personal Saved Views and safe CSV/Excel export contracts for the current normalized report query.

**Architecture:** Saved Views persist a versioned date/filter envelope that excludes effective scope and principal data; restore rebuilds a fresh normalized query under current options and authorization. Export separates dataset projection from artifact writing so Lane A/integration supplies report rows while Lane B owns permission, count/limit, CSV/Excel safety, confirmation and download behavior.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, SharePoint REST through `ListRepository`, ExcelJS 4.4, file-saver 2, Jest 29.

## Global Constraints

- Runtime uses real SharePoint; only repository ports are stubbed in tests.
- Saved View `FilterJson` stores date/filter intent only; it must not store scope, principal, permission, OData, nextLink, filter options or UI state.
- Owner always comes from the authenticated caller and is never accepted from form state.
- Restore uses current filter options and current authorization; stale/out-of-scope values are pruned before the report query.
- CSV and Excel are the only synchronous formats in scope. PDF remains disabled because no single approved path is selected.
- Count and artifact generation use the same immutable `IReportQuery` and `ReportType` request.
- The synchronous limit is injected; above-limit requests create no artifact and return `narrow-filter-required` unless an approved background port is injected.
- CSV/Excel cells must prevent formula execution for values beginning with `=`, `+`, `-`, or `@`.
- Mobile `<= 768px`, tablet `769-1024px`, desktop `>= 1025px` must each have a component checkpoint.
- Lane B must not modify the shared Dashboard page/ViewModel/SCSS or `src/features/reporting/index.ts`.
- Preserve worktree changes. Do not stage, commit, push, merge, rebase, or create a PR.
- Design authority: `docs/superpowers/specs/2026-08-01-rep-2-3-4-three-lane-delivery-design.md`, `REP-FR-08`, `REP-FR-09`, `REP-BR-01`, `REP-BR-06`, `REP-BR-09`.

---

## File Structure

```text
src/features/reporting/
├── components/phase3/
│   ├── ReportPhase3Actions.tsx
│   ├── ReportSavedViewsPanel.tsx
│   ├── ReportSavedViewForm.tsx
│   ├── ReportExportAction.tsx
│   ├── ReportExportConfirmDialog.tsx
│   ├── ReportPhase3.module.scss
│   └── ReportPhase3.module.scss.ts
├── config/reportSavedViewSharePointSchema.ts
├── domain/models/
│   ├── ReportSavedView.ts
│   └── ReportExport.ts
├── domain/policies/
│   ├── ReportSavedViewPolicy.ts
│   └── ReportExportPolicy.ts
├── repositories/
│   ├── interfaces/IReportSavedViewRepository.ts
│   ├── ReportSavedViewMapper.ts
│   └── SharePointReportSavedViewRepository.ts
├── services/
│   ├── ReportSavedViewSerializer.ts
│   ├── ReportSavedViewService.ts
│   ├── ReportCsvWriter.ts
│   ├── ReportExcelWriter.ts
│   ├── ReportExportService.ts
│   └── createReportPhase3Services.ts
└── viewmodels/
    ├── useReportSavedViewsVM.ts
    └── useReportExportVM.ts
```

Shared Lane B fixtures live in
`test/features/reporting/helpers/reportPhase3Fixtures.ts`; they do not import
Lane A implementation files.

### Task 1: Rebaseline REP-3 And Lock Saved View/Export Contracts

**Files:**
- Modify: `docs/superpowers/specs/2026-07-30-rep-phase-3-saved-view-export-design.md`
- Create: `src/features/reporting/domain/models/ReportSavedView.ts`
- Create: `src/features/reporting/domain/models/ReportExport.ts`
- Create: `src/features/reporting/repositories/interfaces/IReportSavedViewRepository.ts`
- Create: `test/features/reporting/helpers/reportPhase3Fixtures.ts`
- Test: `test/features/reporting/domain/ReportSavedViewContracts.test.ts`

**Interfaces:**
- Consumes: existing `IReportDateRange`, `IReportFilter`, `IReportQuery`, `IReportFilterOptionSnapshot`.
- Produces: all Lane B domain/port types used by Tasks 2–7.

- [ ] **Step 1: Rebaseline the REP-3 spec**

Change the spec to state that `TSS_ReportSavedViews` is accessed directly by the REP SharePoint repository, while export projection is injected from the current report services. Remove mock-runtime prerequisites and retain SharePoint-boundary stubs for tests.

- [ ] **Step 2: Write failing contract tests**

```typescript
it("defines only BA report types and synchronous formats", () => {
  expect(REPORT_TYPES).toEqual(["Dashboard", "Workload", "Customer", "SLA"]);
  expect(REPORT_EXPORT_FORMATS).toEqual(["csv", "xlsx"]);
});

// The serializer owns this behavior and is created by Task 2. Task 1 locks
// only the model constants and compile-time contract; Task 2 must prove that
// persisted envelopes contain exactly schemaVersion/dateRange/filter and no scope.
```

- [ ] **Step 3: Run the contract test and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/domain/ReportSavedViewContracts.test.ts`

Expected: FAIL because Lane B models do not exist.

- [ ] **Step 4: Create Saved View types**

```typescript
export const REPORT_TYPES = ["Dashboard", "Workload", "Customer", "SLA"] as const;
export type ReportType = typeof REPORT_TYPES[number];

export interface IReportSavedFilterEnvelope {
  readonly schemaVersion: 1;
  readonly dateRange: IReportDateRange;
  readonly filter: IReportFilter;
}

export interface IReportSavedView {
  readonly id: number;
  readonly etag: string;
  readonly viewName: string;
  readonly ownerEmail: string;
  readonly reportType: ReportType;
  readonly filterJson: string;
  readonly sharedScope?: string;
}

export interface IReportSavedViewAccess {
  readonly principalEmail: string;
  readonly canShare: boolean;
  readonly visibleSharedScopes: readonly string[];
}

export interface IReportSavedViewDraft {
  readonly viewName: string;
  readonly reportType: ReportType;
  readonly query: IReportQuery;
  readonly sharedScope?: string;
}
```

- [ ] **Step 5: Create export types**

```typescript
export const REPORT_EXPORT_FORMATS = ["csv", "xlsx"] as const;
export type ReportExportFormat = typeof REPORT_EXPORT_FORMATS[number];

export interface IReportExportColumn {
  readonly key: string;
  readonly label: string;
}
export type ReportExportCell = string | number | boolean | null;
export interface IReportExportDataset {
  readonly columns: readonly IReportExportColumn[];
  readonly rows: readonly Readonly<Record<string, ReportExportCell>>[];
}
export interface IReportExportArtifact {
  readonly fileName: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}
export interface IReportExportRequest {
  readonly reportType: ReportType;
  readonly query: IReportQuery;
  readonly format: ReportExportFormat;
}
export interface IReportExportDatasetPort {
  count(request: Pick<IReportExportRequest, "reportType" | "query">,
    signal?: AbortSignal): Promise<number>;
  load(request: Pick<IReportExportRequest, "reportType" | "query">,
    signal?: AbortSignal): Promise<IReportExportDataset>;
}
export interface IReportExportWriter {
  write(reportType: ReportType, dataset: IReportExportDataset): Promise<IReportExportArtifact>;
}
```

- [ ] **Step 6: Create repository port**

```typescript
export interface IReportSavedViewRepository {
  listVisible(access: IReportSavedViewAccess, signal?: AbortSignal): Promise<readonly IReportSavedView[]>;
  findOwnerName(ownerEmail: string, viewName: string,
    signal?: AbortSignal): Promise<IReportSavedView | undefined>;
  create(ownerEmail: string, draft: Omit<IReportSavedViewDraft, "query"> & {
    readonly filterJson: string;
  }, signal?: AbortSignal): Promise<IReportSavedView>;
  update(id: number, etag: string, ownerEmail: string,
    draft: Omit<IReportSavedViewDraft, "query"> & { readonly filterJson: string },
    signal?: AbortSignal): Promise<IReportSavedView>;
}
```

- [ ] **Step 7: Run the test and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/domain/ReportSavedViewContracts.test.ts`

Expected: PASS for the Task 1 model and port contracts. The no-scope
serialization assertion is owned by Task 2, where the serializer exists.

- [ ] **Step 8: Create deterministic Lane B fixtures**

```typescript
export const query = new ReportQueryService().createDefaultQuery(
  new Date("2026-08-01T10:00:00.000Z"),
);
export const access: IReportSavedViewAccess = {
  principalEmail: "owner@ctin.vn", canShare: false, visibleSharedScopes: [],
};
export const view: IReportSavedView = {
  id: 9, etag: '"2"', viewName: "Báo cáo tuần",
  ownerEmail: "owner@ctin.vn", reportType: "Dashboard",
  filterJson: JSON.stringify({ schemaVersion: 1,
    dateRange: query.dateRange, filter: query.filter }),
};
export const dataset: IReportExportDataset = {
  columns: [{ key: "metric", label: "Chỉ số" }, { key: "value", label: "Giá trị" }],
  rows: [{ metric: "Open", value: 4 }],
};
export const request: IReportExportRequest = {
  reportType: "Dashboard", query, format: "csv",
};
```

### Task 2: Implement Versioned Filter Serialization And Saved View Policy

**Files:**
- Create: `src/features/reporting/services/ReportSavedViewSerializer.ts`
- Create: `src/features/reporting/domain/policies/ReportSavedViewPolicy.ts`
- Test: `test/features/reporting/services/ReportSavedViewSerializer.test.ts`
- Test: `test/features/reporting/domain/ReportSavedViewPolicy.test.ts`

**Interfaces:**
- Consumes: Task 1 envelope/draft types and existing `ReportQueryService`/`ReportFilterOptionService`.
- Produces: safe serialize/restore behavior and owner/share validation.

- [ ] **Step 1: Write failing serializer/policy tests**

```typescript
it("rejects unsupported JSON before resolving report options", () => {
  expect(() => serializer.parse('{"schemaVersion":2}'))
    .toThrow("INVALID_SAVED_VIEW");
  expect(resolve).not.toHaveBeenCalled();
});

it("rejects a non-owner update before repository mutation", () => {
  expect(() => policy.assertCanUpdate(view, "other@ctin.vn"))
    .toThrow("FORBIDDEN");
});
```

- [ ] **Step 2: Run focused tests and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/services/ReportSavedViewSerializer.test.ts test/features/reporting/domain/ReportSavedViewPolicy.test.ts`

Expected: FAIL because serializer/policy do not exist.

- [ ] **Step 3: Implement strict serialization**

`serialize(query)` calls `ReportQueryService.normalize()` and writes exactly `schemaVersion`, `dateRange`, and `filter`. `parse(value)` rejects arrays, unknown schema versions, missing filter fields, non-string arrays, unsupported timezone, scope-like keys at any top level, and trailing invalid JSON.

```typescript
public restore(filterJson: string, currentOptions: IReportFilterOptionSnapshot): IReportQuery {
  const envelope = this.parse(filterJson);
  const normalized = this.queryService.normalize({
    dateRange: envelope.dateRange,
    scope: { all: true },
    filter: envelope.filter,
  });
  this.optionService.resolve(normalized.filter, currentOptions);
  return normalized;
}
```

Before option resolution, call `ReportSavedViewPolicy.sanitizeFilter(filter,
currentOptions)`. It keeps only keys present in the current option snapshot,
then enforces Customer->Project and Team->Assignee membership. Normalize and
resolve the sanitized result once. Never restore historical scope. Do not use
`ReportDraftFilterPolicy.prune()` for this operation because that policy only
reacts to an interactive parent-filter change and is not a full restore
sanitizer.

- [ ] **Step 4: Implement owner/share policy**

Normalize owner email with `trim().toLowerCase()`. Require a non-empty name of at most 120 characters. Exact duplicate comparison uses the stored trimmed name; do not invent case folding beyond SharePoint's exact returned value. A non-empty `sharedScope` requires `access.canShare === true` and an exact member of `visibleSharedScopes`.

- [ ] **Step 5: Run focused tests and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/services/ReportSavedViewSerializer.test.ts test/features/reporting/domain/ReportSavedViewPolicy.test.ts`

Expected: PASS; serialized text contains no `scope`, principal or option snapshot.

### Task 3: Implement The Real SharePoint Saved View Repository

**Files:**
- Create: `src/features/reporting/config/reportSavedViewSharePointSchema.ts`
- Create: `src/features/reporting/repositories/ReportSavedViewMapper.ts`
- Create: `src/features/reporting/repositories/SharePointReportSavedViewRepository.ts`
- Test: `test/features/reporting/repositories/ReportSavedViewMapper.test.ts`
- Test: `test/features/reporting/repositories/SharePointReportSavedViewRepository.test.ts`

**Interfaces:**
- Consumes: Task 1 repository port, `ENV_TSS_REPORT_SAVED_VIEWS_LIST_TITLE`, and `ListRepository.ensureUser`.
- Produces: SharePoint-backed list/find/create/update with owner payload verification.

- [ ] **Step 1: Write failing mapper/repository tests**

```typescript
it("writes only the five approved business fields", async () => {
  jest.spyOn(repository, "ensureUser").mockResolvedValue(42);
  const addItem = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 9 } as never);
  await repository.create("owner@ctin.vn", draft);
  expect(addItem).toHaveBeenCalledWith("TSS_ReportSavedViews", {
    ViewName: "Báo cáo tuần",
    OwnerId: 42,
    ReportType: "Dashboard",
    FilterJson: draft.filterJson,
    SharedScope: null,
  });
});
```

- [ ] **Step 2: Run repository tests and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/repositories/ReportSavedViewMapper.test.ts test/features/reporting/repositories/SharePointReportSavedViewRepository.test.ts`

Expected: FAIL because repository modules do not exist.

- [ ] **Step 3: Define verified schema**

```typescript
export const REPORT_SAVED_VIEW_FIELDS = {
  id: "Id", viewName: "ViewName", owner: "Owner", reportType: "ReportType",
  filterJson: "FilterJson", sharedScope: "SharedScope",
} as const;
export const REPORT_SAVED_VIEW_PAGE_SIZE = 200;
```

- [ ] **Step 4: Implement mapper and bounded reads**

Select `Id`, ETag, the five fields, and `Owner/EMail`; expand only Owner. Resolve
the caller with `ensureUser(access.principalEmail)` and build `OwnerId eq
<principalId>` plus exact approved SharedScope equality groups. With no
approved shared scopes it lists owner rows only. Use `top: 200`, deterministic
`ViewName asc, Id asc`, and follow `nextLink` with loop detection.

- [ ] **Step 5: Implement writes**

Call `ensureUser(ownerEmail)`, write `OwnerId`, never an email string payload. `update` first loads the item and verifies its Owner email matches the caller, then uses ETag protection. Map conflicts to `SAVED_VIEW_CONFLICT`; raw SharePoint response bodies must not escape.

- [ ] **Step 6: Run repository tests and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/repositories/ReportSavedViewMapper.test.ts test/features/reporting/repositories/SharePointReportSavedViewRepository.test.ts`

Expected: PASS; queries use indexed Owner/ViewName/SharedScope, `top: 200`, and no `ne`/`getAllItems`.

### Task 4: Deliver Saved View Service, ViewModel And UI

**Files:**
- Create: `src/features/reporting/services/ReportSavedViewService.ts`
- Create: `src/features/reporting/viewmodels/useReportSavedViewsVM.ts`
- Create: `src/features/reporting/components/phase3/ReportSavedViewsPanel.tsx`
- Create: `src/features/reporting/components/phase3/ReportSavedViewForm.tsx`
- Test: `test/features/reporting/services/ReportSavedViewService.test.ts`
- Test: `test/features/reporting/viewmodels/useReportSavedViewsVM.test.ts`
- Test: `test/features/reporting/components/ReportSavedViewsPanel.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3 and current applied query/options/access.
- Produces: list/create/edit/open behavior and `onRestore(query)` integration callback.

- [ ] **Step 1: Write failing service/VM tests**

```typescript
it("checks duplicate owner name before create", async () => {
  repository.findOwnerName.mockResolvedValue(existingView);
  await expect(service.create(access, draft)).rejects.toThrow("SAVED_VIEW_NAME_EXISTS");
  expect(repository.create).not.toHaveBeenCalled();
});

it("restores through current options and emits a fresh query", async () => {
  await vm.open(view);
  expect(onRestore).toHaveBeenCalledWith(expect.objectContaining({ scope: { all: true } }));
});
```

- [ ] **Step 2: Run focused tests and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/services/ReportSavedViewService.test.ts test/features/reporting/viewmodels/useReportSavedViewsVM.test.ts test/features/reporting/components/ReportSavedViewsPanel.test.ts`

Expected: FAIL because Saved View service/VM/UI do not exist.

- [ ] **Step 3: Implement service methods**

```typescript
public list(access: IReportSavedViewAccess, signal?: AbortSignal): Promise<readonly IReportSavedView[]>;
public create(access: IReportSavedViewAccess, draft: IReportSavedViewDraft,
  signal?: AbortSignal): Promise<IReportSavedView>;
public update(access: IReportSavedViewAccess, view: IReportSavedView,
  draft: IReportSavedViewDraft, signal?: AbortSignal): Promise<IReportSavedView>;
public restore(view: IReportSavedView,
  options: IReportFilterOptionSnapshot): IReportQuery;
```

Create/update run policy, duplicate lookup and serializer before repository mutation. Preserve AbortError; map other repository failures to safe Saved View codes.

- [ ] **Step 4: Implement hook and components**

The hook has independent `loading | ready | empty | saving | error` states, retains form input after a save error, blocks double submit, refreshes after success, and aborts stale loads. UI shows Create/Save, owner-only Edit, permission-gated Share, and Open. Mobile action text is `Lưu bộ lọc`.

- [ ] **Step 5: Run focused tests and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/services/ReportSavedViewService.test.ts test/features/reporting/viewmodels/useReportSavedViewsVM.test.ts test/features/reporting/components/ReportSavedViewsPanel.test.ts`

Expected: PASS.

### Task 5: Implement Safe CSV And Excel Writers

**Files:**
- Create: `src/features/reporting/domain/policies/ReportExportPolicy.ts`
- Create: `src/features/reporting/services/ReportCsvWriter.ts`
- Create: `src/features/reporting/services/ReportExcelWriter.ts`
- Test: `test/features/reporting/domain/ReportExportPolicy.test.ts`
- Test: `test/features/reporting/services/ReportCsvWriter.test.ts`
- Test: `test/features/reporting/services/ReportExcelWriter.test.ts`

**Interfaces:**
- Consumes: Task 1 export dataset/writer types.
- Produces: valid artifact bytes with deterministic names and formula-safe cells.

- [ ] **Step 1: Write failing artifact tests**

```typescript
const datasetWith = (value: string): IReportExportDataset => ({
  columns: [{ key: "value", label: "Giá trị" }],
  rows: [{ value }],
});
const decodeCsv = (bytes: Uint8Array): string =>
  new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");

it.each(["=1+1", "+cmd", "-2+3", "@SUM(A1)"])(
  "neutralizes spreadsheet formula value %s", async (dangerous) => {
    const artifact = await writer.write("Dashboard", datasetWith(dangerous));
    expect(decodeCsv(artifact.bytes)).toContain(`'${dangerous}`);
  },
);

it("creates a readable xlsx workbook without formulas or links", async () => {
  const artifact = await excel.write("Workload", dataset);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(artifact.bytes);
  expect(workbook.worksheets[0].getCell("A2").type).not.toBe(ExcelJS.ValueType.Formula);
});
```

- [ ] **Step 2: Run writer tests and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/domain/ReportExportPolicy.test.ts test/features/reporting/services/ReportCsvWriter.test.ts test/features/reporting/services/ReportExcelWriter.test.ts`

Expected: FAIL because writer modules do not exist.

- [ ] **Step 3: Implement projection validation**

Reject duplicate/empty column keys, rows with undeclared keys, non-finite numbers and object/function values. Convert null to an empty cell. Prefix formula-leading strings with a single quote before CSV escaping or Excel assignment.

- [ ] **Step 4: Implement writers**

CSV uses UTF-8 with BOM, CRLF rows, RFC-style double-quote escaping and MIME `text/csv;charset=utf-8`. ExcelJS creates one worksheet named from the closed ReportType, a header row, plain scalar cells, frozen header and no formula/hyperlink/macro. Return `Uint8Array` and deterministic file names such as `rep-workload-20260801.xlsx` using an injected clock.

- [ ] **Step 5: Run writer tests and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/domain/ReportExportPolicy.test.ts test/features/reporting/services/ReportCsvWriter.test.ts test/features/reporting/services/ReportExcelWriter.test.ts`

Expected: PASS; ExcelJS reloads the generated workbook.

### Task 6: Implement Export Count/Limit Service And ViewModel

**Files:**
- Create: `src/features/reporting/services/ReportExportService.ts`
- Create: `src/features/reporting/viewmodels/useReportExportVM.ts`
- Test: `test/features/reporting/services/ReportExportService.test.ts`
- Test: `test/features/reporting/viewmodels/useReportExportVM.test.ts`

**Interfaces:**
- Consumes: dataset port, CSV/Excel writers, injected synchronous limit and permission callback.
- Produces: confirmation state and ready/limit/background result without duplicate requests.

- [ ] **Step 1: Write failing service tests**

```typescript
it("uses the same normalized query for count and load", async () => {
  await service.prepare(request, signal);
  await service.export(request, signal);
  expect(dataset.count.mock.calls[0][0].query).toBe(dataset.load.mock.calls[0][0].query);
});

it("does not load or write above the synchronous limit", async () => {
  dataset.count.mockResolvedValue(501);
  await expect(service.prepare(request)).resolves.toEqual({
    kind: "narrow-filter-required", rowCount: 501, maximumSynchronousRows: 500,
  });
  expect(dataset.load).not.toHaveBeenCalled();
  expect(writer.write).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run focused tests and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/services/ReportExportService.test.ts test/features/reporting/viewmodels/useReportExportVM.test.ts`

Expected: FAIL because export service/hook do not exist.

- [ ] **Step 3: Implement the service state contract**

```typescript
export type ReportExportPreparation =
  | { readonly kind: "confirm"; readonly rowCount: number; readonly request: IReportExportRequest }
  | { readonly kind: "narrow-filter-required"; readonly rowCount: number;
      readonly maximumSynchronousRows: number };

export type ReportExportResult =
  | { readonly kind: "ready"; readonly rowCount: number; readonly artifact: IReportExportArtifact }
  | { readonly kind: "narrow-filter-required"; readonly rowCount: number;
      readonly maximumSynchronousRows: number };
```

Resolve `report.export` through an injected `assertExportAllowed()` before count. Normalize the query once and retain that same object in the prepared request. `export()` refuses a request that was not prepared by this service instance or whose count/identity changed.

The constructor accepts `maximumSynchronousRows: number | undefined`. When it
is undefined, `prepare()` throws `REPORT_EXPORT_LIMIT_UNAVAILABLE` after
authorization and before dataset count. When defined, it must be a positive
integer. This lets production deny safely until BA supplies the configured
limit without inventing a number.

- [ ] **Step 4: Implement stale-safe ViewModel**

States: `idle`, `counting`, `confirm`, `exporting`, `ready`, `limit`, `error`. Confirm is idempotent while exporting; cancel closes without loading data; filter/query change aborts and returns to idle. The hook emits the artifact through an injected `onArtifact(artifact)` callback.

- [ ] **Step 5: Run focused tests and confirm GREEN**

Run: `npm test -- --runInBand test/features/reporting/services/ReportExportService.test.ts test/features/reporting/viewmodels/useReportExportVM.test.ts`

Expected: PASS, including denial-before-count, count failure, cancel, double confirm and stale request.

### Task 7: Build Phase 3 UI And Service Factory

**Files:**
- Create: `src/features/reporting/components/phase3/ReportPhase3Actions.tsx`
- Create: `src/features/reporting/components/phase3/ReportExportAction.tsx`
- Create: `src/features/reporting/components/phase3/ReportExportConfirmDialog.tsx`
- Create: `src/features/reporting/components/phase3/ReportPhase3.module.scss`
- Generate: `src/features/reporting/components/phase3/ReportPhase3.module.scss.ts`
- Create: `src/features/reporting/services/createReportPhase3Services.ts`
- Test: `test/features/reporting/components/ReportPhase3Actions.test.ts`
- Test: `test/features/reporting/components/ReportExportConfirmDialog.test.ts`
- Test: `test/features/reporting/services/createReportPhase3Services.test.ts`

**Interfaces:**
- Consumes: Lane B services, applied query/options/access, dataset port and download callback.
- Produces: `ReportPhase3Actions` and `createReportPhase3Services()` for the integration owner.

- [ ] **Step 1: Write failing UI/factory tests**

```typescript
it("shows row count, scope reminder, Cancel and Export", () => {
  const renderer = create(React.createElement(ReportExportConfirmDialog, props));
  expect(textContent(renderer)).toContain("125 dòng");
  expect(textContent(renderer)).toContain("phạm vi dữ liệu hiện tại");
  expect(buttonTexts(renderer)).toEqual(expect.arrayContaining(["Hủy", "Xuất"]));
});
```

- [ ] **Step 2: Run focused tests and confirm RED**

Run: `npm test -- --runInBand test/features/reporting/components/ReportPhase3Actions.test.ts test/features/reporting/components/ReportExportConfirmDialog.test.ts test/features/reporting/services/createReportPhase3Services.test.ts`

Expected: FAIL because UI/factory modules do not exist.

- [ ] **Step 3: Implement service factory**

```typescript
export interface IReportPhase3Services {
  readonly savedViews: ReportSavedViewService;
  readonly export: ReportExportService;
}
```

The factory receives `WebPartContext`, existing query/filter option services, dataset port, `assertExportAllowed`, injected maximum rows, and clock. It creates one `SharePointReportSavedViewRepository`, CSV writer and Excel writer.

- [ ] **Step 4: Implement accessible responsive UI**

Use Fluent UI v8 `Dialog`, `Dropdown`, `TextField`, `MessageBar`, `DefaultButton`, `PrimaryButton`. Show only CSV/Excel. Stack form/dialog actions on mobile. Keep form values after transient failure. No raw scope clause or SharePoint name appears in copy.

- [ ] **Step 5: Generate SCSS types and run focused tests**

Run: `npx gulp build`

Expected: SCSS typings generated; compilation succeeds.

Run: `npm test -- --runInBand test/features/reporting/components/ReportPhase3Actions.test.ts test/features/reporting/components/ReportExportConfirmDialog.test.ts test/features/reporting/services/createReportPhase3Services.test.ts`

Expected: PASS.

### Task 8: Lane B Verification Gate

**Files:**
- Verify: all Lane B files and tests.
- Verify: `docs/superpowers/specs/2026-07-30-rep-phase-3-saved-view-export-design.md`.

- [ ] **Step 1: Run all Lane B/reporting tests**

Run: `npm test -- --runInBand test/features/reporting`

Expected: PASS.

- [ ] **Step 2: Run production build**

Run: `npm run build`

Expected: exit code `0`.

- [ ] **Step 3: Verify persistence and query safety**

Run: `rg -n "scope|principal|nextLink|OData" src/features/reporting/services/ReportSavedViewSerializer.ts`

Expected: only explicit rejection/validation code; no serialized payload field.

Run: `rg -n "getAllItems| top: 5000| ne |\$top=5000" src/features/reporting/repositories/SharePointReportSavedViewRepository.ts`

Expected: no matches.

- [ ] **Step 4: Verify shared-file isolation**

Run: `git diff --name-only -- src/features/reporting/pages/ReportDashboardPage.tsx src/features/reporting/pages/ReportDashboardPage.module.scss src/features/reporting/pages/ReportDashboardPage.module.scss.ts src/features/reporting/viewmodels/useReportDashboardVM.ts src/features/reporting/index.ts`

Expected: no Lane B diff.

- [ ] **Step 5: Record the lane handoff**

Report the factory/component entry points, the dataset-port contract, exact test/build evidence, and disabled permission/PDF/background branches. Leave changes unstaged.
