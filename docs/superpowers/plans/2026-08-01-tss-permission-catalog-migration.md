# TSS Permission Catalog Migration Implementation Plan
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

## Goal

Create a browser-console SharePoint migration helper at `.docs/knowledge/sharepoint/migrate-tss-permissions.js` that can dry-run and then idempotently create/update the CTIN-TSS permission catalog from SRS-derived documentation.

The script must migrate only:

- `TSS_PermissionActions`
- `TSS_PermissionSets`
- `TSS_PermissionSetActions`

The script must not create, update, or delete `TSS_PermissionAssignments` records.

## Architecture

The script is a single dependency-free JavaScript file, patterned after `.docs/knowledge/sharepoint/inspect-tss-sharepoint-schema.js`.

It runs in two contexts:

- Browser DevTools: exposes `globalThis.migrateTssPermissions`.
- Jest/Node: exports pure helpers and client functions through `module.exports` when CommonJS is available.

SharePoint site URL is hardcoded:

```js
const SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";
```

Browser origin guard:

- If current origin is `https://ctinhn.sharepoint.com`, the script may call the hardcoded site URL.
- If current origin differs, it opens `SITE_URL` in a new tab and stops with a clear message.
- The script does not attempt to bypass browser CORS.

Default behavior:

```js
await migrateTssPermissions();
```

Dry-run only. No writes.

Apply behavior:

```js
await migrateTssPermissions({ apply: true });
```

Writes actions, sets, and mappings in this order:

1. Actions.
2. Permission sets.
3. Re-read actions and sets to resolve IDs.
4. Permission set/action lookup mappings.
5. Re-read and verify.

## Tech Stack

- Plain JavaScript, no dependencies.
- SharePoint REST via `fetch`.
- Jest existing project setup for tests.
- Documentation under `.docs/knowledge/sharepoint`.

## Global Constraints

- Do not run `git add`, `git commit`, `git push`, branch creation, merge, rebase, or PR creation.
- Do not modify `TSS_PermissionAssignments`.
- Do not delete or prune existing SharePoint list items or mappings.
- Existing extra actions, sets, and mappings are reported only.
- Lookup writes to `TSS_PermissionSetActions` must use numeric lookup payload fields:

```js
{
  PermissionSetIdId: 12,
  PermissionActionIdId: 34
}
```

- Lookup reads must use child `$select` and `$expand`.
- SharePoint paging must use `$top` below 5000 and follow `nextLink`.
- Do not use OData `ne`.
- `Category` on `TSS_PermissionActions` is optional. If missing, warn and continue with payloads that omit it.

## Source Design

Use the approved spec as the canonical design source:

- `docs/superpowers/specs/2026-08-01-tss-permission-catalog-migration-design.md`

The implementation must preserve these approved decisions:

- SRS/docs are the source of truth because feature branches are not merged.
- The catalog represents planned human-grantable permissions.
- Pure system behaviors are excluded from permission actions.
- Aliases are used only to sync mappings when existing sets are already present. The script must not create alias sets automatically.

## Permission Manifest

Implement a frozen manifest in `.docs/knowledge/sharepoint/migrate-tss-permissions.js`.

Action object shape:

```js
{
  code: "ticket.assign",
  title: "Phan cong phieu ho tro",
  category: "TKT",
  description: "Cho phep dieu phoi hoac doi ngu phan cong nguoi xu ly phieu ho tro."
}
```

Set object shape:

```js
{
  code: "TKT_DISPATCHER",
  title: "Dieu phoi vien Phieu ho tro",
  description: "Cho phep xem, tao, dieu phoi va phan cong phieu ho tro cho ky su xu ly.",
  actions: ["ticket.read", "ticket.create", "ticket.assign"]
}
```

Alias object shape:

```js
{
  alias: "DISPATCHER",
  canonical: "TKT_DISPATCHER"
}
```

Actions must include exactly these 68 codes:

