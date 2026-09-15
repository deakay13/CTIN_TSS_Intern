# Project Import Audit Artifacts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bắt buộc lưu bằng chứng kiểm toán trước mọi ghi dữ liệu nhập dự án, lưu kết quả theo từng dòng sau nhập và hiển thị trạng thái audit theo quyền trong Phase 1 chỉ dùng SPFx + SharePoint Online.

**Architecture:** Giữ luồng `Page/Component → ViewModel → Service → Repository`. `ProjectImportExecutionService` điều phối prepare → business import → finalize; `ProjectImportAuditService` tạo artifact/checksum và kiểm soát trạng thái; `SharePointProjectImportAuditRepository` là ranh giới duy nhất biết REST URL/internal field. Lịch sử v1 tiếp tục đọc attachment cũ, còn batch v2 đọc metadata và mở thư mục artifact trong library riêng.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, SharePoint REST qua `SPHttpClient`, Web Crypto SHA-256, Jest/ts-jest.

**Spec:** `docs/superpowers/specs/2026-09-14-project-import-audit-artifacts-design.md`

## Global Constraints

- Không thêm Azure Function, Power Automate, queue, worker nền hoặc dependency npm mới.
- Prepare audit lỗi thì không gọi repository ghi Customer, Vendor, PO, Device hoặc Project.
- Sau khi business import bắt đầu, lỗi trình duyệt/mạng có thể để lại dữ liệu đã ghi nhưng audit cuối chưa hoàn tất; người dùng đã chấp nhận rủi ro này ngày 2026-09-14.
- Artifact v2 luôn dùng `overwrite=false`; ứng dụng không cung cấp sửa, đổi tên hoặc xóa artifact.
- `mdm.import.audit.read` chỉ kiểm soát UI. Do SPFx chạy bằng danh tính người dùng và SharePoint gắn `Add Items` với `View Items`, Phase 1 không chặn tuyệt đối importer đọc URL trực tiếp.
- `src/core/**` chỉ đọc; giữ SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8 và toolchain/lockfile hiện tại.
- `TSS_IMPORT_AUDIT_LIBRARY_TITLE` phải có trong `.env` và `.env.staging`; không sửa tay `src/config/EnvConfig.ts`.
- Nhãn UI mới dùng tiếng Việt; trạng thái có text và icon, không chỉ màu; action không dùng style pastel của badge.
- UI có checkpoint mobile `<= 768px`, tablet `769–1024px`, desktop `>= 1025px`.
- Không log record, bytes file, manifest, token hoặc cookie; log kỹ thuật chỉ gồm batch code, phase và lỗi đã làm sạch.
- Bảo toàn thay đổi sẵn có: `.env` đang đổi `HRM_TARGET_SITE_URL`; trang nhập đang có mobile actions/main-card; lịch sử đang có empty-state card; concurrency mặc định của `ProjectDataImportService` đang là `3` và có test đi kèm.
- Không chạy `git add`, `git commit`, `git push` hoặc thao tác Git làm đổi trạng thái; mỗi task chỉ kiểm tra diff và để thay đổi trong worktree.

---

## File Structure

### Create

- `.docs/knowledge/sharepoint/MDM/import/migrate-project-import-audit-v2.js`: migration additive/dry-run cho library, batch fields và status v2.
- `.docs/knowledge/sharepoint/MDM/import/manual-create-project-import-audit-v2.md`: hướng dẫn provision quyền, versioning, retention và staging rollout.
- `test/docs/sharepoint/mdm/ProjectImportAuditSchemaMigration.test.ts`: contract/dry-run/apply tests cho migration.
- `src/features/supportImport/models/IProjectDataImportResult.ts`: result/failure/conflict/outcome contract độc lập khỏi Service/Repository implementation.
- `src/features/supportImport/models/IProjectImportAudit.ts`: model artifact, batch handle, progress và execution result.
- `src/features/supportImport/repositories/IProjectImportAuditRepository.ts`: persistence port cho batch/folder/artifact bytes.
- `src/features/supportImport/repositories/SharePointProjectImportAuditRepository.ts`: SharePoint REST, chunk upload tuần tự và retry.
- `src/features/supportImport/services/ProjectImportAuditHash.ts`: SHA-256 trên đúng bytes upload.
- `src/features/supportImport/services/ProjectImportAuditSerializer.ts`: stable JSON/CSV artifact v2 và validation.
- `src/features/supportImport/services/ProjectImportAuditPolicy.ts`: batch-code, path/file sanitization và state transition.
- `src/features/supportImport/services/ProjectImportAuditService.ts`: prepare/finalize/interrupt audit workflow.
- `src/features/supportImport/services/ProjectImportExecutionService.ts`: prepare-before-write orchestration boundary.
- Unit tests tương ứng dưới `test/features/supportImport/services/` và `test/features/supportImport/repositories/`.

### Modify

- `.env`, `.env.staging`, `test/__mocks__/envConfig.ts`, `test/config/envParity.test.ts`.
- `src/features/supportCatalog/constants/index.ts`, mock permission repository, permission audit scripts/tests.
- `src/features/supportImport/services/ProjectDataImportService.ts` và direct result fixtures.
- `src/features/supportImport/models/IProjectDataImportDependencies.ts`, `IProjectImportHistory.ts`, `IImportBatchLog.ts`.
- `src/features/supportImport/repositories/ProjectImportHistoryRepository.ts` và history/execution ViewModels/services.
- `src/webparts/tss/composition/modules/createProjectDataImportDependencies.ts`, `mdmModule.tsx`.
- `src/features/supportCatalog/viewmodels/useMdmNavigationVM.ts`.
- `ProjectDataImportPage`, `ProjectImportProgressModal`, `ProjectImportHistory` và SCSS/tests liên quan.

