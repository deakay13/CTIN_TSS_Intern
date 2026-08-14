# MDM Permission Audit Script Design

**Date:** 2026-08-13  
**Status:** Approved in conversation; ready for implementation planning  
**Scope:** Read-only SharePoint permission audit for MDM actors, Permission Sets, Assignments, and Data Scope

## 1. Context

MDM authorization uses the application-level RBAC chain:

`Permission Action -> Permission Set -> Assignment -> Data Scope`

The runtime MDM access service evaluates nine MDM action codes through the shared authorization service. The SharePoint permission catalog and migration manifest define expected Permission Set mappings, while the consolidated SRS defines the intended actors and their MDM responsibilities.

The repository currently has a dedicated but empty local knowledge directory at `.docs/knowledge/sharepoint/MDM/permission`. A read-only browser-console audit script is needed there to establish whether the live SharePoint catalog, mappings, active assignments, scopes, and effective actor permissions are complete and internally consistent.

The implementation should follow the browser-compatible organization and verification style of `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js`, without carrying over any write, apply, cleanup, digest, or seeding behavior.

## 2. Goals

1. Audit the live MDM permission configuration without modifying SharePoint.
2. Compare live data against both the technical permission manifest and the actor expectations documented in the SRS.
3. Validate all active Assignments and optionally evaluate additional user emails.
4. Resolve effective permissions from direct User and active SupportTeam Assignments.
5. Report Microsoft 365 group influence as indeterminate when it cannot be proven without Microsoft Graph.
6. Produce actionable Pass, Warning, and Fail findings in the browser console and a structured return object.
7. Optionally download the structured result as JSON.
8. Export pure functions through `module.exports` so the audit rules can be unit tested.

## 3. Non-Goals

- Creating, updating, deleting, resetting, or reconciling permission data.
- Calling `ensureUser`, requesting a SharePoint form digest, or invoking any non-GET SharePoint operation.
- Calling Microsoft Graph or requesting Graph consent.
- Automatically repairing missing actions, mappings, assignments, or Data Scope.
- Replacing `migrate-tss-permissions.js` or changing its manifest.
- Changing MDM runtime authorization, SharePoint schema, environment configuration, or source code.
- Proving access to individual Customer, Project, or Device records by querying business data.

## 4. Selected Approach

Create one self-contained browser-console script:

`.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js`

The script will use an IIFE, expose `globalThis.auditMdmPermissions`, and conditionally expose pure functions through `module.exports`. It will embed the expected MDM action and actor mapping baseline needed for deterministic comparison.

This approach is selected over:

- a separate JSON baseline, which makes DevTools usage and version consistency harder;
- extending `migrate-tss-permissions.js`, which would mix a strictly read-only audit with a script capable of destructive reconciliation.

## 5. Invocation Contract

Default invocation:

```js
await auditMdmPermissions();
```

Audit additional users and download the result:

```js
await auditMdmPermissions({
  userEmails: ["user@ctin.vn"],
  download: true
});
```

Options:

| Option | Type | Default | Meaning |
| --- | --- | --- | --- |
| `userEmails` | `string[]` | `[]` | Extra users to evaluate in addition to principals discovered from active Assignments and SupportTeam membership. Values are trimmed, lowercased, deduplicated, and empty values are removed. |
| `download` | `boolean` | `false` | Download the completed structured report as JSON. |

There is deliberately no `apply`, `repair`, `cleanup`, confirmation token, concurrency, or delay option.

## 6. Target Site and Read-Only Boundary

The target site is:

`https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat`

The script may run only from the `https://ctinhn.sharepoint.com` origin. If the current origin is different, it must stop with an instruction to open the target SharePoint site. It must not silently audit another site.

Every SharePoint request must use `GET`. The implementation must not:

- request `/_api/contextinfo`;
- send `X-RequestDigest`;
- use `POST`, `MERGE`, `PATCH`, or `DELETE`;
- call Recycle Bin, `ensureUser`, Graph, or a write-oriented helper.

## 7. Data Sources

The audit reads these SharePoint lists:

