# REP Phase 3 — Saved View And Export Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** Draft for user review<br>
> **Execution status:** Blocked until this design and audited REP-0 contracts are approved<br>
> **Authority:** BA-locked<br>
> **Module:** REP — Dashboard và Báo cáo

## 1. Purpose

REP-3 delivers exactly:

- personal and shared Saved Views for report filter intent;
- restore using current permission/Data Scope;
- CSV/Excel export of the current filtered report;
- export confirmation with row count and Data Scope reminder;
- row-limit outcome that asks the user to narrow the filter or uses an approved
  background integration.

It does not add favorites, default views, schedules, email delivery, export
history, custom templates, JSON/XML formats or a new sharing model.

## 2. Sources And Precedence

1. [`REP SRS`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-rep).
2. [`REP SharePoint Lists`](../../../.docs/documents/tss-rep-sharepoint-lists-srs-v2.md).
3. [`REP roadmap and BA-OPEN registry`](./2026-07-29-rep-phased-delivery-roadmap-design.md).
4. [`REP-0 audited contract`](./2026-07-29-rep-phase-0-contract-foundation-design.md).
5. [`REP-1 filter shell`](./2026-07-30-rep-phase-1-dashboard-filter-design.md).
6. [`AGENTS.md`](../../../AGENTS.md).

## 3. BA Trace

| BA source | REP-3 responsibility |
| --- | --- |
| `REP-FR-08` | CSV/Excel; PDF through print-friendly or Power Automate; row limit; `report.export`; same filter/scope |
| `REP-FR-09` | Personal Saved View and share by Permission Set/Data Scope |
| `REP-BR-01` | Export contains only current effective scope |
| `REP-BR-06` | Above limit: narrow filter or background report |
| `REP-BR-09` | Owner-only personal view changes; share needs permission |
| `REP-FL-05` | Choose Export/Save View → format/name/share → validate → create file/save FilterJson |
| `REP-SC-01` | Saved Views area and mobile Save Filter action |
| `REP-SC-02` | Save View and Export actions retain filter/timezone |
| `REP-SC-03` | Responsive confirm dialog with row count and Data Scope reminder |
| Data Contract | `TSS_ReportSavedViews.ViewName/Owner/ReportType/FilterJson/SharedScope` |
| NFR 14.2 | Permission check at service; no secret/raw error exposure |
| NFR 14.6 | Background report cannot run inside SPFx |

## 4. Prerequisites

- REP-3 provides the Saved View/export models and repository/port seams.
- `TSS_ReportSavedViews` is accessed directly by the REP SharePoint repository;
  no mock runtime adapter is a production prerequisite.
- Export projection is injected from the current report services through the
  export dataset port; REP-3 does not invent a separate source-data adapter.
- Tests retain SharePoint-boundary stubs where an external persistence boundary
  must be isolated.
- REP-1 provides current `draftFilter`, `appliedFilter`, effective query and UI
  action slots.
- REP-2A/B/C provide report-type row projections/export schemas through REP
  public contracts.
- REP-4 later supplies SharePoint Saved View repository and approved production
  export/background adapters.

## 5. Saved View Contract

### 5.1 Stored fields

Only BA Data Contract fields are persisted:

| Field | Source |
| --- | --- |
| ViewName | User input |
| Owner | Current authenticated/authorized principal; never UI input |
| ReportType | Dashboard, Workload, Customer or SLA |
| FilterJson | Versioned, sanitized user filter intent only |
| SharedScope | Opaque BA/ADM-approved sharing metadata |

`FilterJson` must not contain:

- effective Data Scope;
- permission/action result;
- principal identity;
- continuation token;
- repository/OData query;
- generated filter options;
- UI loading state.

### 5.2 Operations

Required operations:

- list views visible to current user;
- create a personal view;
- update an owned personal view;
- share when permission is granted;
- restore a visible view.

No duplicate `ViewName` is allowed for the same owner. Case/whitespace
normalization is product-observable and remains part of the existing minimal
policy only if BA approves it; the exact comparison is `BA-OPEN-02` together
with Saved View permission/action details.