### Retain as legacy compatibility

- `ImportBatchLogRepository.ts` và `ProjectImportSnapshot.ts` không bị xóa. Production v2 không gọi writer attachment cũ; parser v1 tiếp tục phục vụ lịch sử legacy.

---

### Task 1: Provision storage, environment config, and permission catalog

**Files:**
- Create: `.docs/knowledge/sharepoint/MDM/import/migrate-project-import-audit-v2.js`
- Create: `.docs/knowledge/sharepoint/MDM/import/manual-create-project-import-audit-v2.md`
- Test: `test/docs/sharepoint/mdm/ProjectImportAuditSchemaMigration.test.ts`
- Modify: `.env`, `.env.staging`, `test/__mocks__/envConfig.ts`, `test/config/envParity.test.ts`
- Modify: `src/features/supportCatalog/constants/index.ts`
- Modify: `src/features/supportAccess/repositories/mock/MockPermissionActionRepository.ts`
- Modify: `.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js`
- Modify: `test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts`, `test/docs/sharepoint/TssPermissionAudit.test.ts`

**Interfaces:**
- Consumes: verified existing internal fields in `TSS_ImportBatches` from the full SharePoint schema JSON.
- Produces: `ENV_TSS_IMPORT_AUDIT_LIBRARY_TITLE`, `MDM_IMPORT_AUDIT_READ`, library `TSS_ImportAuditArtifacts`, four optional v2 fields and four new statuses.

- [ ] **Step 1: Write failing migration/config/permission contract tests**

```ts
expect(migration.APPLY_CONFIRMATION).toBe("APPLY_20260914_PROJECT_IMPORT_AUDIT_V2");
expect(migration.LIBRARY_TITLE).toBe("TSS_ImportAuditArtifacts");
expect(migration.IMPORT_BATCH_STATUSES).toEqual([
  "Completed", "PartiallyFailed", "Failed", "Preparing", "Ready", "Running", "Interrupted",
]);
expect(migration.BATCH_FIELDS.map((field: { internalName: string }) => field.internalName)).toEqual([
  "AuditVersion", "AuditFolderUrl", "PreparedManifestHash", "ResultManifestHash",
]);
expect(MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_AUDIT_READ).toBe("mdm.import.audit.read");
```

- [ ] **Step 2: Run tests and verify the expected initial failure**

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/mdm/ProjectImportAuditSchemaMigration.test.ts test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts test/docs/sharepoint/TssPermissionAudit.test.ts test/config/envParity.test.ts --runInBand
```

Expected: FAIL because the migration, env key and permission code do not exist.

- [ ] **Step 3: Add synchronized non-secret environment configuration**

Add to the MDM/import block in both environment files:

```dotenv
TSS_IMPORT_AUDIT_LIBRARY_TITLE=TSS_ImportAuditArtifacts
```

Add to the Jest env mock:

```ts
export const ENV_TSS_IMPORT_AUDIT_LIBRARY_TITLE = "TSS_ImportAuditArtifacts";
```

Preserve the current `.env` HRM URL edit. Do not hand-edit generated `src/config/EnvConfig.ts`.

Run the existing generator through the build rig after editing the env files:

```powershell
.\node_modules\.bin\gulp build --no-color
```

Expected: the pre-build task regenerates `src/config/EnvConfig.ts` with `ENV_TSS_IMPORT_AUDIT_LIBRARY_TITLE`; treat that file only as generated output.

- [ ] **Step 4: Implement the guarded additive migration contract**

```js
const MIGRATION_ID = "20260914-project-import-audit-v2";
const APPLY_CONFIRMATION = "APPLY_20260914_PROJECT_IMPORT_AUDIT_V2";
const LIST_TITLE = "TSS_ImportBatches";
const LIBRARY_TITLE = "TSS_ImportAuditArtifacts";
const IMPORT_BATCH_STATUSES = Object.freeze([
  "Completed", "PartiallyFailed", "Failed", "Preparing", "Ready", "Running", "Interrupted",
]);
const BATCH_FIELDS = Object.freeze([
  { internalName: "AuditVersion", type: "Number" },
  { internalName: "AuditFolderUrl", type: "Text", maxLength: 512 },
  { internalName: "PreparedManifestHash", type: "Text", maxLength: 64 },
  { internalName: "ResultManifestHash", type: "Text", maxLength: 64 },
]);
```

Dry-run reports conflicts without writes. Apply requires the exact confirmation, creates only missing resources, enables library versioning, extends `Status` without dropping old choices, then verifies exact internal name/type. It never deletes, renames, recreates or coerces an incompatible existing resource.

- [ ] **Step 5: Add permission catalog and deployment instructions**

```ts
MDM_IMPORT_AUDIT_READ: "mdm.import.audit.read",
```

Add the mock action and permission-audit expectation. The manual guide must require: staging first; importer Add/View without Edit/Delete where possible; auditor Read plus `mdm.import.audit.read`; no external sharing; versioning; Purview retention outside SPFx; explicit acknowledgment of the Phase 1 direct-URL limitation; dry-run/verify before production.

- [ ] **Step 6: Re-run focused tests and inspect whitespace/scope**

Run Step 2, then:

```powershell
git diff --check -- .env .env.staging test/__mocks__/envConfig.ts test/config/envParity.test.ts src/features/supportCatalog/constants/index.ts src/features/supportAccess/repositories/mock/MockPermissionActionRepository.ts .docs/knowledge/sharepoint/MDM/import .docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js test/docs/sharepoint
```

Expected: PASS and no pre-existing `.env` edit is lost.

---

### Task 2: Define deterministic artifacts, byte hashing, and state policy

**Files:**
- Create: `src/features/supportImport/models/IProjectDataImportResult.ts`
- Create: `src/features/supportImport/models/IProjectImportAudit.ts`
- Create: `src/features/supportImport/services/ProjectImportAuditHash.ts`
- Create: `src/features/supportImport/services/ProjectImportAuditSerializer.ts`
- Create: `src/features/supportImport/services/ProjectImportAuditPolicy.ts`
- Test: `test/features/supportImport/services/ProjectImportAuditHash.test.ts`
- Test: `test/features/supportImport/services/ProjectImportAuditSerializer.test.ts`
- Test: `test/features/supportImport/services/ProjectImportAuditPolicy.test.ts`

**Interfaces:**
- Consumes: parsed records, column mapping, import plan, import result and current user.
- Produces: standalone import result/conflict/outcome contracts, versioned artifact types, `sha256Hex`, four serializers, batch/path helpers and transition guard.

- [ ] **Step 1: Write failing stable-byte, hash, validation, and transition tests**

```ts
const first = {
  version: 1, batchCode: "IMP-20260914-010203-a1b2c3d4", fileName: "input.xlsx",
  preparedAt: "2026-09-14T01:02:03.000Z", importer: { email: "audit@example.com", displayName: "Kiểm toán" },
  parserVersion: "project-data-parser-v1", columnMapping: [], records: [], comparisonRows: [],
  eligibleSourceRows: [], heldRows: [],
} as IProjectImportPreparedPlanV1;
const sameValueDifferentKeyOrder = {
  heldRows: [], eligibleSourceRows: [], comparisonRows: [], records: [], columnMapping: [],
  parserVersion: "project-data-parser-v1", importer: { displayName: "Kiểm toán", email: "audit@example.com" },
  preparedAt: "2026-09-14T01:02:03.000Z", fileName: "input.xlsx",
  batchCode: "IMP-20260914-010203-a1b2c3d4", version: 1,
} as IProjectImportPreparedPlanV1;
expect(Array.from(serializePreparedPlanV1(first)))
  .toEqual(Array.from(serializePreparedPlanV1(sameValueDifferentKeyOrder)));
