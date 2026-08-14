# MDM Permission Audit Script Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and verify a self-contained, read-only SharePoint DevTools script that audits the complete MDM permission catalog, actor mappings, relevant active Assignments, Data Scope, SupportTeam-derived users, and optional user emails.

**Architecture:** Add one browser-compatible IIFE script under `.docs/knowledge/sharepoint/MDM/permission` and one focused Jest test file. Keep SharePoint transport, pure audit rules, report construction, console rendering, and optional JSON download as small named functions in the same script so it remains copy/paste friendly while still exposing pure functions through `module.exports` for TDD.

**Tech Stack:** JavaScript ES2017 browser IIFE, SharePoint REST/OData, Jest with TypeScript test files, existing Node/CommonJS test loading.

---

## File Map

- Create `.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js`: the complete read-only browser-console audit, pure evaluators, console output, and optional JSON download.
- Create `test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts`: deterministic pure-function tests plus mocked SharePoint GET/pagination/safety integration tests.
- Reference without modifying `docs/superpowers/specs/2026-08-13-mdm-permission-audit-script-design.md`.
- Reference without modifying `.docs/knowledge/sharepoint/ADM/permission/migrate-tss-permissions.js` for the canonical MDM action and Permission Set mappings.
- Reference without modifying `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js` for IIFE, REST, console, and CommonJS patterns.

### Task 1: Establish the browser/CommonJS shell and immutable baselines

**Files:**
- Create: `.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js`
- Create: `test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts`

- [ ] **Step 1: Write the failing module contract and option-normalization tests**

Create `test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts` with the initial contract:

```ts
// eslint-disable-next-line @typescript-eslint/no-var-requires
const audit = require("../../../../.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js");

describe("MDM permission audit contract", () => {
  it("defines the exact nine MDM actions and five actor baselines", () => {
    expect(audit.REQUIRED_MDM_ACTIONS).toEqual([
      "mdm.customer.view", "mdm.customer.manage",
      "mdm.project.view", "mdm.project.manage",
      "mdm.device.view", "mdm.device.manage",
      "mdm.serial.search", "mdm.serial.replace",
      "mdm.import.execute",
    ]);
    expect(Object.keys(audit.EXPECTED_MDM_PERMISSION_SETS)).toEqual([
      "TKT_DISPATCHER", "TKT_TEAM_LEAD", "TKT_SUPPORT_ENGINEER",
      "MDM_PROJECT_OWNER", "INT_PROCESSOR",
    ]);
  });

  it("normalizes optional emails and enables download only for true", () => {
    expect(audit.normalizeOptions({
      userEmails: [" User@CTIN.vn ", "user@ctin.vn", "", 12],
      download: "true",
    })).toEqual({ userEmails: ["user@ctin.vn"], download: false });
    expect(audit.normalizeOptions({ download: true })).toEqual({ userEmails: [], download: true });
  });
});
```

- [ ] **Step 2: Run the focused test and verify the module is missing**

Run:

```powershell
npm test -- --runInBand test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts
```

Expected: FAIL with `Cannot find module '../../../../.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js'`.

- [ ] **Step 3: Create the minimal IIFE, baselines, and normalized options**

Create `.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js` beginning with:

```js
/**
 * Read-only MDM permission audit for CTIN-TSS SharePoint.
 *
 * Usage:
 *   await auditMdmPermissions();
 *   await auditMdmPermissions({ userEmails: ["user@ctin.vn"], download: true });
 */
(function initMdmPermissionAudit(globalObject) {
  "use strict";

  var SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";
  var SHAREPOINT_ORIGIN = "https://ctinhn.sharepoint.com";
  var MDM_ACTION_PREFIX = "mdm.";
  var LISTS = Object.freeze({
    actions: "TSS_PermissionActions",
    permissionSets: "TSS_PermissionSets",
    mappings: "TSS_PermissionSetActions",
    assignments: "TSS_PermissionAssignments",
    teams: "TSS_SupportTeams",
    teamMembers: "TSS_TeamMembers"
  });
  var REQUIRED_MDM_ACTIONS = Object.freeze([
    "mdm.customer.view", "mdm.customer.manage",
    "mdm.project.view", "mdm.project.manage",
    "mdm.device.view", "mdm.device.manage",
    "mdm.serial.search", "mdm.serial.replace",
    "mdm.import.execute"
  ]);
  var EXPECTED_MDM_PERMISSION_SETS = Object.freeze({
    TKT_DISPATCHER: Object.freeze([
      "mdm.customer.view", "mdm.customer.manage", "mdm.project.view",
      "mdm.project.manage", "mdm.device.view", "mdm.device.manage",
      "mdm.import.execute"
    ]),
    TKT_TEAM_LEAD: Object.freeze([
      "mdm.customer.view", "mdm.project.view", "mdm.device.view"
    ]),
    TKT_SUPPORT_ENGINEER: Object.freeze([
      "mdm.customer.view", "mdm.project.view", "mdm.device.view",
      "mdm.device.manage", "mdm.serial.search", "mdm.serial.replace"
    ]),
    MDM_PROJECT_OWNER: Object.freeze([
      "mdm.customer.view", "mdm.customer.manage", "mdm.project.view",
      "mdm.project.manage", "mdm.device.view", "mdm.device.manage",
      "mdm.serial.search"
    ]),
    INT_PROCESSOR: Object.freeze([
      "mdm.customer.view", "mdm.project.view", "mdm.device.view",
      "mdm.serial.search"
    ])
  });

  function normalizeText(value) {
    return typeof value === "string" ? value.trim() : "";
  }

  function normalizeKey(value) {
    return normalizeText(value).toLowerCase();
  }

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
    return { userEmails: userEmails, download: raw.download === true };
  }

  async function auditMdmPermissions() {
    throw new Error("MDM_PERMISSION_AUDIT_NOT_IMPLEMENTED");
  }

  globalObject.auditMdmPermissions = auditMdmPermissions;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      REQUIRED_MDM_ACTIONS: REQUIRED_MDM_ACTIONS,
      EXPECTED_MDM_PERMISSION_SETS: EXPECTED_MDM_PERMISSION_SETS,
      normalizeOptions: normalizeOptions,
      auditMdmPermissions: auditMdmPermissions
    };
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
```

- [ ] **Step 4: Run the contract test and verify it passes**

Run the same focused Jest command. Expected: PASS for both initial tests.

- [ ] **Step 5: Verify Task 1**

Confirm only the two intended new files exist for implementation work. Leave all changes unstaged.

### Task 2: Implement Data Scope, catalog, and Permission Set pure audits

**Files:**
- Modify: `.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js`
- Modify: `test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts`

- [ ] **Step 1: Add failing Data Scope compatibility tests**

Add tests covering the runtime contract:

```ts
describe("MDM Data Scope validation", () => {
  it("accepts valid keyed and unkeyed scopes", () => {
    expect(audit.validateDataScope('{"scopeType":"Project","keys":[" P1 ","p1","P2"]}'))
      .toMatchObject({ valid: true, normalized: { scopeType: "Project", keys: ["P1", "P2"] } });
    expect(audit.validateDataScope('{"scopeType":"All"}'))
      .toMatchObject({ valid: true, normalized: { scopeType: "All" } });
  });

  it("rejects missing keyed values and unexpected unkeyed values", () => {
    expect(audit.validateDataScope('{"scopeType":"Customer","keys":[]}'))
      .toMatchObject({ valid: false, code: "MISSING_KEYS" });
    expect(audit.validateDataScope('{"scopeType":"Own","keys":["x"]}'))
      .toMatchObject({ valid: false, code: "UNEXPECTED_KEYS" });
  });

  it("normalizes a SharePoint rich-text JSON wrapper with a warning", () => {
    expect(audit.validateDataScope('<div>{&quot;scopeType&quot;:&quot;All&quot;}</div>'))
      .toMatchObject({ valid: true, normalizedFromRichText: true });
  });
});
```

- [ ] **Step 2: Add failing catalog and mapping classification tests**

Use fixtures with `{ Id, ActionCode }`, `{ Id, PermissionSetCode }`, and expanded mapping lookups. Assert:

```ts
it("fails missing required rights and only warns about extra mdm rights", () => {
  const catalog = audit.buildCatalogAudit([
    ...audit.REQUIRED_MDM_ACTIONS.slice(1).map((ActionCode: string, index: number) => ({ Id: index + 1, ActionCode })),
    { Id: 99, ActionCode: "mdm.custom.view" },
  ]);
  expect(catalog.findings).toEqual(expect.arrayContaining([
    expect.objectContaining({ severity: "fail", code: "MDM_ACTION_MISSING", actionCode: "mdm.customer.view" }),
    expect.objectContaining({ severity: "warning", code: "MDM_ACTION_CUSTOM", actionCode: "mdm.custom.view" }),
  ]));
});

it("ignores non-MDM mappings when comparing cross-module sets", () => {
  const result = audit.buildPermissionSetAudit(
    [{ Id: 10, PermissionSetCode: "TKT_TEAM_LEAD" }],
    [
      { Id: 1, PermissionSetId: { Id: 10, PermissionSetCode: "TKT_TEAM_LEAD" }, PermissionActionId: { Id: 1, ActionCode: "mdm.customer.view" } },
      { Id: 2, PermissionSetId: { Id: 10, PermissionSetCode: "TKT_TEAM_LEAD" }, PermissionActionId: { Id: 2, ActionCode: "ticket.read" } },
    ]
  );
  expect(result.findings.some((item: any) => item.actionCode === "ticket.read")).toBe(false);
});
```

- [ ] **Step 3: Run the new tests and verify missing exports fail**

Run the focused Jest command. Expected: FAIL because `validateDataScope`, `buildCatalogAudit`, and `buildPermissionSetAudit` are not exported.

- [ ] **Step 4: Implement rich-text normalization and runtime-compatible scope validation**

Add constants for supported scope types and implement:

```js
var KEYED_SCOPE_TYPES = Object.freeze(["Region", "Team", "Project", "Customer"]);
var UNKEYED_SCOPE_TYPES = Object.freeze(["All", "Own", "Assigned", "Participating"]);

function decodeHtmlEntities(value) {
  return value.replace(/&quot;/gi, '"').replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#x([0-9a-f]+);/gi, function(_, hex) { return String.fromCharCode(parseInt(hex, 16)); })
    .replace(/&#(\d+);/g, function(_, decimal) { return String.fromCharCode(parseInt(decimal, 10)); });
}

function normalizeScopeSource(rawValue) {
  var raw = typeof rawValue === "string" ? rawValue : "";
  var trimmed = raw.trim();
  var match = trimmed.match(/^<div\b[^>]*>([\s\S]*)<\/div>$/i);
  return match
    ? { value: decodeHtmlEntities(match[1]).trim(), normalizedFromRichText: true }
    : { value: raw, normalizedFromRichText: false };
}

function validateDataScope(rawValue) {
  var source = normalizeScopeSource(rawValue);
  if (!source.value.trim()) return { valid: false, code: "EMPTY_JSON" };
  var parsed;
  try { parsed = JSON.parse(source.value); }
  catch (_error) { return { valid: false, code: "INVALID_JSON" }; }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { valid: false, code: "INVALID_SHAPE" };
  var scopeType = parsed.scopeType;
  var isKeyed = KEYED_SCOPE_TYPES.indexOf(scopeType) >= 0;
  var isUnkeyed = UNKEYED_SCOPE_TYPES.indexOf(scopeType) >= 0;
  if (!isKeyed && !isUnkeyed) return { valid: false, code: "UNKNOWN_SCOPE_TYPE" };
  if (isUnkeyed && Object.prototype.hasOwnProperty.call(parsed, "keys")) return { valid: false, code: "UNEXPECTED_KEYS" };
  if (isUnkeyed) return { valid: true, normalized: { scopeType: scopeType }, normalizedFromRichText: source.normalizedFromRichText };
  if (!Array.isArray(parsed.keys) || parsed.keys.some(function(key) { return typeof key !== "string"; })) return { valid: false, code: "INVALID_KEYS" };
  var seen = {};
  var keys = parsed.keys.map(function(key) { return key.trim(); }).filter(function(key) {
    var normalized = key.toLowerCase();
    if (!key || seen[normalized]) return false;
    seen[normalized] = true;
    return true;
  });
  if (!keys.length) return { valid: false, code: "MISSING_KEYS" };
  return { valid: true, normalized: { scopeType: scopeType, keys: keys }, normalizedFromRichText: source.normalizedFromRichText };
}
```