### 5.3 Restore

```text
Select visible Saved View
  → parse supported FilterJson schema
  → discard any field not in IReportFilterInput
  → resolve current permission/Data Scope
  → load current scoped filter options
  → remove stale/out-of-scope dimension values
  → create a new effective ReportQuery
  → apply to current report
```

The stored view never restores old scope or bypasses current authorization.
Invalid JSON/schema stops before the report repository.

### 5.4 Sharing

- Personal view ownership is enforced by service.
- Share requires a permission as stated by BA.
- The exact action code is `BA-OPEN-02`.
- `SharedScope` remains an opaque string in mock and REP domain contracts until
  `BA-OPEN-11` is resolved.
- REP must not define its own Permission Set/Data Scope encoding.

## 6. Export Contract

### 6.1 Formats

Locked synchronous formats:

- CSV;
- Excel (`.xlsx`).
- PDF through the browser print-friendly preview (`PDF (In/Lưu PDF)`).

PDF uses the approved browser print-friendly path. It reuses the same
authorized, normalized query and projected dataset as CSV/Excel, opens through
a portal attached to `document.body`, and invokes the browser print dialog; it
does not open a popup, route, server PDF job or Power Automate flow.

No JSON, XML, ZIP, image or custom workbook template is added.

### 6.2 Query and authorization

```text
User chooses Export
  → resolve exact `report.export`
  → rebuild current effective query from applied filter/current scope
  → count rows for selected ReportType
  → open confirmation
  → Cancel or Export
  → count within limit: create file or immutable print payload from same query
  → above limit: no synchronous output; narrow filter
```

- The count and file use the same immutable query instance.
- Export never accepts scope from the client.
- Export re-resolves permission even if the screen is already visible.
- A permission or count failure does not create a partial file.

### 6.3 Confirmation

The dialog displays:

- selected format;
- ReportType;
- row count;
- reminder that the output contains only current Data Scope;
- Cancel;
- Export.

It does not display internal scope clauses, Permission Set internals, OData or
SharePoint field names.

### 6.4 Row limit/background

- Production synchronous limit is `TSS_REPORT_EXPORT_SYNC_ROW_LIMIT=1000` and
  is injected/configured, not hard-coded in the export service.
- Above limit, synchronous generation is not called.
- UI instructs narrowing the filter; no file or preview is created at 1,001+
  rows.
- Background generation and Power Automate remain out of scope. SPFx does not
  run a background job.

### 6.5 Output content

- File rows equal the selected approved ReportType projection for the same
  query.
- Dataset, columns, column order and aggregate-row versus Ticket-row semantics
  remain `BA-OPEN-16`; mock artifacts use an explicitly test-only fixture
  projection.
- Scope/permission/internal metadata is excluded.
- CSV and Excel artifacts must be valid for their declared formats.
- The print preview uses the same `ReportExportPolicy.project()` column order
  and formula-safe projection before rendering its semantic table. It shows
  ReportType, period/timezone, filter labels, generated time and row count;
  zero rows retain this metadata and display an empty state.
- No formula, macro or external link is introduced.
- File naming is a deterministic `TECH-MIN` concern; it cannot encode sensitive
  scope/principal data.

## 7. In Scope

- Saved View list/selector.
- Create/update personal Saved View.
- Share permission seam and opaque `SharedScope`.
- Versioned filter JSON parsing/sanitization.
- Current-scope restore.
- Duplicate-owner-name validation.
- Dashboard mobile Save Filter action.
- Export format selection for CSV/Excel/PDF print-friendly.
- Row count and confirm dialog.
- Synchronous file generation below injected limit.
- Narrow-filter outcome above the 1,000-row limit.
- Loading/success/error states.
- Responsive desktop/mobile confirm.

## 8. Out Of Scope