```js
const ACTION_CODES = [
  "adm.employee.view",
  "adm.employee.sync",
  "adm.employee.manage_allocation",
  "adm.team.view",
  "adm.team.manage",
  "adm.team.member.manage",
  "adm.routing.view",
  "adm.routing.manage",
  "adm.permission.view",
  "adm.permission.manage",
  "adm.assignment.manage",
  "adm.permission.preview",
  "mdm.customer.view",
  "mdm.customer.manage",
  "mdm.project.view",
  "mdm.project.manage",
  "mdm.device.view",
  "mdm.device.manage",
  "mdm.serial.search",
  "mdm.serial.replace",
  "mdm.import.execute",
  "sla.definition.view",
  "sla.definition.manage",
  "sla.definition.publish",
  "sla.escalation.manage",
  "sla.calendar.manage",
  "sla.ticket.view",
  "sla.ticket.pause",
  "sla.ticket.resume",
  "sla.ticket.recalculate",
  "frm.template.view",
  "frm.template.manage",
  "frm.template.publish",
  "frm.template.archive",
  "frm.template.preview",
  "frm.email_template.view",
  "frm.email_template.manage",
  "frm.email_template.publish",
  "ticket.read",
  "ticket.create",
  "ticket.triage",
  "ticket.assign",
  "ticket.reassign",
  "ticket.status.update",
  "ticket.worklog.add",
  "ticket.milestone.record",
  "ticket.resolve",
  "ticket.approve",
  "ticket.reject_resolution",
  "ticket.close",
  "ticket.escalate",
  "ticket.reopen",
  "ticket.cancel",
  "intake.create",
  "intake.read",
  "intake.review",
  "intake.confirm",
  "intake.convert",
  "intake.reject",
  "intake.mark_duplicate",
  "intake.attachment.manage",
  "intake.acknowledge",
  "intake.retry",
  "report.view",
  "report.drill_down",
  "report.export",
  "report.saved_view.manage",
  "report.saved_view.share"
];
```

Implement full manifest entries with Vietnamese titles and descriptions from the design spec. Use ASCII-only text in the JavaScript file unless an existing local convention requires Vietnamese accents in script data. Prefer unaccented Vietnamese in script data to keep console copy/paste robust.

Permission sets must include exactly these 7 canonical set codes:

```js
const PERMISSION_SET_CODES = [
  "ADM_SYS_ADMIN",
  "TKT_DISPATCHER",
  "TKT_TEAM_LEAD",
  "TKT_SUPPORT_ENGINEER",
  "MDM_PROJECT_OWNER",
  "INT_PROCESSOR",
  "REP_LEADERSHIP_VIEWER"
];
```

Aliases:

```js
const PERMISSION_SET_ALIASES = [
  { alias: "DISPATCHER", canonical: "TKT_DISPATCHER" },
  { alias: "TL_L1", canonical: "TKT_TEAM_LEAD" },
  { alias: "TL_L2", canonical: "TKT_TEAM_LEAD" },
  { alias: "TL_L3", canonical: "TKT_TEAM_LEAD" },
  { alias: "ENG_L1", canonical: "TKT_SUPPORT_ENGINEER" },
  { alias: "ENG_L2", canonical: "TKT_SUPPORT_ENGINEER" },
  { alias: "ENG_L3", canonical: "TKT_SUPPORT_ENGINEER" },
  { alias: "TKT_AGENT", canonical: "TKT_SUPPORT_ENGINEER" }
];
```

Canonical mapping counts:

- `ADM_SYS_ADMIN`: 68 actions.
- `TKT_DISPATCHER`: 30 actions.
- `TKT_TEAM_LEAD`: 30 actions.
- `TKT_SUPPORT_ENGINEER`: 24 actions.
- `MDM_PROJECT_OWNER`: 11 actions.
- `INT_PROCESSOR`: 16 actions.
- `REP_LEADERSHIP_VIEWER`: 5 actions.
- Total canonical mappings: 184.

Canonical set-to-action membership:

```js
const PERMISSION_SET_ACTIONS = {
  ADM_SYS_ADMIN: ACTION_CODES,
  TKT_DISPATCHER: [
    "adm.employee.view",
    "adm.employee.sync",
    "adm.employee.manage_allocation",
    "adm.team.view",
    "adm.team.manage",
    "adm.team.member.manage",
    "adm.routing.view",
    "adm.routing.manage",
    "adm.permission.view",
    "adm.permission.preview",
    "mdm.customer.view",
    "mdm.customer.manage",
    "mdm.project.view",
    "mdm.project.manage",
    "mdm.device.view",
    "mdm.device.manage",
    "mdm.import.execute",
    "sla.definition.view",
    "sla.definition.manage",
    "sla.escalation.manage",
    "sla.ticket.view",
    "ticket.read",
    "ticket.triage",
    "ticket.assign",
    "ticket.reassign",
    "report.view",
    "report.drill_down",
    "report.export",
    "report.saved_view.manage",
    "report.saved_view.share"
  ],
  TKT_TEAM_LEAD: [
    "adm.routing.view",
    "mdm.customer.view",
    "mdm.project.view",
    "mdm.device.view",
    "sla.definition.view",
    "sla.ticket.view",
    "sla.ticket.pause",
    "sla.ticket.resume",
    "sla.ticket.recalculate",
    "frm.template.view",
    "frm.template.preview",
    "frm.email_template.view",
    "ticket.read",
    "ticket.triage",
    "ticket.assign",
    "ticket.reassign",
    "ticket.status.update",
    "ticket.worklog.add",
    "ticket.resolve",
    "ticket.approve",
    "ticket.reject_resolution",
    "ticket.close",
    "ticket.escalate",
    "ticket.reopen",
    "ticket.cancel",
    "report.view",
    "report.drill_down",
    "report.export",
    "report.saved_view.manage",
    "report.saved_view.share"
  ],
  TKT_SUPPORT_ENGINEER: [
    "mdm.customer.view",
    "mdm.project.view",
    "mdm.device.view",
    "mdm.device.manage",
    "mdm.serial.search",
    "mdm.serial.replace",
    "sla.ticket.view",
    "sla.ticket.pause",
    "sla.ticket.resume",
    "sla.ticket.recalculate",
    "frm.template.view",
    "ticket.read",
    "ticket.create",
    "ticket.status.update",
    "ticket.worklog.add",
    "ticket.milestone.record",
    "ticket.resolve",
    "ticket.close",
    "ticket.escalate",
    "ticket.reopen",
    "ticket.cancel",
    "intake.create",
    "report.view",
    "report.saved_view.manage"
  ],
  MDM_PROJECT_OWNER: [
    "mdm.customer.view",
    "mdm.customer.manage",
    "mdm.project.view",
    "mdm.project.manage",
    "mdm.device.view",
    "mdm.device.manage",
    "mdm.serial.search",
    "ticket.read",
    "report.view",
    "report.drill_down",
    "report.saved_view.manage"
  ],
  INT_PROCESSOR: [
    "mdm.customer.view",
    "mdm.project.view",
    "mdm.device.view",
    "mdm.serial.search",
    "ticket.read",
    "ticket.create",
    "intake.create",
    "intake.read",
    "intake.review",
    "intake.confirm",
    "intake.convert",
    "intake.reject",
    "intake.mark_duplicate",
    "intake.attachment.manage",
    "intake.acknowledge",
    "intake.retry"
  ],
  REP_LEADERSHIP_VIEWER: [
    "ticket.read",
    "report.view",
    "report.drill_down",
    "report.export",
    "report.saved_view.manage"
  ]
};
```

## Task 1: Add Manifest And Export Surface

- [ ] Create `.docs/knowledge/sharepoint/migrate-tss-permissions.js`.
- [ ] Wrap implementation in an IIFE:

```js
(function initTssPermissionMigration(globalObject) {
  "use strict";

  const SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";

  async function migrateTssPermissions(options) {
    const normalizedOptions = normalizeOptions(options);
    return runMigration(normalizedOptions);
  }

  globalObject.migrateTssPermissions = migrateTssPermissions;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      SITE_URL,
      MANIFEST,
      normalizeCode,
      validateManifest,
      buildMigrationPlan,
      createSharePointClient,
      applyPlan,
      migrateTssPermissions
    };
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
```

- [ ] Create `MANIFEST` with `actions`, `permissionSets`, and `permissionSetAliases`.
- [ ] Freeze exported manifest data with a small helper:

```js
function deepFreeze(value) {
  if (!value || typeof value !== "object") {
    return value;
  }
  Object.freeze(value);
  Object.keys(value).forEach(function freezeChild(key) {
    deepFreeze(value[key]);
  });
  return value;
}
```

- [ ] Create `test/docs/sharepoint/TssPermissionMigration.test.ts`.
- [ ] In tests, load the script with CommonJS:

```ts
const migration = require("../../../.docs/knowledge/sharepoint/migrate-tss-permissions.js");
```

