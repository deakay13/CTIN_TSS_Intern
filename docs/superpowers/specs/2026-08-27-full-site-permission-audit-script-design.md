# Full-Site TSS Permission Audit Script Design

**Date:** 2026-08-27
**Status:** Draft, ready for implementation planning
**Scope:** Read-only SharePoint permission audit covering every TSS permission category (ADM, MDM, SLA, FRM, TKT, INT, REP) on the `ho-tro-ky-thuat` site

## 1. Context

The site already has one narrow audit script, `.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js`, which only verifies the nine `mdm.*` actions and the five actor Permission Sets that touch MDM. It deliberately ignores every other category (ADM, SLA, FRM, TKT, INT, REP) and every non-MDM-relevant Assignment.

The canonical source of truth for the *entire* permission catalog is the manifest embedded in `.docs/knowledge/sharepoint/ADM/permission/migrate-tss-permissions.js` (`MANIFEST.actions`, `MANIFEST.permissionSets`, `PERMISSION_SET_ACTIONS`). That script is write-capable (`apply`, `fullReset`, `reconcileAdmMappings`, ...) and is not safe to run just to check state.

There is currently no read-only script that audits the complete catalog: all 65 actions across 7 categories, all 9 Permission Sets, every active Assignment (not only MDM-relevant ones), Data Scope validity, SupportTeam-derived users, and effective per-user access — with a report the operator can download after each run.

## 2. Goals

1. Audit the live SharePoint permission configuration for **every** category (`ADM`, `MDM`, `SLA`, `FRM`, `TKT`, `INT`, `REP`), not a single module, without modifying anything.
2. Compare the live `TSS_PermissionActions` / `TSS_PermissionSets` / `TSS_PermissionSetActions` catalog against the full manifest baseline mirrored from `migrate-tss-permissions.js`.
3. Validate **every** active `TSS_PermissionAssignments` row (User, SupportTeam, M365Group) and its Data Scope — the whole site, not a category subset.
4. Resolve effective permissions per user from direct User Assignments and active SupportTeam membership, across all categories at once.
5. Report M365Group influence as `indeterminate` (no Microsoft Graph call).
6. Produce Pass / Warning / Fail findings in the console and in a structured return object.
7. **Download the completed report as JSON automatically at the end of every run** (this is the behavior the user asked for — no extra flag needed to get a file).
8. Export pure functions through `module.exports` so audit rules stay unit-testable, following the same pattern as the MDM script.

## 3. Non-Goals

