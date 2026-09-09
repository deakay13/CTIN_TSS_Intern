# Project import comparison

Approved in conversation on 2026-09-05: implement preview and saved upload history, including comparison of two uploads.

## Behavior

- Preview the uploaded rows against current devices and projects before import. Identify new devices, new project links, unchanged data, fill-empty changes, conflicts and invalid rows. Show each field's existing/source values, date, project and serial; allow search, status/date/project filters and pagination.
- Source Updated Date is optional for legacy files. Normalize valid Vietnamese d/m/yyyy and ISO dates; reject impossible provided dates locally. A new serial with an older date is still new. Dates never authorize overwrites. Existing fill-empty import policy remains authoritative.
- Store versioned normalized input and the import result/error in a JSON attachment on the existing TSS_ImportBatches item. Preserve the issues CSV. Store snapshots after successful, partially failed and failed import attempts; snapshot content is uploaded input, not a claim every row was applied.
- History loads only on opening its tab, with bounded pagination, retry, empty states and a clear indication for legacy entries without snapshots. Select an earlier and later upload to compare by normalized project code + serial. Duplicate keys must not be silently discarded. Show changed fields and source dates; sourceRow changes alone do not constitute a change. Absence from the later file does not imply deletion from SharePoint.
- Snapshot/log failures leave the business result intact and show a separate visible warning. Older logs cannot be reconstructed from ImportedAt.
- Mobile <=768px uses stacked cards/controls; tablet 769-1024px and desktop >=1025px use a readable table, wrapping filters, accessible labeled controls and explicit import confirmation.

## Boundaries

Pages/Components -> ViewModels -> Services -> Repositories. Assemble dependencies in webpart composition. No repositories or SharePoint field names in Pages or ViewModels. src/core remains read-only. No new dependencies or SharePoint schema changes. No live writes/deployment during development. Preserve unrelated worktree edits; no git add/commit/push/worktree operations.

## Verification

Cover source date validity and legacy blanks, old-date new serials, existing-device/new-project links, fill-empty vs conflict, historical date-only changes, duplicate rows, missing snapshot, JSON validation, snapshot write failure, bounded next links, concurrent async UI calls, permission gating, confirmation and all three viewport groups. Run focused supportImport tests, composition checks and TypeScript compilation; run the existing SPFx build pipeline without changing Node/build tools. Any environment-wide failure must be distinguished from changed-code failures.