expect(await sha256Hex(new TextEncoder().encode("abc")))
  .toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
expect(() => assertProjectImportAuditTransition("Completed", "Running")).toThrow("trạng thái audit");
expect(() => validateArtifactPath("../result-v1.json")).toThrow("đường dẫn artifact");
```

- [ ] **Step 2: Run tests and verify missing-module failures**

```powershell
.\node_modules\.bin\jest test/features/supportImport/services/ProjectImportAuditHash.test.ts test/features/supportImport/services/ProjectImportAuditSerializer.test.ts test/features/supportImport/services/ProjectImportAuditPolicy.test.ts --runInBand
```

Expected: FAIL because the new modules are absent.

- [ ] **Step 3: Add explicit versioned contracts**

```ts
export interface IProjectImportConflict {
  entity: string;
  field: string;
  existingValue: string;
  importValue: string;
}

export interface IProjectDataImportFailure {
  sourceRow: number;
  message: string;
}

export interface IProjectDataImportRowOutcome {
  sourceRow: number;
  status: "imported" | "skipped" | "failed";
  messages: readonly string[];
  conflicts: readonly IProjectImportConflict[];
}

export interface IProjectDataImportResult {
  importedRows: number;
  failedRows: readonly IProjectDataImportFailure[];
  conflicts: readonly (IProjectImportConflict & { sourceRow: number })[];
  skippedRows: number;
  outcomes: readonly IProjectDataImportRowOutcome[];
}

export type ProjectImportAuditBatchStatus =
  | "Preparing" | "Ready" | "Running" | "Completed" | "PartiallyFailed" | "Interrupted" | "Failed";

export interface IProjectImportAuditHandle {
  batchId: number;
  batchCode: string;
  folderUrl: string;
  preparedManifestHash: string;
  startedAt: string;
}

export interface IProjectImportAuditProgressEvent {
  phase: "audit_prepare" | "business_import" | "audit_finalize";
  message: string;
  percent: number;
}

export interface IProjectImportAuditPrepareInput {
  sourceFile: File;
  records: readonly IParsedProjectRecord[];
  columnMapping: readonly IColumnMapping[];
  plan: IProjectImportPlan;
  currentUser?: { email: string; displayName?: string };
}

export interface IProjectImportExecutionInput {
  audit: IProjectImportAuditPrepareInput;
  onProgress?: (event: IProjectImportAuditProgressEvent) => void;
}

export type IProjectImportExecutionResult =
  | { kind: "completed"; batchCode: string; result: IProjectDataImportResult }
  | { kind: "interrupted"; batchCode: string; message: string; result?: IProjectDataImportResult };