- Favorite/default/pinned view.
- View folders/tags/order.
- Scheduled export.
- Email delivery or export history.
- JSON/XML/ZIP/custom workbook.
- Editing Permission Sets/Data Scope.
- Defining `SharedScope` syntax.
- Running background jobs inside SPFx.
- Power BI authoring.
- Exporting raw source list fields not in REP read models.

## 9. Target Architecture

```text
ReportSavedViewsPanel
  → useReportSavedViewsVM
    → ReportSavedViewService
      → IReportAuthorizationPort
      → ISavedViewRepository
      → ReportQueryService (restore)

ReportExportAction + ReportExportConfirmDialog
  → useReportExportVM
    → ReportExportService
      → ReportQueryService
      → IReportExportPort
```

Target files:

```text
src/features/reporting/
├── components/
│   ├── savedViews/
│   │   ├── ReportSavedViewsPanel.tsx
│   │   └── ReportSavedViewForm.tsx
│   └── export/
│       ├── ReportExportAction.tsx
│       └── ReportExportConfirmDialog.tsx
├── viewmodels/
│   ├── useReportSavedViewsVM.ts
│   └── useReportExportVM.ts
├── services/
│   ├── ReportSavedViewService.ts
│   └── ReportExportService.ts
└── styles/
    ├── ReportSavedViews.module.scss
    └── ReportExport.module.scss
```

REP-0 owns base services/contracts; REP-3 completes behavior and UI. The
regenerated REP-0/REP-3 plans must assign each symbol to one phase once, not
implement duplicate classes.

## 10. Domain Outcomes

Saved View restore:

```typescript
export type ReportSavedViewRestoreResult =
  | {
      readonly kind: "ready";
      readonly query: IReportQuery;
      readonly sanitizedFilter: IReportFilterInput;
    }
  | {
      readonly kind: "invalid";
      readonly code: "INVALID_SAVED_VIEW";
      readonly message: string;
    };
```

Export:

```typescript
export type ReportExportResult =
  | {
      readonly kind: "ready";
      readonly rowCount: number;
      readonly artifact: IReportExportArtifact;
    }
  | {
      readonly kind: "limit-exceeded";
      readonly rowCount: number;
      readonly maximumSynchronousRows: number;
    };
```

`limit-exceeded` creates no file. REP-3 directs the user to narrow the filter.
The alternative background branch is implemented only after REP-4 receives an
approved integration contract; this design does not define request IDs,
statuses or workflow fields.

## 11. ViewModel Behavior

### Saved Views

- Load visible list under current access.
- Open create/edit form.
- Keep form values after temporary save error.
- Disable mutation while submitting.
- Refresh list after successful mutation.
- On restore, apply sanitized filter through REP-1 ViewModel.
- Do not automatically restore a view at startup.

### Export

- Format/report selection is explicit.
- Count before opening a valid confirmation.
- Count loading/error is local.
- Confirm calls export once; double-click cannot create duplicate requests.
- Cancel creates no artifact/request.
- Success exposes the artifact to the browser download seam.
- Print success opens the browser print-friendly preview; browser controls save
  the PDF and no server file is created.
- Limit outcome creates no synchronous artifact.

## 12. UI Contract

### Saved Views

- Area named Saved Views.
- List visible view names/report types and owner/share state available from
  contract.
- Actions are Create/Save, Edit for owner, Share where authorized and
  Open/Restore.
- Form fields are ViewName, ReportType, current FilterJson intent and optional
  SharedScope selection supplied by approved ADM mapping.
- Mobile exposes the BA “Lưu bộ lọc” action.

### Export

- Action named Export.
- Format options are CSV, Excel and PDF (browser print-friendly).
- Confirm dialog follows `REP-SC-03`.
- Desktop/tablet/mobile remain usable; mobile actions stack.

No extra settings screen is added.

## 13. Validation And Error Handling