- [ ] Add tests asserting:
  - exactly 68 actions;
  - action codes are unique;
  - exactly 7 canonical sets;
  - all canonical set codes are unique;
  - aliases point to existing canonical sets;
  - all set action references point to existing actions;
  - canonical mapping total is 184.

## Task 2: Manifest Validation And Planning

- [ ] Implement `normalizeCode(value)`:

```js
function normalizeCode(value) {
  return String(value || "").trim();
}
```

- [ ] Implement `validateManifest(manifest)` returning `{ valid, errors, warnings, summary }`.
- [ ] Validation errors:
  - duplicate action code;
  - duplicate permission set code;
  - permission set references missing action;
  - alias points to missing canonical set;
  - empty code or title on actions and sets.
- [ ] Validation warnings:
  - action category outside `ADM`, `MDM`, `SLA`, `FRM`, `TKT`, `INT`, `REP`;
  - action description is empty.
- [ ] Implement `buildMigrationPlan(manifest, currentState, schemaInfo)`.
- [ ] Current state shape:

```js
{
  actions: [
    { id: 1, actionCode: "ticket.read", title: "Xem thong tin phieu ho tro", category: "TKT" }
  ],
  permissionSets: [
    { id: 10, permissionSetCode: "TKT_DISPATCHER", title: "Dieu phoi vien Phieu ho tro", description: "" }
  ],
  mappings: [
    { id: 100, permissionSetId: 10, permissionSetCode: "TKT_DISPATCHER", permissionActionId: 1, actionCode: "ticket.read" }
  ]
}
```

- [ ] Plan result shape:

```js
{
  summary: {
    actionsToCreate: 0,
    actionsToUpdate: 0,
    setsToCreate: 0,
    setsToUpdate: 0,
    mappingsToCreate: 0,
    unchangedMappings: 0,
    extraMappings: 0,
    aliasSetsDetected: 0
  },
  actionsToCreate: [],
  actionsToUpdate: [],
  setsToCreate: [],
  setsToUpdate: [],
  mappingsToCreate: [],
  unchangedMappings: [],
  extraMappings: [],
  aliasSetsDetected: [],
  warnings: []
}
```

- [ ] Action updates compare `Title`, `Description`, and `Category` only when corresponding fields exist in SharePoint schema.
- [ ] Set updates compare `Title` and `Description`.
- [ ] Mapping creation is by numeric IDs when IDs are known.
- [ ] For alias sets already present in SharePoint, create missing mappings from the canonical set definition against the alias set ID.
- [ ] Do not plan alias set creation.
- [ ] Do not plan deletes for extra items.
- [ ] Add tests:
  - empty SharePoint state plans 68 action creates, 7 set creates, and 184 canonical mappings after IDs are available;
  - current state matching manifest plans zero writes;
  - missing mapping plans only the missing mapping;
  - existing alias set receives canonical mappings;
  - unknown extra mapping is reported in `extraMappings`;
  - duplicate manifest action fails validation.

## Task 3: SharePoint REST Client And Preflight

- [ ] Implement `createSharePointClient(options)` with these returned methods:
  - `getListFields(listTitle)`
  - `readActions()`
  - `readPermissionSets()`
  - `readPermissionSetActions()`
  - `createItem(listTitle, payload)`
  - `updateItem(listTitle, id, payload)`
  - `getRequestDigest()`

- [ ] Implement `spFetch(clientState, url, options)` with retry for status `429` and `503`.
- [ ] Retry at most 3 attempts.
- [ ] Respect `Retry-After` seconds when present.
- [ ] Otherwise use bounded exponential backoff such as 500ms, 1000ms, 2000ms.
- [ ] Fail fast for other HTTP errors with status, URL, and response text snippet.
- [ ] Implement `getPaged(relativeUrl)`:
  - request `$top=2000` or lower;
  - follow `odata.nextLink`, `@odata.nextLink`, or `__next`;
  - return all rows.
- [ ] Implement preflight schema check for required lists:
  - `TSS_PermissionActions`
  - `TSS_PermissionSets`
  - `TSS_PermissionSetActions`
- [ ] Required fields for `TSS_PermissionActions`:
  - `Title`
  - `ActionCode`
  - `Description`
- [ ] Optional field for `TSS_PermissionActions`:
  - `Category`