```

`IProjectImportAudit.ts` imports `IProjectDataImportResult` from `IProjectDataImportResult.ts`; it must not redefine result/outcome/conflict types. Plan/result/manifest interfaces use literal `version: 1`. Every manifest entry has relative path, MIME type, byte length and lowercase 64-character SHA-256. Result manifest carries `preparedManifestHash` and no self-hash.

- [ ] **Step 4: Implement stable serialization and exact-byte hashing**

```ts
export function utf8Bytes(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
```

Serializer recursively sorts object keys, retains array order, rejects unsupported/non-finite values and returns UTF-8 bytes. `plan-v1.json` contains batch/user/parser version, mappings, normalized records, comparisons, eligible source rows and held rows. `result-v1.json` contains every row outcome, counters and timestamps. Reuse `buildImportBatchIssuesCsv` for optional CSV bytes.

- [ ] **Step 5: Implement batch code, file/path sanitizer, and transition table**

`createProjectImportBatchCode(now, guid)` returns `IMP-yyyyMMdd-HHmmss-<first-8-guid-hex>` after validating both inputs. File sanitizer strips path segments, replaces SharePoint-invalid/control characters, trims trailing dot/space, preserves extension, caps length and rejects an empty result. Allow only `Preparing→Ready|Failed`, `Ready→Running|Failed`, `Running→Completed|PartiallyFailed|Interrupted`; reject terminal-to-any transition. Artifact paths must start with fixed `source/`, `prepared/` or `result/` roots.

- [ ] **Step 6: Run focused tests and TypeScript**

Run Step 2 and:

```powershell
npx tsc --noEmit --pretty false
```

Expected: focused tests PASS and no attributable type error.

---

### Task 3: Produce one mandatory outcome for every eligible row

**Files:**
- Modify: `src/features/supportImport/services/ProjectDataImportService.ts`
- Modify: `src/features/supportImport/repositories/ProjectDataImportRepository.ts`
- Modify: `test/features/supportImport/services/ProjectDataImportService.test.ts`
- Modify: `test/features/supportImport/services/ProjectSupplierConflict.test.ts`
- Modify: direct result fixtures found by `rg -n "IProjectDataImportResult|importedRows:|failedRows:" src/features/supportImport test/features/supportImport src/webparts/tss/composition`

**Interfaces:**
- Consumes: model-level result/conflict/outcome contracts from Task 2 and existing `importData(records, onProgress, concurrency)`.
- Produces: one outcome per eligible row; Service/Repository import model contracts rather than defining them.

- [ ] **Step 1: Add failing row-completeness and log-redaction tests**

```ts
const result = await service.importData([newDeviceRow, existingDeviceRow, failingRow], jest.fn(), 1);
expect(result.outcomes.map(row => [row.sourceRow, row.status])).toEqual([
  [newDeviceRow.sourceRow, "imported"],
  [existingDeviceRow.sourceRow, "skipped"],
  [failingRow.sourceRow, "failed"],
]);
expect(new Set(result.outcomes.map(row => row.sourceRow)).size).toBe(3);
expect(result.outcomes).toHaveLength(3);
expect(consoleInfo.mock.calls.flat().join(" ")).not.toContain(newDeviceRow.customer);
expect(consoleError.mock.calls.flat().join(" ")).not.toContain(JSON.stringify(failingRow));
```

- [ ] **Step 2: Run the focused service tests and verify failure**

```powershell
.\node_modules\.bin\jest test/features/supportImport/services/ProjectDataImportService.test.ts test/features/supportImport/services/ProjectSupplierConflict.test.ts --runInBand
```

Expected: FAIL because `outcomes` is absent and current logs include `record`.

- [ ] **Step 3: Extend the result and accumulate each source row exactly once**

```ts
import type {
  IProjectDataImportFailure,
  IProjectDataImportResult,
  IProjectDataImportRowOutcome,
  IProjectImportConflict,
} from "../models/IProjectDataImportResult";
```

Move the existing conflict interface out of `ProjectDataImportRepository.ts` into the new model and update all direct imports found by GitNexus/`rg`. This is an intentional medium-impact contract move; do not add a duplicate compatibility type.

Resolution failure records `failed` by `sourceRow`. Successful project-group write records `imported` for new-device/project-only rows and `skipped` for existing-device rows, with only conflicts matching that source row. Failed group write records `failed` for every row in the group. Sort outcomes by source row and assert their unique source-row set exactly equals `rowsToImport`; a broken invariant throws before audit finalize.

- [ ] **Step 4: Remove record content from technical logs without changing behavior**

```ts
this.logInfo({ sourceRow, stage, status: "started" });
this.logError({ sourceRow, stage, errorType: error instanceof Error ? error.name : "UnknownError" });
```

Keep `DEFAULT_IMPORT_CONCURRENCY = 3`, the two-phase row/project-group algorithm and all SharePoint write semantics unchanged.

- [ ] **Step 5: Update all direct fixtures and re-run tests/types**

Use `outcomes: []` only for zero eligible rows; otherwise include one outcome per fixture row. Run Step 2 and `npx tsc --noEmit --pretty false`. Expected: PASS and no direct result consumer lacks `outcomes`.

---

### Task 4: Persist immutable files with small/chunked upload and bounded retry

**Files:**
- Create: `src/features/supportImport/repositories/IProjectImportAuditRepository.ts`
- Create: `src/features/supportImport/repositories/SharePointProjectImportAuditRepository.ts`
- Test: `test/features/supportImport/repositories/SharePointProjectImportAuditRepository.test.ts`

**Interfaces:**
- Consumes: `SPHttpClient`, site URL, configured library title, batch metadata and `Uint8Array` bytes.
- Produces: `createBatchItem`, `createBatchFolders`, `uploadArtifact`, `updateBatch`; repository makes no workflow/state decision.

- [ ] **Step 1: Write failing REST-boundary tests**

```ts
const folderUrl = "/sites/TestSite/TSS_ImportAuditArtifacts/IMP-20260914-010203-a1b2c3d4/prepared";
const smallBytes = new Uint8Array([1, 2, 3]);
await repository.uploadArtifact({ folderUrl, fileName: "plan-v1.json", bytes: smallBytes, mimeType: "application/json" });
expect(post.mock.calls[0][0]).toContain("overwrite=false");

const bytesOver10MiB = new Uint8Array(10 * 1024 * 1024 + 1);
await repository.uploadArtifact({ folderUrl, fileName: "large.bin", bytes: bytesOver10MiB, mimeType: "application/octet-stream" });
const requestNames = post.mock.calls.map(([url]: [string]) =>
  url.includes("StartUpload") ? "StartUpload" :
  url.includes("ContinueUpload") ? "ContinueUpload" :
  url.includes("FinishUpload") ? "FinishUpload" :
  url.includes("Files/add") ? "create-empty" : "verify",
);
expect(requestNames).toEqual([
  "create-empty", "StartUpload", "ContinueUpload", "FinishUpload", "verify",
]);
expect(maxConcurrentChunkRequests).toBe(1);
```

Cover exact offsets, one upload GUID across retry, at most two retries for timeout/network/429/503, `Retry-After`, immediate failure for 400/401/403/404, malformed JSON, length mismatch and path traversal.

- [ ] **Step 2: Run the test and verify missing implementation failure**

```powershell
.\node_modules\.bin\jest test/features/supportImport/repositories/SharePointProjectImportAuditRepository.test.ts --runInBand
```

Expected: FAIL because the repository does not exist.

- [ ] **Step 3: Define the narrow persistence port**

```ts
export interface IProjectImportAuditRepository {
  createBatchItem(input: IProjectImportAuditBatchCreate): Promise<number>;
  createBatchFolders(batchCode: string): Promise<string>;
  uploadArtifact(input: IProjectImportArtifactUpload): Promise<IProjectImportStoredArtifact>;
  updateBatch(batchId: number, update: IProjectImportAuditBatchUpdate): Promise<void>;
}

export interface IProjectImportArtifactUpload {
  folderUrl: string;
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}
```

`IProjectImportAuditBatchUpdate` exposes only verified internal fields: `Status`, `AuditVersion`, `AuditFolderUrl`, `PreparedManifestHash`, `ResultManifestHash`, counters and `ErrorSummary`.

- [ ] **Step 4: Implement validated SharePoint URLs and simple upload**

Normalize `siteUrl` once; reject library/folder/file outside the configured root; escape OData literals; use `overwrite=false`. Every non-2xx response throws an error containing only batch/artifact/phase/status plus a sanitized response summary.

- [ ] **Step 5: Implement sequential chunk upload and retry**

```ts
const SIMPLE_UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
const UPLOAD_CHUNK_BYTES = 10 * 1024 * 1024;
const MAX_TRANSIENT_RETRIES = 2;
const TRANSIENT_STATUSES = new Set([429, 503]);
```

For larger files, create an empty target with `overwrite=false`, then call `StartUpload`, zero or more `ContinueUpload`, and `FinishUpload` sequentially with one upload GUID. Retry the same request/chunk and offset only. After upload, GET metadata and require `Length === bytes.byteLength`.

- [ ] **Step 6: Run tests and inspect the security boundary**

Run Step 2. Verify that `..`, `%2f`, `%5c`, absolute URL, quote injection and sibling-library paths are rejected, and logs never contain bytes/body. Expected: all repository tests PASS.

---

### Task 5: Enforce prepare-before-write with audit and execution services

**Files:**
- Create: `src/features/supportImport/services/ProjectImportAuditService.ts`
- Create: `src/features/supportImport/services/ProjectImportExecutionService.ts`
- Test: `test/features/supportImport/services/ProjectImportAuditService.test.ts`
- Test: `test/features/supportImport/services/ProjectImportExecutionService.test.ts`

**Interfaces:**
- Consumes: serializer/hash/policy, audit repository port and business importer with row outcomes.
- Produces: `prepare`, `markRunning`, `finalize`, `interrupt` and one `execute` orchestration entry point.

- [ ] **Step 1: Write failing orchestration/order tests**

```ts
const input = {
  audit: {
    sourceFile: new File(["source"], "input.xlsx"), records: [], columnMapping: [],
    plan: { eligibleRecords: [], heldRows: [], eligibleProjectCount: 0, heldProjectCount: 0, comparisonRows: [] },
  },
  onProgress: jest.fn(),
} as IProjectImportExecutionInput;
await expect(execution.execute(input)).rejects.toThrow(ProjectImportPrepareError);
expect(importData).not.toHaveBeenCalled();
expect(calls).toEqual(["create-batch", "create-folders", "upload-source", "mark-failed"]);

calls.length = 0;
await successfulExecution.execute(input);
expect(calls).toEqual([
  "prepare-source", "prepare-plan", "prepare-manifest", "mark-ready",
  "mark-running", "business-import",
  "finalize-result", "finalize-issues", "finalize-manifest", "mark-completed",
]);
```

Add finalize-failure and thrown-import cases requiring `Interrupted`, no rollback claim and retained batch code/prepared handle.

- [ ] **Step 2: Run new service tests and verify missing-module failure**

```powershell
.\node_modules\.bin\jest test/features/supportImport/services/ProjectImportAuditService.test.ts test/features/supportImport/services/ProjectImportExecutionService.test.ts --runInBand
```

Expected: FAIL because the services do not exist.

- [ ] **Step 3: Implement `ProjectImportAuditService.prepare`**

```ts
public async prepare(input: IProjectImportAuditPrepareInput): Promise<IProjectImportAuditHandle> {
  const batchCode = createProjectImportBatchCode(this.now(), this.guid());
  const batchId = await this.repository.createBatchItem(createPreparingBatch(input, batchCode));
  try {
    const folderUrl = await this.repository.createBatchFolders(batchCode);
    const prepared = await this.persistPreparedArtifacts(input, batchCode, folderUrl);
    await this.repository.updateBatch(batchId, {
      Status: "Ready", AuditVersion: 2, AuditFolderUrl: folderUrl,
      PreparedManifestHash: prepared.manifestHash,
    });
    return { batchId, batchCode, folderUrl, preparedManifestHash: prepared.manifestHash, startedAt: prepared.startedAt };
  } catch (error) {
    await this.tryMarkFailed(batchId, error);
    throw new ProjectImportPrepareError(batchCode, sanitizeAuditError(error));
  }
}
```

Read source with `new Uint8Array(await sourceFile.arrayBuffer())`; hash the exact bytes passed to `uploadArtifact`. Upload source, plan, then prepared manifest and verify returned byte counts before `Ready`.

- [ ] **Step 4: Implement finalize and interruption semantics**

`finalize(handle, result)` uploads result JSON, optional issues CSV, then result manifest; only afterward updates counters/hash and terminal `Completed` or `PartiallyFailed`. `interrupt(handle, error, partialResult?)` best-effort writes an interruption artifact/manifest when possible, then best-effort sets `Interrupted`. It never deletes prepared artifacts and never reports terminal success without a saved result manifest.

- [ ] **Step 5: Implement the single execution boundary**

```ts
public async execute(input: IProjectImportExecutionInput): Promise<IProjectImportExecutionResult> {
  const handle = await this.audit.prepare(input.audit);
  await this.audit.markRunning(handle);
  let result: IProjectDataImportResult;
  try {
    result = await this.importer.importData(
      input.audit.plan.eligibleRecords,
      mapBusinessProgress(input.onProgress),
    );
  } catch (error) {
    await this.audit.interrupt(handle, error);
    return { kind: "interrupted", batchCode: handle.batchCode, message: sanitizeAuditError(error) };
  }
  try {
    await this.audit.finalize(handle, result);
    return { kind: "completed", batchCode: handle.batchCode, result };
  } catch (error) {
    await this.audit.interrupt(handle, error, result);
    return { kind: "interrupted", batchCode: handle.batchCode, message: sanitizeAuditError(error), result };
  }
}
```

Do not catch `ProjectImportPrepareError` inside `execute`. `markRunning` converts a metadata failure to `ProjectImportPrepareError`, best-effort marks the batch `Failed`, and remains before `importData`. If business import returned a result but finalize failed, return `kind: "interrupted"` with that result so UI shows the business outcome plus warning.

- [ ] **Step 6: Verify every prepare failure has zero business writes**

Run Step 2. Add a table-driven test failing each prepare operation (`createBatchItem`, folder, source, plan, prepared manifest, Ready update, Running update) and assert `importData` has zero calls. Expected: all service tests PASS.

---

### Task 6: Integrate execution into composition and ViewModel

**Files:**
- Modify: `src/features/supportImport/models/IProjectDataImportDependencies.ts`
- Modify: `src/features/supportImport/models/IProjectImportHistory.ts`
- Modify: `src/features/supportImport/services/ProjectImportHistoryService.ts`
- Modify: `src/features/supportImport/viewmodels/useProjectDataImportVM.ts`
- Modify: `src/webparts/tss/composition/modules/createProjectDataImportDependencies.ts`
- Modify: `src/features/supportImport/index.ts`
- Test: `test/features/supportImport/viewmodels/useProjectDataImportVM.test.ts`
- Test: `test/features/supportImport/viewmodels/useProjectDataImportVM.guards.test.ts`
- Test: `test/features/supportImport/services/ProjectImportHistoryService.test.ts`
- Test: `test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx`

**Interfaces:**
- Consumes: `ProjectImportExecutionService.execute` and `ENV_TSS_IMPORT_AUDIT_LIBRARY_TITLE`.
- Produces: dependency contract with `executionService`, read-only `historyService`, safe-retry state for prepare errors and interruption warning.

- [ ] **Step 1: Rewrite ViewModel tests around one execution call**

```ts
const sourceFile = new File(["source"], "input.xlsx");
const records = [record(2)];
const columnMapping = [{ field: "projectCode", label: "Mã dự án", matchedHeader: "ProjectCode" }];
const plan = { eligibleRecords: records, heldRows: [], eligibleProjectCount: 1, heldProjectCount: 0, comparisonRows: [] };
const currentUser = { email: "audit@example.com", displayName: "Kiểm toán" };
const dependencies: IProjectDataImportDependencies = {
  executionService: { execute },
  deviceAuditService,
  previewService,
  historyService: { list, read },
};

await latest!.startImport();
expect(execute).toHaveBeenCalledWith(expect.objectContaining({
  audit: expect.objectContaining({ sourceFile, records, columnMapping, plan, currentUser }),
  onProgress: expect.any(Function),
}));
```

For `ProjectImportPrepareError`, assert the message says no data was imported, `isReady` and `canStartImport` become true, and the same preview can retry. For `kind: "interrupted"`, assert preview stays consumed and warning says business data may have been written. Preserve permission-revocation/unmount guards.

- [ ] **Step 2: Run focused tests and verify contract failures**

```powershell
.\node_modules\.bin\jest test/features/supportImport/viewmodels/useProjectDataImportVM.test.ts test/features/supportImport/viewmodels/useProjectDataImportVM.guards.test.ts test/features/supportImport/services/ProjectImportHistoryService.test.ts test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx --runInBand
```

Expected: FAIL because dependencies still expose `importService` and history `save`.

- [ ] **Step 3: Narrow dependency and legacy history contracts**

```ts
export interface IProjectDataImportDependencies {
  executionService: Pick<ProjectImportExecutionService, "execute">;
  deviceAuditService: Pick<ProjectDeviceAuditService, "audit" | "createCsv">;
  previewService: IProjectImportPreviewService;
  historyService: Pick<IProjectImportHistoryService, "list" | "read">;
}
```

Remove `save` from `IProjectImportHistoryService`. Make `ProjectImportHistoryService` delegate only `list/read`. Keep legacy files in the repository, but remove them from production composition.

- [ ] **Step 4: Replace ViewModel import-then-history-save with execution service**

`startImport` calls `executionService.execute` once and maps progress events to Vietnamese UI steps. Prepare failure shows:

```text
Không thể lưu bằng chứng kiểm toán nên chưa có dữ liệu nào được nhập. Mã lần nhập: <batch-code>.
```

Interruption shows:

```text
Lần nhập bị gián đoạn. Một phần dữ liệu có thể đã được ghi; bằng chứng nguồn và kế hoạch đã được lưu. Mã lần nhập: <batch-code>.
```

Remove the old claim “Kết quả nhập ở trên không thay đổi”. Keep `busy`, mounted and permission-revision guards.

- [ ] **Step 5: Wire composition without caching the business repository**

```ts
const auditRepository = new SharePointProjectImportAuditRepository(
  client, siteUrl, ENV_TSS_IMPORT_AUDIT_LIBRARY_TITLE,
);
const historyRepository = new ProjectImportHistoryRepository(
  client, siteUrl, ENV_TSS_IMPORT_AUDIT_LIBRARY_TITLE,
);
const auditService = new ProjectImportAuditService(auditRepository);
const executionService = new ProjectImportExecutionService(auditService, {
  importData: (records, onProgress) => new ProjectDataImportService(
    client, siteUrl, new ProjectDataImportRepository(client, siteUrl),
  ).importData(records, onProgress),
});
```

Return `executionService`; create history service from `historyRepository` only. Preserve the no-cache behavior and concurrency `3`.

- [ ] **Step 6: Re-run focused tests and TypeScript**

Run Step 2 and `npx tsc --noEmit --pretty false`. Expected: PASS, every fixture uses `executionService`, and production has no call to `ProjectImportHistoryService.save`.

---

### Task 7: Read and present v1/v2 history with correct route/tab permissions

**Files:**
- Modify: `src/features/supportImport/models/IImportBatchLog.ts`, `IProjectImportHistory.ts`
- Modify: `src/features/supportImport/repositories/ProjectImportHistoryRepository.ts`
- Modify: `src/features/supportImport/viewmodels/useProjectImportHistoryVM.ts`
- Modify: `src/features/supportImport/components/ProjectImportHistory.tsx`, `ProjectImportHistory.module.scss`
- Generated by Sass pipeline: `src/features/supportImport/components/ProjectImportHistory.module.scss.ts`
- Modify: `src/features/supportImport/components/ProjectImportProgressModal.tsx`
- Modify: `src/features/supportImport/pages/ProjectDataImportPage.tsx`
- Modify: `src/features/supportCatalog/viewmodels/useMdmNavigationVM.ts`
- Modify: `src/webparts/tss/composition/modules/mdmModule.tsx`
- Test: history repository/ViewModel/component/progress/page tests
- Test: `test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts`
- Test: `test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx`

**Interfaces:**
- Consumes: new batch fields/statuses and `access.can(MDM_IMPORT_EXECUTE|MDM_IMPORT_AUDIT_READ)`.
- Produces: audit-only/import-only/both route behavior, v1/v2 completeness state and artifact-folder action.

- [ ] **Step 1: Add failing history mapping tests**

```ts
const baseRow = {
  Id: 1, Title: "IMP-20260914-010203-a1b2c3d4", FileName: "input.xlsx",
  ImportedAt: "2026-09-14T01:02:03Z", ImportedByName: "Kiểm toán",
  ImportedByEmail: "audit@example.com", TotalRows: 1, NewRows: 1,
  SkippedRows: 0, FailedRows: 0, ConflictRows: 0,
};
const v1Row = {
  ...baseRow, Status: "Completed",
  AttachmentFiles: [{ FileName: "du-lieu-nhap-v1.json" }],
};
const v2Row = {
  ...baseRow, AuditVersion: 2, Status: "Running",
  AuditFolderUrl: "/sites/TestSite/TSS_ImportAuditArtifacts/IMP-20260914-010203-a1b2c3d4",
  PreparedManifestHash: "b".repeat(64), ResultManifestHash: "",
  AttachmentFiles: [],
};
get.mockResolvedValueOnce({ ok: true, json: async () => ({ value: [v1Row] }) });
expect((await repository.list()).items[0]).toMatchObject({
  auditVersion: 1, hasPreparedArtifacts: true, isAuditComplete: true,
});
get.mockResolvedValueOnce({ ok: true, json: async () => ({ value: [{ ...v2Row, Status: "Running", ResultManifestHash: "" }] }) });
expect((await repository.list()).items[0]).toMatchObject({
  auditVersion: 2, hasPreparedArtifacts: true, isAuditComplete: false, status: "Running",
});
get.mockResolvedValueOnce({ ok: true, json: async () => ({ value: [{ ...v2Row, Status: "Completed", ResultManifestHash: "a".repeat(64) }] }) });
expect((await repository.list()).items[0].artifactFolderUrl)
  .toContain("/TSS_ImportAuditArtifacts/");
```

Update the canonical `$select` test with `AuditVersion`, `AuditFolderUrl`, `PreparedManifestHash`, `ResultManifestHash`. Keep `$top=50`, strict nextLink validation and legacy attachment expansion.

- [ ] **Step 2: Add failing UI/RBAC tests for three grant shapes**

```ts
it.each([
  [["mdm.import.execute"], true, false],
  [["mdm.import.audit.read"], false, true],
  [["mdm.import.execute", "mdm.import.audit.read"], true, true],
])("renders only authorized tabs", (grants, showImport, showHistory) => {
  mockCanImport = (action: string) => grants.includes(action);
  const renderer = create(<ProjectDataImportPage dependencies={dummyDependencies} />);
  const output = JSON.stringify(renderer.toJSON());
  expect(output.includes("Nhập dữ liệu")).toBe(showImport);
  expect(output.includes("Lịch sử nhập")).toBe(showHistory);
});
```

Also test route allow-any behavior, no unauthorized history load, Vietnamese text+icon for all new statuses, and artifact action only with audit permission plus valid v2 folder URL.

- [ ] **Step 3: Run focused history/page/navigation tests and verify failure**

```powershell
.\node_modules\.bin\jest test/features/supportImport/repositories/ProjectImportHistoryRepository.test.ts test/features/supportImport/viewmodels/useProjectImportHistoryVM.test.ts test/features/supportImport/components/ProjectImportHistory.test.tsx test/features/supportImport/components/ProjectImportProgressModal.test.tsx test/features/supportImport/pages/ProjectDataImportPage.test.tsx test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx --runInBand
```

Expected: FAIL because v2 fields/statuses and audit-read gating are absent.

- [ ] **Step 4: Extend history mapping while preserving v1**

```ts
export interface IProjectImportHistoryEntry {
  id: number;
  code: string;
  fileName: string;
  importedAt: string;
  importedByName: string;
  importedByEmail: string;
  totalRows: number;
  newRows: number;
  skippedRows: number;
  failedRows: number;
  conflictRows: number;
  status: ProjectImportAuditBatchStatus;
  auditVersion: 1 | 2;
  hasPreparedArtifacts: boolean;
  isAuditComplete: boolean;
  artifactFolderUrl?: string;
}
```

Empty `AuditVersion` maps to v1 and derives flags from `du-lieu-nhap-v1.json`. Version 2 requires a valid configured-library server-relative folder, derives completeness from manifest hashes and never falls back to attachment. In-progress v2 statuses do not assume result artifacts.

- [ ] **Step 5: Implement allow-any route and tab-level gating**

Extend `MdmRouteGate` to accept `action: MdmPermissionActionCode | readonly MdmPermissionActionCode[]` and grant when any code is allowed. Map navigation/route entry to both import codes. Inside the page:

```ts
const canImport = access.can(MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE);
const canReadAudit = access.can(MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_AUDIT_READ);
```

Render import tab/actions only for `canImport`; history only for `canReadAudit`; select the first allowed tab. Mount history lazily only for an authorized user. Audit-only users receive no upload/import actions; import-only users never call `historyService.list`.

- [ ] **Step 6: Present audit progress/status/actions responsively**

Add execution steps “Lưu bằng chứng kiểm toán”, “Ghi dữ liệu nghiệp vụ”, “Hoàn tất bằng chứng kiểm toán” without changing current preview steps. Add labels/icons:

```ts
Preparing: "Đang lưu bằng chứng",
Ready: "Sẵn sàng nhập",
Running: "Đang nhập",
Interrupted: "Bị gián đoạn",
```

Use neutral copy “Lần nhập chưa có gói bằng chứng phiên bản mới.” Render “Mở thư mục bằng chứng” as an accessible outline/solid action, not a pastel badge. Preserve existing empty-state card and mobile-action registration.

- [ ] **Step 7: Verify mobile, tablet, desktop and focused tests**

Set widths `600`, `900`, `1280` in component tests and assert card/table/action placement plus visible status text. Run Step 3. Expected: PASS, no unauthorized data load and all UI labels remain Vietnamese.

---

### Task 8: Final integration, regression, and deployment readiness

**Files:**
- Modify only for verified failures attributable to Tasks 1–7.
- Verify: accepted spec and `.docs/knowledge/sharepoint/MDM/import/manual-create-project-import-audit-v2.md`.

**Interfaces:**
- Consumes: all completed task contracts.
- Produces: one verified Phase 1 implementation left unstaged with explicit residual risks and staging instructions.

- [ ] **Step 1: Run complete feature and permission-focused tests**

```powershell
.\node_modules\.bin\jest test/features/supportImport test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx test/docs/sharepoint/mdm/ProjectImportAuditSchemaMigration.test.ts test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts test/docs/sharepoint/TssPermissionAudit.test.ts test/config/envParity.test.ts --runInBand
```

Expected: PASS without renderer/open-handle failures attributable to this change.

- [ ] **Step 2: Run TypeScript and production build checks**

```powershell
npx tsc --noEmit --pretty false
npm run build
```

Expected: both exit 0. Confirm build-generated `src/config/EnvConfig.ts` contains `ENV_TSS_IMPORT_AUDIT_LIBRARY_TITLE`; do not edit it manually. Review generated SCSS TypeScript and preserve unrelated generated edits.

- [ ] **Step 3: Review against security and audit invariants**

Verify all eight points:

1. every prepare failure makes zero business repository calls;
2. every successful business result has exactly one outcome per eligible source row;
3. `Completed`/`PartiallyFailed` is impossible before result manifest persistence;
4. simple/chunk uploads use `overwrite=false` and validate uploaded length;
5. no artifact content or source record is logged;
6. v1 reads attachments and v2 never silently falls back;
7. audit-only/import-only/both users see only authorized UI/route access;
8. direct-URL read and post-write interruption limitations remain documented.

- [ ] **Step 4: Inspect final diff without changing Git state**

```powershell
git status --short
git diff --check
```

Compare every overlapping file with the baseline in Global Constraints. Do not stage or commit. Report changed files, checks actually run, Phase 1 limitations, and the staging migration confirmation string `APPLY_20260914_PROJECT_IMPORT_AUDIT_V2`.
