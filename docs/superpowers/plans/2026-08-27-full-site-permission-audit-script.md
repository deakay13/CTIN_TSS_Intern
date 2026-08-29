# Full-Site TSS Permission Audit Script Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and verify a self-contained, read-only SharePoint DevTools script that audits the **complete** CTIN-TSS permission catalog on the `ho-tro-ky-thuat` site — all 7 categories (ADM, MDM, SLA, FRM, TKT, INT, REP), all Permission Sets, every active Assignment, Data Scope, SupportTeam-derived users, and optional user emails — and downloads the finished report as JSON automatically after each run.

**Architecture:** Add one browser-compatible IIFE script under `.docs/knowledge/sharepoint/ADM/permission` (sibling of `migrate-tss-permissions.js`, whose manifest it mirrors) and one focused Jest test file. Same shape as `.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js` — pure evaluators, SharePoint transport, report construction, console rendering, and JSON download as small named functions in one file, exposed through `module.exports` for TDD.

**Tech Stack:** JavaScript ES2017 browser IIFE, SharePoint REST/OData, Jest with TypeScript test files, existing Node/CommonJS test loading.

**Design reference:** `docs/superpowers/specs/2026-08-27-full-site-permission-audit-script-design.md` — read it before starting; this plan implements it section by section.

---

## File Map

- Create `.docs/knowledge/sharepoint/ADM/permission/audit-tss-permissions.js`: the complete read-only browser-console audit, pure evaluators, console output, and default-on JSON download.
- Create `test/docs/sharepoint/TssPermissionAudit.test.ts`: deterministic pure-function tests plus mocked SharePoint GET/pagination/safety integration tests.
- Reference without modifying `docs/superpowers/specs/2026-08-27-full-site-permission-audit-script-design.md`.
- Reference without modifying `.docs/knowledge/sharepoint/ADM/permission/migrate-tss-permissions.js` for the canonical `MANIFEST.actions` / `PERMISSION_SET_ACTIONS` / `PERMISSION_SETS` baseline — copy the values, do not import the file at runtime.
- Reference without modifying `.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js` as the architectural template (IIFE shell, transport helpers, report shape, console/download pattern).

### Task 1: Establish the browser/CommonJS shell and the full immutable baseline

**Files:**
- Create: `.docs/knowledge/sharepoint/ADM/permission/audit-tss-permissions.js`
- Create: `test/docs/sharepoint/TssPermissionAudit.test.ts`

- [ ] **Step 1: Re-read the current canonical manifest before copying anything**

Open `.docs/knowledge/sharepoint/ADM/permission/migrate-tss-permissions.js` and extract, verbatim, current values as of implementation time (do not trust any older count from the design doc):
- `ALLOWED_CATEGORIES`
- every row of `ACTIONS` (code, title, category, description)
- every entry of `PERMISSION_SET_ACTIONS` (one array per Permission Set code)
- every row of `PERMISSION_SETS` (code, title, description)

These become `REQUIRED_ACTIONS`, `ALLOWED_CATEGORIES`, and `EXPECTED_PERMISSION_SETS` in the new script. Record the actual total action count and set count in a comment; do not guess.

- [ ] **Step 2: Write the failing module contract and option-normalization tests**

Create `test/docs/sharepoint/TssPermissionAudit.test.ts` with the initial contract:

```ts
// eslint-disable-next-line @typescript-eslint/no-var-requires
const audit = require("../../../.docs/knowledge/sharepoint/ADM/permission/audit-tss-permissions.js");

describe("TSS full-site permission audit contract", () => {
  it("defines every action category and every baseline Permission Set", () => {
    expect(audit.ALLOWED_CATEGORIES).toEqual(["ADM", "MDM", "SLA", "FRM", "TKT", "INT", "REP"]);
    expect(Object.keys(audit.EXPECTED_PERMISSION_SETS)).toEqual([
      "ADM_SYS_ADMIN", "ADM_COORDINATOR", "ADM_TEAM_LEAD",
      "TKT_DISPATCHER", "TKT_TEAM_LEAD", "TKT_SUPPORT_ENGINEER",
      "MDM_PROJECT_OWNER", "INT_PROCESSOR", "REP_LEADERSHIP_VIEWER",
    ]);
    expect(audit.REQUIRED_ACTIONS.length).toBeGreaterThan(60);
  });

  it("normalizes optional emails and defaults download to true", () => {
    expect(audit.normalizeOptions({
      userEmails: [" User@CTIN.vn ", "user@ctin.vn", "", 12],
    })).toEqual({ userEmails: ["user@ctin.vn"], download: true });
    expect(audit.normalizeOptions({ download: false })).toEqual({ userEmails: [], download: false });
    expect(audit.normalizeOptions({ download: "false" })).toEqual({ userEmails: [], download: true });
  });
});
```