| List | Purpose |
| --- | --- |
| `TSS_PermissionActions` | Verify the nine required MDM action codes and detect duplicates or custom actions. |
| `TSS_PermissionSets` | Resolve actor Permission Sets and their IDs/codes. |
| `TSS_PermissionSetActions` | Verify Permission Set-to-action lookup mappings. |
| `TSS_PermissionAssignments` | Inspect active principal assignments, Permission Set lookup integrity, and Data Scope. |
| `TSS_SupportTeams` | Confirm SupportTeam principals refer to existing active teams and resolve TeamCode. |
| `TSS_TeamMembers` | Expand active SupportTeam assignments to member email identities through `EmployeeId/EMail`. |

Lookup fields must be read with explicit child properties in `$select` and corresponding `$expand` values. List reads must follow `@odata.nextLink`/equivalent continuation links, use a page size no greater than 200, and detect repeated continuation URLs.

## 8. Baselines

### 8.1. Required MDM action catalog

The required action codes are:

1. `mdm.customer.view`
2. `mdm.customer.manage`
3. `mdm.project.view`
4. `mdm.project.manage`
5. `mdm.device.view`
6. `mdm.device.manage`
7. `mdm.serial.search`
8. `mdm.serial.replace`
9. `mdm.import.execute`

### 8.2. Minimum actor mapping

| Permission Set | SRS actor | Required MDM actions |
| --- | --- | --- |
| `TKT_DISPATCHER` | Điều phối HTKT | `mdm.customer.view`, `mdm.customer.manage`, `mdm.project.view`, `mdm.project.manage`, `mdm.device.view`, `mdm.device.manage`, `mdm.import.execute` |
| `TKT_TEAM_LEAD` | Team Lead | `mdm.customer.view`, `mdm.project.view`, `mdm.device.view` |
| `TKT_SUPPORT_ENGINEER` | Support Engineer | `mdm.customer.view`, `mdm.project.view`, `mdm.device.view`, `mdm.device.manage`, `mdm.serial.search`, `mdm.serial.replace` |
| `MDM_PROJECT_OWNER` | PM/Project Owner | `mdm.customer.view`, `mdm.customer.manage`, `mdm.project.view`, `mdm.project.manage`, `mdm.device.view`, `mdm.device.manage`, `mdm.serial.search` |
| `INT_PROCESSOR` | Intake Processor | `mdm.customer.view`, `mdm.project.view`, `mdm.device.view`, `mdm.serial.search` |

The audit treats this mapping as a minimum. Additional custom actions whose codes start with `mdm.` or additional `mdm.*` mappings are warnings, not failures. Non-MDM mappings already present in these cross-module Permission Sets are outside the comparison and must not be reported as MDM extras.

### 8.3. Documentation differences

The SRS overview gives PM/Project Owner CRUD responsibility for Customer, Project, and Device, while some detailed MDM requirements name Điều phối HTKT or Support Engineer instead. The audit must surface such documentation differences separately from live configuration failures. Documentation ambiguity must not cause a live Assignment to fail when the technical manifest mapping is otherwise complete.

## 9. Processing Pipeline

### 9.1. Normalize options

- Normalize and deduplicate `userEmails` case-insensitively.
- Treat `download` as enabled only when it is exactly `true`.
- Do not infer users from arbitrary option shapes.

### 9.2. Preflight

- Verify the target origin/site requirement.
- Verify all six lists are readable.
- Verify the internal fields and lookup child properties needed by the audit.
- Stop before evaluation when a required list or field cannot be read.

### 9.3. Load and normalize the snapshot

- Read all required rows with pagination.
- Normalize action and Permission Set codes without changing their semantic case in the report.
- Normalize principal keys and emails to lowercase for matching.
- Resolve Permission Set and Permission Action lookups from the junction list.
- Decode a single SharePoint rich-text `<div>` wrapper and supported HTML entities in `DataScopeJson` using the same compatibility behavior as the runtime repository.
- Preserve raw identifiers and item IDs in findings for troubleshooting.

### 9.4. Validate catalog and mappings

- Detect missing and duplicate required actions.
- Detect required actor Permission Sets that are missing.
- Detect missing required mappings, broken lookups, and duplicate mappings.
- List custom MDM actions and mappings without treating them as failures.

### 9.5. Validate active Assignments

