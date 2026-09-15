# MDM reference safety design

## Context

Customer, Project, and Device are SharePoint master-data records referenced by Ticket lookups. Tickets also persist display snapshots, but open-ticket commands revalidate current master data. A master-data change must therefore preserve both historical display and the ability to continue an open workflow.

## Approved behavior

- Keep soft-state management; do not add physical delete or cascade delete.
- A Customer cannot be changed from active to inactive while it has an active Project or an open Ticket.
- A Project cannot be changed from active to inactive while it has an open Ticket.
- A Device cannot leave `Operating` while it has an open Ticket.
- A Device cannot be removed from a Project while an open Ticket references that Project and Device pair.
- Closed and Cancelled Tickets do not block the changes above; their snapshot data remains unchanged.
- New Ticket validation rejects an explicitly inactive Project. An expired but active Project remains accepted so the existing out-of-scope SLA fallback continues to work.
- Ticket Project catalogs and serial-based Project resolution exclude explicitly inactive Projects, so users do not receive an option that will fail at save time.
- `TSS_Projects.IsActive` is the explicit administrative state. Date-window state still determines not-started and expired presentation; explicit inactive takes precedence over date-derived Active.
- Project updates carry the SharePoint entity tag read with the form data and use conditional MERGE. A stale update fails with a Vietnamese retry message instead of overwriting another user's device relationship changes.

## Architecture

- `supportCatalog` owns a small Ticket-reference usage repository that performs bounded `$top=1` checks against `TSS_Tickets`; it does not import Ticket feature services.
- `ISupportCatalogManagement` exposes semantic preflight methods used by category, project, and asset services.
- Business decisions remain in services. Repositories only query, map, and persist.
- The Project command repository receives an injected conditional-update function so SharePoint HTTP details stay outside business services and tests can isolate concurrency behavior.
- `src/core` remains unchanged.

## Open Ticket definition

Open means one of: `New`, `Triage`, `Assigned`, `InProgress`, `Waiting`, `Resolved`, or `PendingApproval`. Terminal statuses are `Closed` and `Cancelled`.

## Acceptance criteria

1. Each unsafe deactivation/unlink operation is rejected before its master-data write.
2. Usage queries select only `Id`, use `$top=1`, lookup `...Id` fields, and positive status equality expressions (no `ne`).
3. Project query/mapping/payload preserve `IsActive` and an entity tag/version token.
4. Project update sends that token in `IF-MATCH`; SharePoint HTTP 412 becomes a clear conflict error.
5. Ticket master-data validation rejects `IsActive === false` on Project without changing expired-project fallback.
6. Focused service, repository, mapper, and gateway tests pass; existing unrelated baseline failures are reported separately.

## Exclusions

- Physical deletion, cascade deletion, data migration, audit-log expansion, bulk deactivation, and redesign of the MDM list UI.
- Changing snapshots on existing Tickets.
- Changing the current definition of terminal Ticket status.
