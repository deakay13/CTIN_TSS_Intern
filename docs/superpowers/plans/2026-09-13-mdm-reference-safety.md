# MDM reference safety implementation plan

Spec: [2026-09-13-mdm-reference-safety-design.md](../specs/2026-09-13-mdm-reference-safety-design.md)

## Global constraints

- SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8.
- Preserve current dirty worktree and do not edit `src/core`.
- Keep feature boundaries: supportCatalog must not construct or call Ticket feature services.
- Verify SharePoint fields against the checked-in full schema; use bounded queries and lookup-id filters.
- Codex owns tests and final review. No Git state-changing commands.

## Task 1 — Ticket-reference preflights

- [x] Add a bounded supportCatalog repository for open-Ticket existence checks by Customer, Project, Device, and Project+Device.
- [x] Expose the checks through `ISupportCatalogManagement` and the SharePoint facade.
- [x] Enforce transition-only guards in Customer, Project, and Device services, including active-Project protection for Customer deactivation.
- [x] Add focused unit tests for allowed terminal references and blocked open references.

Completion: every unsafe transition fails before `saveCategory`, `saveProject`, or `saveAsset` is called.

## Task 2 — Explicit Project state and Ticket validation

- [x] Read, map, write, filter, and count `TSS_Projects.IsActive`.
- [x] Add the Project active-state field to the existing form flow with a consequential-change confirmation.
- [x] Reject explicitly inactive Projects in the Ticket master-data gateway while preserving expired active Projects.
- [x] Exclude explicitly inactive Projects from Ticket selectors, Project-device loading, and serial-based Project resolution.
- [x] Add mapper, query-builder, service/form, and gateway regression tests.

Completion: administrative inactive state survives reload and cannot be used for a new/revalidated Ticket.

## Task 3 — Optimistic concurrency for Project relationships

- [x] Carry a SharePoint entity tag/version token in `ISupportProject` and form drafts.
- [x] Add feature-local conditional MERGE using `IF-MATCH` for Project updates.
- [x] Convert HTTP 412 to a Vietnamese refresh-and-retry error; do not fall back to wildcard writes.
- [x] Verify normal update, stale update, and link-device update paths. Additive Device linking reloads and merges once after a conflict.

Completion: a stale Project edit cannot overwrite newer Device links or other Project fields.

## Feature verification

- [x] Run focused Jest suites for all changed behavior: 25 focused Ticket catalog/master-data tests, 23 focused UI/Ticket master-data tests, and 21 persistence/concurrency tests passed.
- [x] Run TypeScript compilation: `npx tsc --noEmit` passed.
- [x] Run the broader relevant Ticket and supportCatalog suite and separate pre-existing failures from regressions: all 54 supportCatalog suites (250 tests) passed; the focused Ticket master-data suite passed. The full `TicketAdapters.test.ts` still has the same two pre-existing assignment-capability failures recorded before this implementation.
- [x] Review diff for unrelated edits, field-name correctness, accessibility, and generated-file/lockfile drift. SharePoint fields were verified against the checked-in full schema; no dependency, lockfile, environment, or `src/core` change was made.