The script reads every active Assignment, then classifies an Assignment as MDM-relevant when either:

- its Permission Set is one of the five baseline actor sets; or
- its resolved Permission Set contains at least one action whose code starts with `mdm.`.

For every MDM-relevant active Assignment:

- require a non-empty `PrincipalKey`;
- require `PrincipalType` to be `User`, `SupportTeam`, or `M365Group`;
- require a valid Permission Set lookup/code;
- validate `DataScopeJson` with the runtime contract;
- detect duplicate active Assignment identities using the tuple `PrincipalType + normalized PrincipalKey + PermissionSetCode + normalized DataScopeJson`;
- verify SupportTeam principals refer to an existing active team;
- warn when an active SupportTeam has no readable members.

Active Assignments outside MDM are included in counts but are not allowed to Fail the MDM audit. A structurally broken out-of-scope Assignment may be listed as an informational diagnostic only. Inactive Assignments are also included in counts but do not grant effective permissions and do not fail the effective-access evaluation.

### 9.6. Evaluate principals

Build the principal evaluation set from:

- every active direct User Assignment;
- every readable member of a SupportTeam that has an active Assignment;
- `userEmails` supplied by the caller.

For each user:

1. Combine active direct User Assignments with active Assignments for their active SupportTeams.
2. Resolve the union of actions granted by the referenced Permission Sets.
3. Parse and combine valid Data Scope sources using the runtime scope semantics.
4. Compare effective MDM actions with the minimum actions expected from the user's assigned actor Permission Sets.
5. Report granted, missing, additional, source Assignment IDs, Permission Sets, scope expression, and scope issues.

M365Group Assignments are validated structurally but are not expanded into users. Their possible effect is reported as `indeterminate`. The script must not infer that an M365Group grants or denies a user permission without Microsoft Graph evidence.

## 10. Data Scope Contract

Supported scope types:

- unkeyed: `All`, `Own`, `Assigned`, `Participating`;
- keyed: `Region`, `Team`, `Project`, `Customer`.

Validation rules:

- the value must be a JSON object;
- `scopeType` must be one of the supported values;
- keyed scopes must include a non-empty string array `keys` after trimming and case-insensitive deduplication;
- unkeyed scopes must not include `keys`;
- invalid scopes do not contribute an effective grant;
- a scope that becomes readable only after rich-text normalization remains valid but creates a warning.

The resulting effective scope reports:

- whether any source grants `All`;
- keyed values grouped by scope type;
- dynamic scope types;
- source Assignment IDs and principals;
- validation issues.

## 11. Severity Rules

### 11.1. Fail

- A required MDM action is missing or duplicated.
- A required actor Permission Set or required mapping is missing.
- A required mapping lookup is broken.
- An active Assignment references a missing Permission Set.
- An active Assignment has an empty principal key or unsupported principal type.
- An active Assignment has invalid Data Scope.
- A SupportTeam Assignment refers to a nonexistent or inactive team.
- A principal has a valid active Assignment but lacks actions required by the assigned baseline Permission Set because of live catalog/mapping/configuration defects.

Assignment-related Fail rules apply only to MDM-relevant Assignments as defined in section 9.5.

### 11.2. Warning

- A custom action or mapping exists beyond the baseline.
- A baseline actor Permission Set has no active Assignment.
- Duplicate mapping or Assignment data is redundant but does not remove an effective grant.
- An active SupportTeam has no readable members.
- A scope required rich-text normalization.
- An M365Group Assignment can affect access but membership is not verifiable.
- The SRS actor wording and technical manifest differ.

### 11.3. Pass

- The catalog and minimum mappings are complete.
- The active Assignment and Data Scope are structurally valid.
- A principal's effective MDM actions contain the minimum actions required by their assigned baseline Permission Sets.

The audit never requires every actor to have all nine actions.

## 12. Report Contract

The script returns:

```js
{
  metadata: {
    runAt,
    siteUrl,
    readOnly: true,
    complete
  },
  summary: {
    status,
    failCount,
    warningCount,
    passCount,
    principalsChecked
  },
  preflight,
  catalog,
  permissionSets,
  assignments,
  principals,
  documentationDifferences,
  findings
}
```

The overall status is:

- `FAIL` when at least one Fail finding exists;
- otherwise `WARNING` when at least one Warning exists;
- otherwise `PASS`.

Each finding has stable diagnostic fields:

```js
{
  severity,
  code,
  message,
  listTitle,
  itemId,
  principalKey,
  permissionSetCode,
  actionCode
}
```

Fields that do not apply may be omitted.

## 13. Console and Download Behavior

Console output order:

1. `MDM Permission Audit` banner.
2. Overall Pass/Warning/Fail summary.
3. Required MDM action catalog status.
4. Permission Set-to-action matrix.
5. Invalid Assignment and Data Scope findings.
6. Effective access by User and SupportTeam source.
7. M365Group indeterminate findings.
8. Actionable Fail and Warning findings.

Use `console.table` for compact matrices and `console.group`/`console.groupCollapsed` for detail. The function must always return the structured report even when console methods are unavailable.

When `download: true`, download a UTF-8 JSON file named with a deterministic prefix and UTC timestamp, for example `mdm-permission-audit-20260813T163000Z.json`. The report contains real PrincipalKey/email values and is intended only for internal troubleshooting.

## 14. Error Handling

- A wrong origin/site stops execution with a clear instruction.
- HTTP failures include status, status text, list/endpoint context, and a bounded response preview.
- A repeated continuation URL throws `PAGING_CONTINUATION_LOOP`.
- Missing list/field/read permission throws `MDM_PERMISSION_AUDIT_PREFLIGHT_FAILED`.
- Fatal errors carry a partial `error.report` when any report data has already been built.
- Row-level catalog, mapping, Assignment, and Data Scope defects become findings and do not stop the remaining audit.
- The script must never log authentication tokens, cookies, request digests, or authorization headers.

## 15. Test Strategy

Create:

`test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts`

Export these pure or testable functions:

- `normalizeOptions`
- `validateDataScope`
- `buildCatalogAudit`
- `buildPermissionSetAudit`
- `buildAssignmentAudit`
- `resolveSupportTeamPrincipals`
- `evaluatePrincipalPermissions`
- `buildAuditReport`
- `auditMdmPermissions`

Required tests:

1. Complete nine-action catalog and baseline mappings produce Pass.
2. Missing required action or mapping produces Fail.
3. Extra custom action or mapping produces Warning without Fail.
4. Broken lookup or invalid Data Scope produces Fail.
5. Rich-text scope normalization produces a valid scope and Warning.
6. A user receives the union of direct User and active SupportTeam grants.
7. A nonexistent or inactive SupportTeam produces Fail.
8. M365Group produces `indeterminate` and is never assumed granted or denied.
9. Additional emails are normalized and deduplicated.
10. Pagination follows continuation links and detects loops.
11. The default audit issues only GET requests and never requests a digest.
12. `download: true` serializes the same structured report returned by the function.
13. Overall report status follows Fail, then Warning, then Pass precedence.
14. A defective Assignment whose Permission Set has no MDM action does not Fail the MDM audit.

## 16. Acceptance Criteria

1. The script runs from SharePoint DevTools through `await auditMdmPermissions()`.
2. The default run performs no write-capable request.
3. All six required lists and fields are preflighted before effective evaluation.
4. The report compares both the technical manifest and SRS actor expectations.
5. Missing required rights fail; additional custom rights warn.
6. Every active User and SupportTeam Assignment is inspected, and optional user emails are evaluated.
7. Invalid Data Scope never contributes a grant.
8. M365Group influence remains indeterminate without Graph evidence.
9. Console output and the structured return object contain enough identifiers to locate defective SharePoint rows.
10. Optional JSON download matches the returned report.
11. Focused Jest tests pass.
12. No source MDM, environment file, SharePoint schema, permission data, dependency, or lockfile is changed.

## 17. Verification and Handoff

Implementation verification will include:

- focused Jest execution for `MdmPermissionAudit.test.ts`;
- an explicit assertion that every mocked fetch method is GET or omitted;
- inspection of the final diff and Git status without staging or committing;
- a manual DevTools run on the target site when an authenticated SharePoint session is available.

If live SharePoint verification is unavailable, the handoff must state that limitation and must not claim the tenant configuration passed the audit.