- [ ] **Step 5: Implement deterministic catalog and Permission Set audits**

Implement `finding`, `buildCatalogAudit`, and `buildPermissionSetAudit` so they return normalized rows plus `findings`. Required behavior:

```js
function finding(severity, code, message, details) {
  return Object.assign({ severity: severity, code: code, message: message }, details || {});
}

function buildCatalogAudit(actionItems) {
  var byCode = {};
  (actionItems || []).forEach(function(item) {
    var code = normalizeText(item.ActionCode || item.Title);
    if (code) (byCode[code] || (byCode[code] = [])).push(item);
  });
  var findings = [];
  REQUIRED_MDM_ACTIONS.forEach(function(code) {
    if (!byCode[code]) findings.push(finding("fail", "MDM_ACTION_MISSING", "Thiếu MDM action bắt buộc.", { actionCode: code, listTitle: LISTS.actions }));
    else if (byCode[code].length > 1) findings.push(finding("fail", "MDM_ACTION_DUPLICATE", "MDM action bắt buộc bị trùng.", { actionCode: code, listTitle: LISTS.actions }));
  });
  Object.keys(byCode).filter(function(code) { return code.indexOf(MDM_ACTION_PREFIX) === 0 && REQUIRED_MDM_ACTIONS.indexOf(code) < 0; })
    .forEach(function(code) { findings.push(finding("warning", "MDM_ACTION_CUSTOM", "Có MDM action ngoài baseline.", { actionCode: code, listTitle: LISTS.actions })); });
  return { byCode: byCode, findings: findings };
}
```

`buildPermissionSetAudit` must resolve expanded lookups, keep all actions per set for later evaluation, compare only `mdm.*`, fail missing baseline sets/mappings/broken lookups, and warn duplicate/custom MDM mappings. Add all new functions to `module.exports`.

- [ ] **Step 6: Run focused tests and verify Task 2 passes**

Expected: all Data Scope, catalog, and mapping tests PASS.

### Task 3: Audit MDM-relevant Assignments and evaluate effective users

**Files:**
- Modify: `.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js`
- Modify: `test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts`

- [ ] **Step 1: Write failing relevance and Assignment integrity tests**

Add fixtures proving:

```ts
it("does not false-fail a defective non-MDM assignment", () => {
  const result = audit.buildAssignmentAudit({
    assignments: [{ Id: 1, PrincipalKey: "", PrincipalType: "User", IsActive: true, DataScopeJson: "bad" }],
    permissionSetsById: { 20: { code: "REP_LEADERSHIP_VIEWER", actionCodes: ["report.view"] } },
    teams: [], teamMembers: [],
  });
  expect(result.findings.some((item: any) => item.severity === "fail")).toBe(false);
});

it("fails invalid MDM scope and inactive SupportTeam references", () => {
  const result = audit.buildAssignmentAudit({
    assignments: [{
      Id: 7, PrincipalKey: "TEAM-NORTH", PrincipalType: "SupportTeam", IsActive: true,
      PermissionSetId: { Id: 10, PermissionSetCode: "TKT_SUPPORT_ENGINEER" },
      DataScopeJson: '{"scopeType":"Project","keys":[]}',
    }],
    permissionSetsById: { 10: { code: "TKT_SUPPORT_ENGINEER", actionCodes: ["mdm.device.view"] } },
    teams: [{ Id: 30, TeamCode: "TEAM-NORTH", IsActive: false }], teamMembers: [],
  });
  expect(result.findings).toEqual(expect.arrayContaining([
    expect.objectContaining({ severity: "fail", code: "MDM_ASSIGNMENT_SCOPE_INVALID", itemId: 7 }),
    expect.objectContaining({ severity: "fail", code: "MDM_SUPPORT_TEAM_INACTIVE", principalKey: "team-north" }),
  ]));
});
```

- [ ] **Step 2: Write failing effective principal and M365Group tests**