- Creating, updating, deleting, resetting, or reconciling permission data (that remains `migrate-tss-permissions.js`'s job).
- Calling `ensureUser`, requesting a form digest, or issuing any non-GET SharePoint request.
- Calling Microsoft Graph.
- Auditing business-data-level access (Customer/Project/Device/Ticket records) — only the RBAC catalog and its effective resolution.
- Replacing or modifying `migrate-tss-permissions.js` or `audit-mdm-permissions.js`. Both stay as-is; the new script supersedes neither.
- Resolving `permissionSetAliases` (`DISPATCHER`, `TL_L1`, ...) — those are historical migration aliases, not values ever stored in `PermissionSetId`, so they are irrelevant to a live-data audit.

## 4. Selected Approach

Add one new self-contained browser-console script, mirroring the MDM script's architecture but generalized to the whole catalog:

`.docs/knowledge/sharepoint/ADM/permission/audit-tss-permissions.js`

Naming/location choice: it sits next to `migrate-tss-permissions.js` (same `ADM/permission` folder) because it audits the same manifest that script migrates, and `audit-tss-permissions.js` / `migrate-tss-permissions.js` read as a matched pair. This is preferred over:

- adding a `mode: "audit"` flag to `migrate-tss-permissions.js` — mixes a strictly read-only tool with a destructive one, exactly the reason the MDM audit was kept separate;
- putting it under `MDM/permission` — misleading, since this script is not MDM-specific;
- a new top-level `TSS/permission` folder — unnecessary churn for one file when `ADM/permission` already holds the sibling migration script.

The script embeds its own frozen copy of the full manifest (actions, Permission Sets, Permission Set → action mappings) so it stays copy/paste-friendly in DevTools and never needs to load `migrate-tss-permissions.js` at runtime. Keeping the two manifests in sync is a manual responsibility called out in the handoff checklist (see §17).

## 5. Invocation Contract

Default invocation — audits everything and downloads a JSON report automatically:

```js
await auditTssPermissions();
```

Audit additional users, or suppress the automatic download:

```js
await auditTssPermissions({
  userEmails: ["user@ctin.vn"],
  download: false
});
```

Options:

| Option | Type | Default | Meaning |
| --- | --- | --- | --- |
| `userEmails` | `string[]` | `[]` | Extra users to evaluate in addition to principals discovered from active Assignments and SupportTeam membership. Trimmed, lowercased, deduplicated; empty values dropped. |
| `download` | `boolean` | **`true`** | Download the completed structured report as JSON. Defaults to `true` (unlike the MDM script) because the operator explicitly wants a file after every run; pass `download: false` to opt out for a console-only check. |

No `apply`, `repair`, `cleanup`, confirmation token, concurrency, or delay option — this script never writes.

## 6. Target Site and Read-Only Boundary

Target site: `https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat`

Same boundary as the MDM script:

- must run from origin `https://ctinhn.sharepoint.com`, otherwise stop with an instruction to open the site;
- every request is `GET`;
- no `/_api/contextinfo`, no `X-RequestDigest`, no `POST`/`MERGE`/`PATCH`/`DELETE`, no Recycle Bin, no `ensureUser`, no Graph call.

## 7. Data Sources

Same six lists as the MDM script — the full catalog lives in the same lists, just without category filtering:

| List | Purpose |
| --- | --- |
| `TSS_PermissionActions` | All 65 actions across 7 categories. |
| `TSS_PermissionSets` | All 9 actor Permission Sets. |
| `TSS_PermissionSetActions` | Every Permission Set → action mapping. |
| `TSS_PermissionAssignments` | Every active/inactive principal Assignment, any category. |
| `TSS_SupportTeams` | SupportTeam existence/activity for principal resolution. |
| `TSS_TeamMembers` | SupportTeam → member email expansion. |

Same pagination, `$select`/`$expand` lookup-child, and continuation-loop-detection rules as the MDM script (§9 there, reused verbatim).

## 8. Baselines

Mirrors `MANIFEST` from `migrate-tss-permissions.js` at time of writing:

### 8.1. Categories and required actions (65 total)

`ALLOWED_CATEGORIES = ["ADM", "MDM", "SLA", "FRM", "TKT", "INT", "REP"]`

The full `REQUIRED_ACTIONS` list (65 codes) is copied verbatim from `ACTIONS` in `migrate-tss-permissions.js` (7 ADM + 9 MDM + 7 SLA + 8 FRM + 15 TKT + 10 INT + 10 REP = 66 — recount exactly against the live file when implementing; do not hand-retype from memory).

### 8.2. Required Permission Sets (9 total) and their expected action sets

Copied verbatim from `PERMISSION_SET_ACTIONS` in `migrate-tss-permissions.js`:

`ADM_SYS_ADMIN`, `ADM_COORDINATOR`, `ADM_TEAM_LEAD`, `TKT_DISPATCHER`, `TKT_TEAM_LEAD`, `TKT_SUPPORT_ENGINEER`, `MDM_PROJECT_OWNER`, `INT_PROCESSOR`, `REP_LEADERSHIP_VIEWER`.

Unlike the MDM script (which only compares the `mdm.*` subset of a set's actions), this script compares a Permission Set's **entire** action list against its baseline, since there is no longer an "out of category" concept — every action and every set is in scope.

### 8.3. No "relevance filter"

The MDM script's `isMdmRelevantSet` filter (only auditing Assignments/mappings touching `mdm.*`) has no equivalent here: because this script covers all 7 categories, every Permission Set and every active Assignment is in scope. This actually *simplifies* the assignment/mapping audit relative to the MDM script — drop the relevance filter, keep everything else.

### 8.4. Documentation differences

Carry forward the one documentation difference already known from the MDM script's design (SRS overview vs. detailed FR wording for MDM actor CRUD responsibility) as a seeded `documentationDifferences` warning. Leave the array structured so more known ambiguities can be appended later without changing the report shape — do not invent additional ones without a cited source doc.

## 9. Processing Pipeline

Identical stage order to the MDM script, generalized to drop category filtering:

1. Normalize options (`userEmails`, `download` — note the inverted default).
2. Preflight: origin check, six-list/field readability check.
3. Load snapshot (six lists, paginated, lookup children expanded).
4. `buildCatalogAudit`: missing/duplicate required actions per category, unknown/custom actions as warnings (no more "starts with mdm." filter — any action not in `REQUIRED_ACTIONS` is a custom-action warning).
5. `buildPermissionSetAudit`: missing/duplicate/broken mappings against the full per-set action list; unknown Permission Sets (not in the 9-set baseline) reported as warnings, not silently ignored.
6. `buildAssignmentAudit`: every active Assignment is now "relevant" (no MDM filter) — structural validation (PrincipalKey, PrincipalType, Permission Set lookup, Data Scope), SupportTeam existence/activity, duplicate identity detection, M365Group as informational.
7. `evaluatePrincipalPermissions`: union of granted vs. expected actions **across every category**, not just `mdm.*`, for each discovered/opted-in user.
8. Build report, log to console, download by default.

## 10. Data Scope Contract

Unchanged from the MDM script (§10 there): `All`, `Own`, `Assigned`, `Participating` (unkeyed); `Region`, `Team`, `Project`, `Customer` (keyed). Same validation and rich-text normalization rules.

## 11. Severity Rules

Same Fail / Warning / Pass taxonomy as the MDM script, generalized:

### 11.1. Fail
- A required action (any of the 65) is missing or duplicated.
- A required Permission Set (any of the 9) is missing, or a required mapping for it is missing/broken.
- Any active Assignment (any category) has an empty principal key, unsupported principal type, missing Permission Set lookup, or invalid Data Scope.
- A SupportTeam Assignment references a missing or inactive team.
- A principal's effective actions (any category) are missing something required by their assigned baseline Permission Set due to a live catalog/mapping defect.

### 11.2. Warning
- A custom action or Permission Set exists outside the 65/9 baseline (this is expected to happen more than in the MDM-only script — flag it, don't fail it).
- A custom mapping exists on a baseline Permission Set beyond its documented action list.
- A baseline Permission Set has no active Assignment.
- Duplicate mapping/Assignment data.
- Active SupportTeam with no readable members.
- Data Scope needed rich-text normalization.
- M365Group Assignment (membership unverifiable).
- Known documentation/SRS wording differences.

### 11.3. Pass
- Full 65-action / 9-set catalog and mappings are complete and consistent.
- Every active Assignment and Data Scope is structurally valid.
- Every evaluated principal's effective actions cover what their assigned Permission Sets require.

## 12. Report Contract

Same shape as the MDM script's report (`metadata`, `summary`, `preflight`, `catalog`, `permissionSets`, `assignments`, `principals`, `m365Groups`, `documentationDifferences`, `findings`), with `metadata.siteUrl` pointing at the same site and `summary` now covering all categories. No new top-level fields are needed — the generalization lives in what feeds each existing field, not in the shape.

## 13. Console and Download Behavior

Same console table structure as the MDM script, plus one additional table: **findings grouped by category** (derived from each finding's `actionCode`/`permissionSetCode` prefix), so an operator can see at a glance whether a Fail is in ADM, TKT, REP, etc.

Download: **on by default**. File name pattern: `tss-permission-audit-<UTC timestamp>.json`, same Blob/anchor/`URL.createObjectURL` mechanism as the MDM script. Always attempt console logging first, then download, so a download failure (e.g. `Blob`/`URL` unavailable in a stripped console context) never hides the report — catch and warn, don't throw, since `download` defaulting to `true` must not turn an otherwise-passing audit into a thrown error in an environment without a DOM.

## 14. Error Handling

Same as the MDM script (§14 there): wrong-origin stop, HTTP failure detail with bounded body preview, `PAGING_CONTINUATION_LOOP`, `TSS_PERMISSION_AUDIT_PREFLIGHT_FAILED`, partial `error.report` on fatal failure, row-level defects become findings rather than aborting the run, never log tokens/cookies/digests.

## 15. Test Strategy

Create `test/docs/sharepoint/TssPermissionAudit.test.ts`, mirroring `test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts` and `test/docs/sharepoint/TssPermissionMigration.test.ts` for fixture/mocking style. Export and test:

- `normalizeOptions` (including the `download` default-`true` behavior specifically)
- `validateDataScope`
- `buildCatalogAudit`
- `buildPermissionSetAudit`
- `buildAssignmentAudit`
- `resolveSupportTeamPrincipals`
- `evaluatePrincipalPermissions`
- `buildAuditReport`
- `auditTssPermissions`

Required tests, in addition to the 14 MDM-equivalent cases adapted to multi-category fixtures:

1. All 65 actions / 9 sets present and correctly mapped → `PASS`.
2. A missing action/mapping in a **non-MDM** category (e.g. `report.export`) fails, proving the audit is not still MDM-scoped.
3. An unknown Permission Set code (not one of the 9) present in live data → warning, not silently dropped.
4. `normalizeOptions({})` → `{ userEmails: [], download: true }` (default-on assertion).
5. `normalizeOptions({ download: false })` → download explicitly disabled.
6. A user with Assignments spanning two different categories (e.g. `ADM_COORDINATOR` + `TKT_TEAM_LEAD`) gets the union of both sets' actions.
7. Findings-by-category grouping in the console/report reflects the correct category per action code.

## 16. Acceptance Criteria

1. Runs from SharePoint DevTools via `await auditTssPermissions()`.
2. Default run performs no write-capable request and downloads a JSON report without any extra flag.
3. All six lists/fields preflighted before evaluation.
4. Catalog/mapping audit covers all 65 actions and 9 Permission Sets, not a category subset.
5. Every active Assignment (any category) is structurally validated; SupportTeam and M365Group handling matches the MDM script's rules.
6. Effective-access evaluation unions actions across every category a principal's Assignments touch.
7. Optional JSON download (default-on) matches the returned report exactly.
8. Focused Jest tests pass.
9. No source, environment file, SharePoint schema, permission data, dependency, or lockfile is changed. `migrate-tss-permissions.js` and `audit-mdm-permissions.js` are untouched.

## 17. Verification and Handoff

- Focused Jest execution for `TssPermissionAudit.test.ts`.
- Explicit assertion that every mocked fetch call is GET or omitted.
- `node --check` syntax validation of the new script.
- `rg` scan for write-capable markers (`contextinfo`, `X-RequestDigest`, non-GET `method`, `ensureUser`, `recycle`) — expect no executable matches.
- Manual DevTools run on the live site when an authenticated session is available; if unavailable, state that limitation explicitly rather than claiming the tenant passed.
- Call out in the handoff that the embedded baseline (§8) must be manually re-diffed against `migrate-tss-permissions.js`'s `MANIFEST` whenever that file's action/Permission Set list changes, since the two are intentionally decoupled copies rather than a shared import.