Note the last assertion: a non-boolean `download` value must not accidentally disable the default — only literal `false` opts out.

- [ ] **Step 3: Run the focused test and verify the module is missing**

Run:

```powershell
npm test -- --runInBand test/docs/sharepoint/TssPermissionAudit.test.ts
```

Expected: FAIL with `Cannot find module '.../audit-tss-permissions.js'`.

- [ ] **Step 4: Create the minimal IIFE, full baselines, and normalized options**

Create `.docs/knowledge/sharepoint/ADM/permission/audit-tss-permissions.js` beginning with the IIFE shell, `SITE_URL`, `SHAREPOINT_ORIGIN`, `LISTS` (same six list titles as the MDM script), `ALLOWED_CATEGORIES`, the full `REQUIRED_ACTIONS` array (copied from Step 1), and `EXPECTED_PERMISSION_SETS` (one frozen array per Permission Set code, copied from Step 1's `PERMISSION_SET_ACTIONS`).

`normalizeOptions` differs from the MDM script only in the `download` default:

```js
function normalizeOptions(rawOptions) {
  var raw = rawOptions || {};
  var seen = {};
  var userEmails = [];
  (Array.isArray(raw.userEmails) ? raw.userEmails : []).forEach(function(value) {
    var email = normalizeKey(value);
    if (email && !seen[email]) {
      seen[email] = true;
      userEmails.push(email);
    }
  });
  return { userEmails: userEmails, download: raw.download !== false };
}
```

`auditTssPermissions` starts as a placeholder throwing `TSS_PERMISSION_AUDIT_NOT_IMPLEMENTED`, exported alongside the baselines through `module.exports`, matching the MDM script's Task 1 shape.

- [ ] **Step 5: Run the contract test and verify it passes**

Run the same focused Jest command. Expected: PASS for both tests.

- [ ] **Step 6: Verify Task 1**

Confirm only the two intended new files exist for implementation work. Leave all changes unstaged.

### Task 2: Implement catalog and Permission Set audits across every category

**Files:**
- Modify: `.docs/knowledge/sharepoint/ADM/permission/audit-tss-permissions.js`
- Modify: `test/docs/sharepoint/TssPermissionAudit.test.ts`

- [ ] **Step 1: Add failing catalog audit tests spanning multiple categories**

```ts
it("fails a missing action in a non-MDM category and warns on unknown actions", () => {
  const withoutReportExport = audit.REQUIRED_ACTIONS.filter((code: string) => code !== "report.export");
  const catalog = audit.buildCatalogAudit([
    ...withoutReportExport.map((ActionCode: string, index: number) => ({ Id: index + 1, ActionCode })),
    { Id: 999, ActionCode: "custom.experimental.flag" },
  ]);
  expect(catalog.findings).toEqual(expect.arrayContaining([
    expect.objectContaining({ severity: "fail", code: "TSS_ACTION_MISSING", actionCode: "report.export" }),
    expect.objectContaining({ severity: "warning", code: "TSS_ACTION_CUSTOM", actionCode: "custom.experimental.flag" }),
  ]));
});
```

- [ ] **Step 2: Add failing Permission Set / mapping tests, including an unknown set**

```ts
it("warns on a live Permission Set outside the 9-set baseline instead of ignoring it", () => {
  const result = audit.buildPermissionSetAudit(
    [{ Id: 50, PermissionSetCode: "CUSTOM_ROLE" }],
    [{ Id: 1, PermissionSetId: { Id: 50, PermissionSetCode: "CUSTOM_ROLE" }, PermissionActionId: { Id: 1, ActionCode: "ticket.read" } }]
  );
  expect(result.findings.some((item: any) => item.code === "TSS_PERMISSION_SET_CUSTOM" && item.permissionSetCode === "CUSTOM_ROLE")).toBe(true);
});

it("fails when a baseline set is missing any of its full expected action list, not just an MDM subset", () => {
  const result = audit.buildPermissionSetAudit(
    [{ Id: 10, PermissionSetCode: "REP_LEADERSHIP_VIEWER" }],
    [{ Id: 1, PermissionSetId: { Id: 10, PermissionSetCode: "REP_LEADERSHIP_VIEWER" }, PermissionActionId: { Id: 1, ActionCode: "report.view" } }]
  );
  expect(result.findings).toEqual(expect.arrayContaining([
    expect.objectContaining({ severity: "fail", code: "TSS_PERMISSION_MAPPING_MISSING", permissionSetCode: "REP_LEADERSHIP_VIEWER", actionCode: "report.kpi.view" }),
  ]));
});
```

- [ ] **Step 3: Run and verify failure (missing exports)**

Run the focused Jest command. Expected: FAIL — `buildCatalogAudit` / `buildPermissionSetAudit` not exported yet.

- [ ] **Step 4: Implement `buildCatalogAudit` and `buildPermissionSetAudit` without a category/relevance filter**

Port the MDM script's `finding`, `buildCatalogAudit`, `buildPermissionSetAudit`, `lookupId`, `lookupCode` helpers, with two behavioral changes:

- `buildCatalogAudit` compares against the full `REQUIRED_ACTIONS` (all categories) instead of a `mdm.*`-prefixed subset; any live action not in `REQUIRED_ACTIONS` is `TSS_ACTION_CUSTOM` (warning), any required action missing/duplicated is `TSS_ACTION_MISSING` / `TSS_ACTION_DUPLICATE` (fail) — drop the `isMdmAction` prefix filter entirely.
- `buildPermissionSetAudit` compares a set's **entire** live action list against its full baseline in `EXPECTED_PERMISSION_SETS` (not just an `mdm.*` slice); a live Permission Set code absent from the 9-code baseline produces `TSS_PERMISSION_SET_CUSTOM` (warning) instead of being silently skipped; a baseline set missing entirely is `TSS_PERMISSION_SET_MISSING` (fail, unchanged from MDM script).

- [ ] **Step 5: Run focused tests and verify Task 2 passes**

Expected: catalog and Permission Set tests PASS.

### Task 3: Audit every active Assignment and evaluate effective users across all categories

**Files:**
- Modify: `.docs/knowledge/sharepoint/ADM/permission/audit-tss-permissions.js`
- Modify: `test/docs/sharepoint/TssPermissionAudit.test.ts`

- [ ] **Step 1: Write failing Assignment integrity tests with no relevance filter**

```ts
it("validates every active Assignment regardless of category, not just MDM-relevant ones", () => {
  const result = audit.buildAssignmentAudit({
    assignments: [{
      Id: 5, PrincipalKey: "", PrincipalType: "User", IsActive: true,
      PermissionSetId: { Id: 20, PermissionSetCode: "REP_LEADERSHIP_VIEWER" },
      DataScopeJson: '{"scopeType":"All"}',
    }],
    permissionSetsById: { 20: { code: "REP_LEADERSHIP_VIEWER", actionCodes: ["report.view"] } },
    teams: [], teamMembers: [],
  });
  expect(result.findings).toEqual(expect.arrayContaining([
    expect.objectContaining({ severity: "fail", code: "TSS_ASSIGNMENT_PRINCIPAL_MISSING", itemId: 5 }),
  ]));
});
```

- [ ] **Step 2: Write failing multi-category effective-permission union test**

```ts
it("unions granted actions from Assignments in two different categories for the same user", () => {
  const result = audit.evaluatePrincipalPermissions({
    assignments: [
      { id: 1, principalKey: "lead@ctin.vn", principalType: "User", isActive: true, valid: true, permissionSetId: 30, permissionSetCode: "ADM_COORDINATOR" },
      { id: 2, principalKey: "lead@ctin.vn", principalType: "User", isActive: true, valid: true, permissionSetId: 31, permissionSetCode: "TKT_TEAM_LEAD" },
    ],
    permissionSetsById: {
      30: { code: "ADM_COORDINATOR", actionCodes: audit.EXPECTED_PERMISSION_SETS.ADM_COORDINATOR },
      31: { code: "TKT_TEAM_LEAD", actionCodes: audit.EXPECTED_PERMISSION_SETS.TKT_TEAM_LEAD },
    },
    supportTeamPrincipals: { emailsByTeamCode: {}, teamCodesByEmail: {} },
    userEmails: [],
  });
  const principal = result.principals.find((item: any) => item.principalKey === "lead@ctin.vn");
  expect(principal.grantedActions).toEqual(expect.arrayContaining(["adm.team.manage", "ticket.assign"]));
});
```

- [ ] **Step 3: Run and verify missing functions fail**

Expected: FAIL — `buildAssignmentAudit`, `resolveSupportTeamPrincipals`, `evaluatePrincipalPermissions` not yet exported from the new file.

- [ ] **Step 4: Implement `resolveSupportTeamPrincipals` and `buildAssignmentAudit` without the MDM relevance filter**

Port directly from the MDM script: `assignmentIdentity`, `resolveSupportTeamPrincipals` are unchanged (they never depended on category). `buildAssignmentAudit` drops `isMdmRelevantSet`/`relevant` entirely — every active Assignment is validated: non-empty `PrincipalKey`, valid `PrincipalType`, resolvable Permission Set, valid Data Scope, SupportTeam existence/activity, duplicate-identity detection, M365Group informational rows. Use `TSS_ASSIGNMENT_*` and `TSS_SUPPORT_TEAM_*` finding codes (renamed from `MDM_*`).

- [ ] **Step 5: Implement `evaluatePrincipalPermissions` as a full union, and `combineScopes` (unchanged)**

Port `combineScopes` verbatim. `evaluatePrincipalPermissions` differs from the MDM version only in dropping the `isMdmAction` filter when unioning `granted` actions from a Permission Set's live `actionCodes`, and expanding `expected` from `EXPECTED_PERMISSION_SETS[assignment.permissionSetCode]` (full set) instead of `EXPECTED_MDM_PERMISSION_SETS`. Everything else (missing/additional actions, effective scope, `TSS_EFFECTIVE_ACTION_MISSING` finding) mirrors the MDM script with renamed finding codes.

- [ ] **Step 6: Run focused tests and verify Task 3 passes**

Expected: Assignment, SupportTeam, multi-category union, and M365Group tests PASS.

### Task 4: Add read-only SharePoint transport, schema preflight, and pagination

**Files:**
- Modify: `.docs/knowledge/sharepoint/ADM/permission/audit-tss-permissions.js`
- Modify: `test/docs/sharepoint/TssPermissionAudit.test.ts`

- [ ] **Step 1: Port transport tests from the MDM script's Task 4, retargeted at the new module**

Reuse the MDM script's GET-only assertion, pagination continuation test, and `PAGING_CONTINUATION_LOOP` test verbatim (same six-list snapshot shape), just requiring `audit-tss-permissions.js` and calling `auditTssPermissions()`.

- [ ] **Step 2: Run and verify the placeholder audit fails**

Expected: FAIL with `TSS_PERMISSION_AUDIT_NOT_IMPLEMENTED`.

- [ ] **Step 3: Implement `requestUrl`, `assertTargetOrigin`, `spGet`, `getAllListItems`, `getListFields` — copied verbatim from the MDM script**

These have no category dependency; port them unchanged aside from the error-message prefix (`TSS_PERMISSION_AUDIT_WRONG_ORIGIN` instead of `MDM_PERMISSION_AUDIT_WRONG_ORIGIN`).

- [ ] **Step 4: Implement `preflightSchema` and `loadSnapshot` against the same six required-field contracts**

`REQUIRED_FIELDS` is identical to the MDM script's (same six lists, same fields) — no per-category field differences exist since the audit reads the full lists either way. Port `preflightSchema` and `loadSnapshot` unchanged.

- [ ] **Step 5: Compose the pure pipeline in `auditTssPermissions`**

Replace the placeholder with normalize → assert origin → preflight → load snapshot → `buildCatalogAudit` → `buildPermissionSetAudit` → `buildAssignmentAudit` → `evaluatePrincipalPermissions` → preliminary report object. No console/download yet.

- [ ] **Step 6: Run focused tests and verify Task 4 passes**

Expected: GET-only, pagination, loop detection, and prior pure tests PASS.

### Task 5: Build the final report, console output (with per-category breakdown), default-on JSON download, and fatal partial report

**Files:**
- Modify: `.docs/knowledge/sharepoint/ADM/permission/audit-tss-permissions.js`
- Modify: `test/docs/sharepoint/TssPermissionAudit.test.ts`

- [ ] **Step 1: Write failing status-precedence and default-download tests**

```ts
it("downloads automatically when download option is omitted", async () => {
  // mock fetch for a fully passing six-list snapshot, plus document/URL/Blob mocks
  const created: string[] = [];
  (globalThis as any).document = { createElement: () => ({ click: jest.fn(), remove: jest.fn() }), body: { appendChild: jest.fn(), removeChild: jest.fn() } };
  (globalThis as any).URL.createObjectURL = jest.fn((blob: any) => { created.push("blob"); return "blob:mock"; });
  (globalThis as any).URL.revokeObjectURL = jest.fn();
  await audit.auditTssPermissions();
  expect(created.length).toBe(1);
});
```

Also port the MDM script's Pass/Warning/Fail precedence test and the fatal-preflight-partial-report test verbatim, retargeted at `TSS_PERMISSION_AUDIT_PREFLIGHT_FAILED`.

- [ ] **Step 2: Run and verify the download-default test fails (no implementation yet)**

Expected: FAIL — `buildAuditReport`/`downloadAuditReport` not implemented or not wired to `download: true` default.

- [ ] **Step 3: Implement `buildAuditReport` — same shape as the MDM script**

Identical fields (`metadata`, `summary`, `preflight`, `catalog`, `permissionSets`, `assignments`, `principals`, `m365Groups`, `documentationDifferences`, `findings`); `metadata.siteUrl` still points at `https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat`.

- [ ] **Step 4: Implement `logAuditReport` with an added per-category findings table**

Reuse the MDM script's console structure; add one derived table grouping `findings` by category, inferred from each finding's `actionCode` prefix (`code.split(".")[0]`, uppercased) or `permissionSetCode` when no `actionCode` is present. Guard every console call so it degrades gracefully without a console.

- [ ] **Step 5: Implement `downloadAuditReport` and wire the default-on `download` behavior**

Port the MDM script's `downloadAuditReport` (Blob/anchor/`URL.createObjectURL`/timestamp) unchanged, filename prefix `tss-permission-audit-`. In `auditTssPermissions`, call it whenever `options.download !== false` (i.e., the normalized default of `true`), wrapped in `try/catch` that logs a console warning on failure (e.g., no DOM available) instead of throwing — a missing download capability must never fail an otherwise-passing audit.

- [ ] **Step 6: Attach partial reports to fatal errors, seed the one known documentation difference**

Same pattern as the MDM script: wrap the pipeline, attach `error.report` on fatal failure, rethrow. Seed `documentationDifferences` with the one carried-forward SRS wording note from the design doc §8.4.

- [ ] **Step 7: Export the final test surface and run focused tests**

Ensure `module.exports` includes every function named in the design spec's §15 list. Run the focused Jest command. Expected: all tests PASS.

### Task 6: Final verification and handoff

**Files:**
- Verify: `.docs/knowledge/sharepoint/ADM/permission/audit-tss-permissions.js`
- Verify: `test/docs/sharepoint/TssPermissionAudit.test.ts`
- Verify: `docs/superpowers/specs/2026-08-27-full-site-permission-audit-script-design.md`
- Verify: `docs/superpowers/plans/2026-08-27-full-site-permission-audit-script.md`

- [ ] **Step 1: Run the complete focused audit test file**

```powershell
npm test -- --runInBand test/docs/sharepoint/TssPermissionAudit.test.ts
```

Expected: exit code 0, all tests PASS.

- [ ] **Step 2: Run a syntax check on the browser script**

```powershell
node --check .docs/knowledge/sharepoint/ADM/permission/audit-tss-permissions.js
```

Expected: exit code 0, no output.

- [ ] **Step 3: Verify the read-only boundary mechanically**

```powershell
rg -n "contextinfo|X-RequestDigest|ensureUser|method:\s*[\"'](POST|MERGE|PATCH|DELETE)[\"']|recycle" .docs/knowledge/sharepoint/ADM/permission/audit-tss-permissions.js
```

Expected: no executable write-capable matches.

- [ ] **Step 4: Diff the embedded baseline against the live `migrate-tss-permissions.js` manifest**

Manually confirm `REQUIRED_ACTIONS`, `ALLOWED_CATEGORIES`, and `EXPECTED_PERMISSION_SETS` in the new script still match `ACTIONS`, `ALLOWED_CATEGORIES`, and `PERMISSION_SET_ACTIONS` in `migrate-tss-permissions.js` exactly (same codes, same per-set action lists). Record any intentional drift as a comment; there should be none at handoff time.

- [ ] **Step 5: Inspect Git changes**

Run `git status --short` for the new files only. Do not stage, commit, or push.

- [ ] **Step 6: Perform live SharePoint verification when available**

On an authenticated page under `https://ctinhn.sharepoint.com`, paste the script and run:

```js
await auditTssPermissions();
```

Confirm: only GET requests fire, a JSON file downloads automatically, and the console tables agree with the returned report's `summary`. Optionally re-run with `{ userEmails: ["known-user@ctin.vn"], download: false }` to confirm the opt-out works. If no authenticated session is available, record `Live SharePoint verification not run` and do not claim the tenant configuration passed.

- [ ] **Step 7: Hand off the unstaged work**

Report the created files, focused test/syntax/read-only verification results, live verification status, and remaining risk (in particular: the manual baseline-sync responsibility from Step 4). Leave all changes unstaged for the user to review and commit manually if desired.