- [ ] Required fields for `TSS_PermissionSets`:
  - `Title`
  - `PermissionSetCode`
  - `Description`
- [ ] Required fields for `TSS_PermissionSetActions`:
  - `PermissionSetId`
  - `PermissionActionId`
- [ ] For mapping reads, use this select/expand pattern:

```js
const select = [
  "Id",
  "PermissionSetId/Id",
  "PermissionSetId/Title",
  "PermissionSetId/PermissionSetCode",
  "PermissionActionId/Id",
  "PermissionActionId/Title",
  "PermissionActionId/ActionCode"
].join(",");
const expand = "PermissionSetId,PermissionActionId";
```

- [ ] Add tests:
  - pagination follows `nextLink`;
  - missing required field fails before any POST/MERGE call;
  - missing optional `Category` produces warning and omits category in write payloads;
  - retry occurs for 429 and 503, then succeeds;
  - non-retry HTTP error throws with status and URL.

## Task 4: Apply Plan And Verification

- [ ] Implement `applyPlan(client, plan, options)`.
- [ ] Apply order:
  - create actions;
  - update actions;
  - create permission sets;
  - update permission sets;
  - re-read actions and sets;
  - create mappings.
- [ ] Mapping writes must use:

```js
{
  PermissionSetIdId: mapping.permissionSetId,
  PermissionActionIdId: mapping.permissionActionId
}
```

- [ ] Do not send display-name lookup objects when writing mappings.
- [ ] Use request digest for POST/MERGE.
- [ ] Use `IF-MATCH: *` and `X-HTTP-Method: MERGE` for updates.
- [ ] Stop at the first failed write and return an error summary containing completed operation counts.
- [ ] Implement `runMigration(options)`:
  - normalize options;
  - enforce browser origin guard unless `fetchImpl` is injected for tests;
  - validate manifest;
  - create client;
  - preflight schema;
  - read current state;
  - build and print dry-run plan;
  - if `apply !== true`, return `{ applied: false, plan }`;
  - apply plan;
  - re-read state;
  - build verification plan;
  - return `{ applied: true, applyResult, verificationPlan }`.
- [ ] Console output:
  - print manifest summary;
  - print warnings;
  - use `console.table` for creates/updates/mapping creates;
  - explain `await migrateTssPermissions({ apply: true })` after dry-run.
- [ ] Add tests:
  - default run performs no writes;
  - apply run writes mappings with numeric lookup IDs;
  - apply stops on first failed write;
  - verification plan has zero intended writes after successful apply;
  - wrong browser origin opens the target site and stops.

## Task 5: Documentation

- [ ] Update `.docs/knowledge/sharepoint/README.md`.
- [ ] Add a section for `migrate-tss-permissions.js`.
- [ ] Document usage:

```js
await migrateTssPermissions();
await migrateTssPermissions({ apply: true });
```

- [ ] State that the script must be pasted on a page whose origin is `https://ctinhn.sharepoint.com`.
- [ ] State that it hardcodes site `https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat`.
- [ ] State that dry-run is default.
- [ ] State that it does not touch `TSS_PermissionAssignments`.
- [ ] State that it reports extras but does not delete them.
- [ ] State that it is safe to rerun after partial failure because creates/updates are keyed by permission codes and mappings are keyed by lookup IDs.
- [ ] Link to the approved design spec.

## Task 6: Verification

- [ ] Run syntax check:

```powershell
node --check .docs\knowledge\sharepoint\migrate-tss-permissions.js
```

- [ ] Run targeted Jest:

```powershell
npx jest test/docs/sharepoint/TssPermissionMigration.test.ts --runInBand
```

- [ ] Run full Jest suite:

```powershell
npx jest --runInBand
```

- [ ] Run whitespace check:

```powershell
git diff --check
```

- [ ] Run status check:

```powershell
git status --short
```

- [ ] If a verification command cannot run because of the local terminal/session state, record the exact failure in the handoff.

## Task 7: Handoff

- [ ] Summarize changed files.
- [ ] Include exact commands run and outcomes.
- [ ] Mention that no SharePoint write occurred during local implementation.
- [ ] Mention that `TSS_PermissionAssignments` remains intentionally untouched.
- [ ] Mention residual risk: SRS-derived catalog may include permissions for code paths not yet merged.