Add tests where one email has a direct `TKT_TEAM_LEAD` Assignment and membership in a team assigned `TKT_SUPPORT_ENGINEER`. Assert the granted action union includes both sets, expected actions are the union of both baselines, and source IDs are retained. Add an M365Group Assignment assertion:

```ts
expect(result.m365Groups[0]).toMatchObject({
  principalKey: "group-object-id",
  decision: "indeterminate"
});
```

- [ ] **Step 3: Run focused tests and verify missing functions fail**

Expected: FAIL because `buildAssignmentAudit`, `resolveSupportTeamPrincipals`, and `evaluatePrincipalPermissions` are missing.

- [ ] **Step 4: Implement MDM relevance, Assignment identity, and SupportTeam expansion**

Implement these rules:

```js
function isMdmRelevantSet(setCode, actionCodes) {
  return Object.prototype.hasOwnProperty.call(EXPECTED_MDM_PERMISSION_SETS, setCode) ||
    (actionCodes || []).some(function(code) { return code.indexOf(MDM_ACTION_PREFIX) === 0; });
}

function assignmentIdentity(assignment, resolvedSetCode, normalizedScope) {
  return [
    normalizeText(assignment.PrincipalType),
    normalizeKey(assignment.PrincipalKey || assignment.Title),
    resolvedSetCode,
    JSON.stringify(normalizedScope || null)
  ].join("|");
}
```

`buildAssignmentAudit` must:

- include inactive and out-of-scope counts;
- Fail invalid fields/scope only for MDM-relevant active rows;
- resolve Permission Set code from the expanded lookup;
- match SupportTeam `PrincipalKey` to active `TeamCode` case-insensitively;
- warn duplicate relevant identities and active teams without readable members;
- return normalized relevant Assignments, `m365Groups`, and findings.

`resolveSupportTeamPrincipals` must build `email -> active TeamCode[]` from `TSS_TeamMembers` expanded `TeamId` and `EmployeeId/EMail`, ignoring inactive teams and empty emails.

- [ ] **Step 5: Implement effective action and scope union**

`evaluatePrincipalPermissions` must:

- build the user set from direct relevant User Assignments, SupportTeam members, and normalized option emails;
- combine relevant direct and team Assignments;
- union live `mdm.*` action mappings;
- union baseline expected actions for assigned baseline sets;
- exclude invalid scopes as grant sources;
- combine `All`, keyed scopes, and dynamic scopes deterministically;
- return granted, expected, missing, additional, sources, effective scope, issues, and findings per user;
- preserve M365Group rows as separate `indeterminate` output only.

Export all new functions through `module.exports`.

- [ ] **Step 6: Run focused tests and verify Task 3 passes**

Expected: all Assignment, SupportTeam, principal-union, and M365Group tests PASS.

### Task 4: Add read-only SharePoint transport, schema preflight, and pagination

**Files:**
- Modify: `.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js`
- Modify: `test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts`

- [ ] **Step 1: Write failing GET-only and pagination integration tests**

Add a `jsonResponse` helper and mock `global.fetch`. Return field metadata for all six `/fields` calls and minimal `value` arrays for list item calls. Add one first page with `@odata.nextLink` and one continuation page. Assert:

```ts
const result = await audit.auditMdmPermissions();
expect(result.metadata.readOnly).toBe(true);
expect(result.metadata.complete).toBe(true);
expect(fetchImpl.mock.calls.some(([url]: [string]) => url.includes("contextinfo"))).toBe(false);
expect(fetchImpl.mock.calls.every(([, init]: [string, RequestInit | undefined]) =>
  !init || !init.method || init.method === "GET"
)).toBe(true);
expect(fetchImpl.mock.calls.some(([url]: [string]) => url.includes("continuation-page"))).toBe(true);
```

Add a second test where the same continuation URL repeats and expect rejection containing `PAGING_CONTINUATION_LOOP`.

- [ ] **Step 2: Run focused tests and verify the placeholder audit fails**

Expected: FAIL with `MDM_PERMISSION_AUDIT_NOT_IMPLEMENTED`.

- [ ] **Step 3: Implement request and pagination helpers**

Add:

```js
function assertTargetOrigin() {
  if (globalObject.location && globalObject.location.origin !== SHAREPOINT_ORIGIN) {
    throw new Error("MDM_PERMISSION_AUDIT_WRONG_ORIGIN: Open " + SITE_URL + " and run the script again.");
  }
}

function requestUrl(relativeOrAbsolute) {
  return /^https?:\/\//i.test(relativeOrAbsolute)
    ? relativeOrAbsolute
    : SITE_URL + "/_api/web/" + relativeOrAbsolute;
}

async function spGet(relativeOrAbsolute) {
  var response = await globalObject.fetch(requestUrl(relativeOrAbsolute), {
    method: "GET",
    headers: { Accept: "application/json;odata=nometadata" }
  });
  var text = await response.text();
  if (!response.ok) throw new Error("HTTP " + response.status + " " + response.statusText + ": " + text.slice(0, 1000));
  return text && text.trim() ? JSON.parse(text) : null;
}

async function getAllListItems(listTitle, select, expand, filter) {
  var query = ["$top=200"];
  if (select) query.push("$select=" + select);
  if (expand) query.push("$expand=" + expand);
  if (filter) query.push("$filter=" + filter);
  var url = "lists/getByTitle('" + String(listTitle).replace(/'/g, "''") + "')/items?" + query.join("&");
  var rows = [];
  var seen = {};
  while (url) {
    var absolute = requestUrl(url);
    if (seen[absolute]) throw new Error("PAGING_CONTINUATION_LOOP: " + absolute);
    seen[absolute] = true;
    var payload = await spGet(url);
    rows = rows.concat((payload && (payload.value || (payload.d && payload.d.results))) || []);
    url = payload && (payload["@odata.nextLink"] || payload["odata.nextLink"] || (payload.d && payload.d.__next));
  }
  return rows;
}
```

- [ ] **Step 4: Implement six-list schema preflight and snapshot loading**

Define exact required fields and `$select`/`$expand` contracts for each list. Preflight each list through `/fields?$select=InternalName` and return:

```js
{
  valid: missing.length === 0,
  checkedLists: Object.keys(requiredFieldsByList),
  missing: missing
}
```

If invalid, throw `MDM_PERMISSION_AUDIT_PREFLIGHT_FAILED` before item evaluation. Load item snapshots using explicit lookup children:

- Assignments: `PermissionSetId/Id`, `/PermissionSetCode`, `/Title` with `$expand=PermissionSetId`.
- Mappings: both Permission Set and Permission Action child fields with both expands.
- Team members: `TeamId/Id`, `EmployeeId/Id`, `/Title`, `/EMail` with both expands.

- [ ] **Step 5: Compose the pure audit pipeline in `auditMdmPermissions`**

Replace the placeholder with an implementation that normalizes options, validates origin, preflights, loads the snapshot, calls each pure audit stage, and returns a preliminary report object. Do not add console rendering or download yet.

- [ ] **Step 6: Run focused tests and verify Task 4 passes**

Expected: GET-only, pagination, loop detection, and prior pure tests PASS.

### Task 5: Build the final report, console output, fatal partial report, and JSON download

**Files:**
- Modify: `.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js`
- Modify: `test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts`

- [ ] **Step 1: Write failing status precedence and download tests**

Add tests that call `buildAuditReport` with Pass-only, Warning, and Fail findings and assert `PASS`, `WARNING`, and `FAIL` precedence. Mock `document.createElement`, `URL.createObjectURL`, and `URL.revokeObjectURL`; run with `{ download: true }` and assert the serialized JSON parses to the same report returned by the function.

- [ ] **Step 2: Write a failing fatal preflight partial-report test**

Mock one required list field call as HTTP 403. Assert rejection:

```ts
await expect(audit.auditMdmPermissions()).rejects.toMatchObject({
  message: expect.stringContaining("MDM_PERMISSION_AUDIT_PREFLIGHT_FAILED"),
  report: expect.objectContaining({
    metadata: expect.objectContaining({ readOnly: true, complete: false })
  })
});
```

- [ ] **Step 3: Implement deterministic report construction**

Implement:

```js
function buildAuditReport(input) {
  var findings = (input.findings || []).slice();
  var failCount = findings.filter(function(item) { return item.severity === "fail"; }).length;
  var warningCount = findings.filter(function(item) { return item.severity === "warning"; }).length;
  var passCount = findings.filter(function(item) { return item.severity === "pass"; }).length;
  return {
    metadata: {
      runAt: input.runAt || new Date().toISOString(),
      siteUrl: SITE_URL,
      readOnly: true,
      complete: input.complete !== false
    },
    summary: {
      status: failCount ? "FAIL" : (warningCount ? "WARNING" : "PASS"),
      failCount: failCount,
      warningCount: warningCount,
      passCount: passCount,
      principalsChecked: (input.principals || []).length
    },
    preflight: input.preflight || null,
    catalog: input.catalog || null,
    permissionSets: input.permissionSets || null,
    assignments: input.assignments || null,
    principals: input.principals || [],
    documentationDifferences: input.documentationDifferences || [],
    findings: findings
  };
}
```

Include one stable documentation warning describing the SRS overview/detail actor ambiguity, without allowing it to become a live configuration Fail.

- [ ] **Step 4: Implement console tables and optional JSON download**

Add `logAuditReport(report)` with banner, summary, action, mapping, invalid Assignment, principal, M365Group, and finding tables. Guard every console method so return behavior does not depend on console availability.

Add `downloadAuditReport(report)` using `Blob`, `URL.createObjectURL`, a temporary anchor, and a UTC timestamp stripped to digits plus `Z`. Always revoke the object URL and remove the anchor.

- [ ] **Step 5: Attach partial reports to fatal errors**

Wrap the top-level pipeline so a fatal exception receives:

```js
error.report = buildAuditReport({
  complete: false,
  preflight: partialPreflight,
  findings: [finding("fail", "MDM_PERMISSION_AUDIT_FATAL", error.message)]
});
```

Log the partial report, then rethrow the same Error. Do not convert row-level findings into thrown errors.

- [ ] **Step 6: Export the final test surface and run focused tests**

Ensure `module.exports` includes every function named in the design spec. Run the focused Jest command. Expected: all tests PASS.

### Task 6: Final verification and handoff

**Files:**
- Verify: `.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js`
- Verify: `test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts`
- Verify: `docs/superpowers/specs/2026-08-13-mdm-permission-audit-script-design.md`
- Verify: `docs/superpowers/plans/2026-08-14-mdm-permission-audit-script.md`

- [ ] **Step 1: Run the complete focused audit test file**

Run:

```powershell
npm test -- --runInBand test/docs/sharepoint/mdm/MdmPermissionAudit.test.ts
```

Expected: exit code 0 and all MDM permission audit tests PASS.

- [ ] **Step 2: Run a syntax check on the browser script**

Run:

```powershell
node --check .docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js
```

Expected: exit code 0 with no output.

- [ ] **Step 3: Verify the read-only boundary mechanically**

Run:

```powershell
rg -n "contextinfo|X-RequestDigest|ensureUser|method:\s*[\"'](POST|MERGE|PATCH|DELETE)[\"']|recycle" .docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js
```

Expected: no executable write-capable matches. Header/non-goal comments may be reviewed manually if matched.

- [ ] **Step 4: Inspect relevant Git changes and GitNexus impact**

Run `git diff --check`, then inspect `git status --short` only for the new audit/script/spec/plan files. Call GitNexus `detect_changes` with `scope: "unstaged"` and `repo: "ctin-tss"` before handoff. Do not stage, commit, or push.

- [ ] **Step 5: Perform live SharePoint verification when available**

On an authenticated page under `https://ctinhn.sharepoint.com`, paste the script and run:

```js
await auditMdmPermissions();
```

Optionally run:

```js
await auditMdmPermissions({ userEmails: ["known-user@ctin.vn"], download: true });
```

Expected: the script issues only GET requests, returns a structured report, and console tables agree with the report summary. If no authenticated session is available, record `Live SharePoint verification not run` and do not claim the tenant passed.

- [ ] **Step 6: Hand off the unstaged work**

Report the created files, focused test/syntax/read-only verification results, live verification status, and remaining risk. Leave all changes unstaged for the user to review and commit manually if desired.