| Case | Behavior |
| --- | --- |
| Duplicate owner name | Block save with safe validation |
| Non-owner update | `FORBIDDEN`; repository mutation not called |
| Share permission denied | Do not save shared metadata |
| Invalid/unsupported FilterJson | Do not query report data |
| Stale/out-of-scope filter values | Sanitize out; current scope still applies |
| Export permission denied | Stop before count/file |
| Count exceeds 1,000 | No synchronous file or preview; instruct narrowing the filter |
| Count/file raw error | Safe local error; no partial artifact |
| Double confirm | One in-flight export |
| Background adapter absent | Offer narrowing only |

## 14. Security

- Owner derives from current principal.
- Mutation permission is checked in service.
- Export always resolves `report.export`.
- FilterJson never stores effective scope.
- SharedScope never grants report data by itself.
- File and count use the same effective query.
- Download content excludes internal authorization/scope metadata.
- Raw errors/content are not logged to UI.

## 15. Test Matrix

### Saved View

- Create uses current owner.
- Duplicate owner name rejected.
- Non-owner update rejected.
- Share permission required.
- Effective scope stripped before persistence.
- Unsupported schema rejected before report repository.
- Stale/out-of-scope values sanitized.
- Restore recalculates current scope.
- SharedScope treated as opaque.

### Export

- Exact `report.export` resolution before count.
- Same query identity for count and file.
- Valid CSV content/metadata.
- Valid Excel workbook content/metadata.
- Print payload has the same projected column order and immutable dataset;
  preview has metadata, filter labels and a zero-row empty state.
- Fixture projection is not asserted as the production export schema.
- No outside-scope row.
- Limit branch does not create file.
- Cancel does nothing.
- Double confirm creates one request.
- 1,001 rows creates no artifact/preview and requires a narrower filter.

### UI/responsive

- Saved View panel/form states.
- Mobile Save Filter action.
- PDF option, confirm, preview close/Escape/focus return/body cleanup and safe
  print error.
- `390×844`, `820×1180`, `1440×900`.

## 16. BA-OPEN Gates

| Gate | Allowed | STOP |
| --- | --- | --- |
| `BA-OPEN-02` | Capability mocks; owner policy | Production save/share action codes and exact duplicate normalization if BA treats it specially |
| `BA-OPEN-09` (closed) | CSV/Excel/browser print-friendly PDF | Power Automate/server-PDF implementation |
| `BA-OPEN-10` (closed) | Configured 1,000-row synchronous limit; narrow-filter outcome | Background report integration |
| `BA-OPEN-11` | Opaque SharedScope string | Encoding/selector semantics |
| `BA-OPEN-12` | Mock repository | SharePoint field/person payload mapping |
| `BA-OPEN-14` | Preserve resolved query timezone | Choosing tenant/user precedence |
| `BA-OPEN-15` | Restore/apply current Dashboard period | Choosing a separate direct-entry default |
| `BA-OPEN-16` | Explicit test-only projection seam | Production dataset/columns/order/row-count semantics |
| `BA-OPEN-17` | Preserve Customer/Project grain from approved contract | Choosing export grain |

## 17. Completion Gate

- Saved View operations match owner/share rules.
- FilterJson contains only sanitized user intent.
- Restore always applies current permission/scope.
- CSV and Excel mock artifacts are valid and scoped; production schema remains
  gated by `BA-OPEN-16`.
- Confirmation displays BA-required row count/reminder.
- PDF preview is print-friendly, excludes SharePoint chrome, and uses portrait
  for Dashboard and landscape for Workload, Customer and SLA.
- Above-limit path creates no synchronous file.
- Mobile/tablet/desktop checkpoints pass.
- No extra format/schedule/history/favorite/share model exists.
- BA-OPEN items are not guessed.

## 18. Handoff To Planning

The implementation plan must separate:

1. audited Saved View contracts/policy tests;
2. Saved View service and mock repository;
3. Saved View ViewModel/UI;
4. export row projection and format adapters;
5. export service/count/limit/background seam;
6. confirm/download UI;
7. security, artifact and responsive verification.

Every task needs BA Trace, exact code/tests and explicit STOP steps for
`BA-OPEN-02/09/10/11/12/14/15/16/17`.
