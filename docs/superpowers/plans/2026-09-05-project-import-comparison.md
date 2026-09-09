# Project Import Comparison Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Deliver live row comparison, source-date filtering, saved upload snapshots and two-upload history comparison.

**Architecture:** Pure comparison policies operate on domain records. Services orchestrate existing audit/import and dedicated history/preview repositories; webpart composition injects contracts. Components render ViewModel-provided comparison rows and never construct repositories.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, existing Jest and Gulp.

**Spec:** `docs/superpowers/specs/2026-09-05-project-import-comparison-design.md`

## Global Constraints

- src/core is read-only; reuse its table, controls, modal and pagination.
- All UI labels are Vietnamese; responsive checkpoints: <=768px, 769-1024px, >=1025px.
- Keep fill-empty writes; Updated Date never selects overwrites or excludes a new business key.
- No new dependencies, schema changes, lockfile/build configuration edits, live SharePoint writes or git mutations.
- Preserve pre-existing edits in configuration, sidebar, test/setupJest.js and the unrelated communication plan.
- No auto-repair/re-analysis of the already failed GitNexus index. Use attempted graph calls plus direct source verification; do not assert full graph coverage.
- Local Jest binary, focused paths, --runInBand for repository tests; no automatic commits.

## Task 1: Comparison policy and live preview

**Files:** models/IProjectImportComparison.ts; services/ProjectImportComparison.ts; services/ProjectImportPreviewService.ts; repositories/ProjectImportPreviewRepository.ts; services/ProjectDataParser.ts; services/ProjectUpdatedDate.ts; matching service/repository tests.

**Interfaces:** consume IParsedProjectRecord and IProjectDeviceAuditResult.devices; produce IProjectImportComparisonRow[] through buildProjectImportPreview(records, devices, projects) and compareProjectImportSnapshots(before, after). ProjectImportPreviewService.preview(records, audit) reads projects then calls the pure builder. Shared exact types are in models/IProjectImportComparison.ts.

- [x] Add tests for new serial with old date, existing serial/new project link, fill vs conflict, date-only historical changes, duplicate-key ambiguity, row reordering and absence.
```ts
expect(compareProjectImportSnapshots([record], [{ ...record, updatedDate: '2026-09-05' }])[0].status).toBe('date-only');
expect(buildProjectImportPreview([record], [], [project])[0].status).toBe('new');
```
- [x] Implement date helper normalizeProjectUpdatedDate(value): string and isValidProjectUpdatedDate(value): boolean; blank stays compatible. Integrate normalization/validation into parser without changing other fields.
- [x] Implement field comparison, including project membership (project code + device id), all upload fields for historical comparison, and explicit errors for ambiguous duplicate keys.
- [x] Implement bounded project reads selecting CustomerId/Id, CustomerId/CustomerCode and POId/Id, POId/POCode with expansions; DeviceId/Id with expand DeviceId, following verified schema. Map to domain names only.
- [x] Run focused policy/parser/repository tests and report results in .docs/tasks/import-project-data/implementation-v2/task-1-report.md.

## Task 2: Snapshot persistence and history access

**Files:** models/IProjectImportHistory.ts; repositories/ImportBatchLogRepository.ts; repositories/ProjectImportHistoryRepository.ts; services/ProjectImportHistoryService.ts; services/ProjectImportSnapshot.ts; matching repository/service tests.

**Interfaces:** IProjectImportHistoryService.list(nextLink?), read(id), save(input) as defined in shared model. logBatch accepts an array of attachments. Save version 1 snapshots with input records and result/error; list returns an opaque checked nextLink.

- [x] Test JSON roundtrip/validation, legacy 404, HTTP failures, attachment errors, pagination, invalid ids and unsafe continuation URLs.
```ts
await service.save({ fileName: 'input.xlsx', records: [record], currentUser: { email: 'tester@example.test' }, result });
expect(logBatch.mock.calls[0][1]).toEqual(expect.arrayContaining([expect.objectContaining({ fileName: 'du-lieu-nhap-v1.json' })]));
```
- [x] Extend logBatch to upload multiple attachments (JSON and optional existing issues CSV); missing created id with attachments must throw instead of reporting success. Preserve existing item fields and logs.
- [x] Implement bounded list reads and snapshot retrieval. Validate incoming JSON shape/version/records before returning. An absent snapshot returns null; malformed snapshot/permissions/network failures raise visible errors through the caller.
- [x] Implement save orchestration using a single capture time for log and snapshot; failures propagate to a separate warning handled by the import VM.
- [x] Run focused history/log tests and write .docs/tasks/import-project-data/implementation-v2/task-2-report.md.

## Task 3: ViewModels, UI and composition integration

**Files:** models/IProjectDataImportDependencies.ts; viewmodels/useProjectDataImportVM.ts; viewmodels/useProjectImportHistoryVM.ts; viewmodels/useProjectImportComparisonVM.ts; components/ProjectImportComparisonTable.tsx; components/ProjectImportHistory.tsx; pages/ProjectDataImportPage.tsx; webpart composition factory/module; matching tests.

**Interfaces:** inject IProjectDataImportDependencies into Page and import VM. Comparison component consumes IProjectImportComparisonRow[]; history VM consumes IProjectImportHistoryService. Audit supplies its already-loaded devices to avoid a duplicate scan.

- [x] Add devices to audit result and wire live preview, import readiness, duplicate-call/stale-result guards and separate snapshot warning. Keep failed import logs and existing counters.
- [x] Add comparison VM filters (search/status/project/date), counts and selection; show field-by-field details, source-only metadata labels and missing-date notice.
- [x] Add lazy history pagination, refresh/retry, selected snapshot reads, legacy notice, before/after selection and historical diff. Keep uploaded input distinct from applied outcome.
- [x] Integrate tabs, confirmation before consequential import, permission gating and dependency composition. New repositories are assembled only in composition.
- [x] Test no-permission network silence, upload/import races, snapshot failure warning, legacy history and layout at 390, 900 and 1280 pixels.

## Task 4: Review and delivery

- [x] Review task diffs for spec and quality and resolve findings.
- [x] Run `node node_modules/jest/bin/jest.js test/features/supportImport --runInBand --forceExit`, targeted composition tests and `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`.
- [x] Run appropriate existing SPFx build verification without changing user configuration. Record layout evidence and any environmental limitations.
- [x] Update this plan and implementation ledger. Deliver changed files and verified behavior without committing or publishing.
