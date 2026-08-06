# REP-FR-01 Acceptance Fixture Seeder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a dry-run-first SharePoint DevTools helper that seeds, verifies and safely cleans up the isolated data needed to manually accept REP-FR-01 on an empty environment.

**Architecture:** The helper is one dependency-free CommonJS/browser JavaScript file. It exposes a browser global for DevTools and exports pure planning, validation and client helpers for Jest. It creates only a six-Ticket QA graph under fixed `REP-FR-01-QA` identities; REP Dashboard remains responsible for rebuilding `TSS_ReportSummary`.

**Tech Stack:** ES2021 JavaScript, SharePoint REST, browser `fetch`, Jest 29/ts-jest, Node 18.17.1, SharePoint Recycle Bin.

## Global Constraints

- Read `.agents/rules/*.md` through the `check-rule` skill before writing the helper; obey all rules that apply to SharePoint, JavaScript and documentation.
- Do not modify SPFx runtime source, package dependencies, environment files, schema, KPI semantics or `TSS_ReportSummary`.
- The helper lives only under `.docs/knowledge/sharepoint/REP/`; its Jest test lives under `test/docs/sharepoint/rep/`.
- Run only on `https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat`; origin mismatch must stop before network writes.
- Dry-run is the default and must not call `ensureUser`, request a form digest, POST, MERGE, DELETE or recycle endpoint.
- Apply writes only exact QA identities. Existing matching data is reused; existing nonmatching data is a conflict and must not be updated.
- Person writes must call `ensureUser(email)` and write numeric `RequesterId`/`PrimaryAssigneeId` lookup fields.
- Lookup/User reads must use child properties in `$select` together with `$expand`; use `$top` below 5000, follow next links and do not use OData `ne`.
- No automatic rollback after an apply failure; emit a partial manifest instead. Cleanup is a separate, explicit recycle-bin operation requiring the approved confirmation string.
- Do not run `git add`, `git commit`, `git push`, branch creation, merge, rebase or pull-request actions.
- Preserve the pre-existing reporting policy and test-file edits in the worktree; they are outside this task.

---

## File Structure

| File | Responsibility |
| --- | --- |
| `.docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js` | Browser/Node helper: immutable fixture definition, pure planning, REST client, preflight, apply, read-back, manifest and cleanup. |
| `test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts` | Jest contract tests for fixture counts, KPI oracle, planning/idempotency, REST safety, apply ordering, partial manifests and cleanup guards. |
| `.docs/knowledge/sharepoint/REP/README.md` | Operator instructions for dry-run, apply, manifest storage, cleanup and Dashboard acceptance. |
| `.docs/knowledge/sharepoint/README.md` | Link the REP fixture helper from the SharePoint knowledge index. |

## Shared Interfaces

The helper must export these exact names when CommonJS is available:

```js
module.exports = {
  SITE_URL,
  FIXTURE_KEY,
  CLEANUP_CONFIRMATION,
  EXPECTED_METRICS,
  createFixtureDefinition,
  createTimeAnchor,
  normalizeOptions,
  validateFixtureDefinition,
  validateManifest,
  buildFixturePlan,
  createSharePointClient,
  preflightSharePointSchema,
  readFixtureState,
  applyFixturePlan,
  verifyFixtureState,
  buildCleanupPlan,
  applyCleanupPlan,
  seedRepFr01AcceptanceData
};
```

`seedRepFr01AcceptanceData(options)` accepts:

```js
{
  apply: false,
  cleanup: undefined,
  confirmCleanup: undefined,
  now: undefined,
  fetchImpl: undefined,
  downloadImpl: undefined,
  openWindowImpl: undefined,
  consoleImpl: undefined
}
```

Only test injections may supply `fetchImpl`, `downloadImpl`, `openWindowImpl` and `consoleImpl`. Browser callers use defaults. `now` is a valid `Date` only for deterministic dry-run/test anchors.

---

### Task 1: Add the fixture manifest and browser/CommonJS surface

**Files:**

- Create: `.docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js`
- Create: `test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts`
- Read: `.agents/rules/*.md`
- Read: `.docs/knowledge/sharepoint/migrate-tss-permissions.js`
- Read: `.docs/knowledge/sharepoint/tss-sharepoint-schema-current.json`
- Read: `docs/superpowers/specs/2026-08-03-rep-fr-01-acceptance-fixture-design.md`

**Consumes:** Approved design document and verified SharePoint schema snapshots.

**Produces:** A require-able helper with immutable fixture/metric constants and pure time/definition builders.

- [ ] **Step 1: Read project rules and verify the test command context.**

  Use `check-rule` to load `.agents/rules/*.md`. Confirm `jest.config.js` includes `test/**/*.test.ts` and that the test import resolves the helper through:

  ```ts
  const seeder = require("../../../../.docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js");
  ```

- [ ] **Step 2: Write the failing fixture-definition tests.**

  Add these assertions to `SeedRepFr01AcceptanceData.test.ts`:

  ```ts
  describe("REP-FR-01 fixture definition", () => {
    it("defines the six approved Ticket scenarios and KPI oracle", () => {
      const fixture = seeder.createFixtureDefinition("2026-08-02");

      expect(fixture.key).toBe("REP-FR-01-QA-v1");
      expect(fixture.tickets.map((item: { code: string }) => item.code)).toEqual([
        "REP-FR-01-QA-NEW-UNASSIGNED",
        "REP-FR-01-QA-RESOLVED-OPEN",
        "REP-FR-01-QA-CRITICAL-OPEN",
        "REP-FR-01-QA-AT-RISK-OPEN",
        "REP-FR-01-QA-BREACHED-CLOSED",
        "REP-FR-01-QA-NO-SLA",
      ]);
      expect(fixture.expectedMetrics).toEqual({
        new: 6, open: 5, inProgress: 1, waiting: 1, resolved: 2,
        closed: 1, critical: 1, unassigned: 1, atRisk: 1, breached: 1,
      });
      expect(fixture.ticketSla).toHaveLength(5);
      expect(fixture.statusActivities).toHaveLength(3);
      expect(fixture.slaEvents).toHaveLength(7);
    });

    it("places the anchor before the completed-day cutoff in UTC+7", () => {
      const anchor = seeder.createTimeAnchor(new Date("2026-08-03T08:00:00.000Z"));

      expect(anchor.anchorDate).toBe("2026-08-02");
      expect(anchor.toExclusive).toBe("2026-08-02T17:00:00.000Z");
      expect(Date.parse(anchor.ticketCreatedAt)).toBeLessThan(Date.parse(anchor.toExclusive));
      expect(Date.parse(anchor.warnAt)).toBeLessThan(Date.parse(anchor.toExclusive));
    });
  });
  ```

- [ ] **Step 3: Run the targeted test to establish the missing-helper failure.**

  Run:

  ```powershell
  npx jest test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts --runInBand
  ```

  Expected: FAIL because `seed-rep-fr-01-acceptance-data.js` does not exist.

- [ ] **Step 4: Implement the immutable fixture definition and export surface.**

  Create an IIFE matching the existing migration-helper pattern:

  ```js
  (function initRepFr01AcceptanceSeeder(globalObject) {
    "use strict";

    const SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";
    const SITE_ORIGIN = "https://ctinhn.sharepoint.com";
    const FIXTURE_KEY = "REP-FR-01-QA-v1";
    const CLEANUP_CONFIRMATION = "RECYCLE_REP_FR_01_QA_V1";
    const EXPECTED_METRICS = deepFreeze({
      new: 6, open: 5, inProgress: 1, waiting: 1, resolved: 2,
      closed: 1, critical: 1, unassigned: 1, atRisk: 1, breached: 1,
    });

    globalObject.seedRepFr01AcceptanceData = seedRepFr01AcceptanceData;
    if (typeof module !== "undefined" && module.exports) {
      module.exports = { SITE_URL, FIXTURE_KEY, CLEANUP_CONFIRMATION, EXPECTED_METRICS,
        createFixtureDefinition, createTimeAnchor, normalizeOptions,
        validateFixtureDefinition, validateManifest, buildFixturePlan,
        createSharePointClient, preflightSharePointSchema, readFixtureState,
        applyFixturePlan, verifyFixtureState, buildCleanupPlan, applyCleanupPlan,
        seedRepFr01AcceptanceData };
    }
  })(typeof globalThis !== "undefined" ? globalThis : window);
  ```

  Define the exported function declarations inside this IIFE before the global/export block. Steps 4–5 and Tasks 2–4 define each function's full behavior and test contract.

  Implement `createTimeAnchor(now)` with `Asia/Ho_Chi_Minh` represented by the fixed UTC+7 offset used by `ReportQueryService`: it returns the most recently completed local date, a local-day `toExclusive`, deterministic `ticketCreatedAt`, `statusActivityAt`, `warnAt`, `breachAt` timestamps in increasing order before cutoff, `serviceStartDate` equal to the anchor date at local midnight, and `serviceEndDate` equal to the same local day one calendar year later.

  Add this immutable fixture data; resolve only lookup IDs and current-user values at apply time:

  ```js
  const FIXTURE_DEFAULTS = deepFreeze({
    calendar: { Title: "REP-FR-01 QA Calendar", TimeZoneId: "Asia/Ho_Chi_Minh" },
    supportTeam: {
      Title: "REP-FR-01 QA Support Team", TeamCode: "REP-FR-01-QA",
      TeamName: "REP-FR-01 QA Support Team", Region: "Toàn quốc", IsActive: true,
      Description: "Isolated QA fixture for REP-FR-01 acceptance."
    },
    customer: {
      Title: "REP-FR-01 QA Customer", CustomerCode: "REP-FR-01-QA",
      CustomerName: "REP-FR-01 QA Customer", Region: "Toàn quốc",
      ServiceGroup: "Support", IsActive: true
    },
    project: {
      Title: "REP-FR-01 QA Project", ProjectCode: "REP-FR-01-QA",
      ProjectName: "REP-FR-01 QA Project", Status: "Active", Region: "Toàn Quốc"
    },
    severity: [
      { Title: "REP-FR-01 QA Normal", SeverityCode: "Normal", Level: "Normal" },
      { Title: "REP-FR-01 QA Critical", SeverityCode: "Critical", Level: "Critical" }
    ],
    slaDefinitions: [
      { Title: "REP-FR-01 QA Normal SLA", SlaCode: "REP-FR-01-QA-NORMAL", VersionSLA: 1,
        ResponseMinutes: 60, ResolutionMinutes: 240, Status: "Published",
        SlaCodeVersion: "REP-FR-01-QA-NORMAL:1", severityCode: "Normal" },
      { Title: "REP-FR-01 QA Critical SLA", SlaCode: "REP-FR-01-QA-CRITICAL", VersionSLA: 1,
        ResponseMinutes: 30, ResolutionMinutes: 120, Status: "Published",
        SlaCodeVersion: "REP-FR-01-QA-CRITICAL:1", severityCode: "Critical" }
    ],
    tickets: [
      { suffix: "NEW-UNASSIGNED", status: "New", severityCode: "Normal", primaryAssignee: false, slaStatus: "On Track" },
      { suffix: "RESOLVED-OPEN", status: "Resolved", severityCode: "Normal", primaryAssignee: true, slaStatus: "On Track" },
      { suffix: "CRITICAL-OPEN", status: "InProgress", severityCode: "Critical", primaryAssignee: true, slaStatus: "On Track" },
      { suffix: "AT-RISK-OPEN", status: "Waiting", severityCode: "Normal", primaryAssignee: true, slaStatus: "At Risk" },
      { suffix: "BREACHED-CLOSED", status: "Closed", severityCode: "Normal", primaryAssignee: true, slaStatus: "Breached" },
      { suffix: "NO-SLA", status: "Assigned", severityCode: "Normal", primaryAssignee: true, slaStatus: undefined }
    ]
  });
  ```

  Build Project payload with the resolved Customer/SLA Definition/Support Team lookup IDs plus `ServiceStartDate: anchor.serviceStartDate` and `ServiceEndDate: anchor.serviceEndDate`. Build Ticket payloads with `Title`, `TicketCode`, `[REP-FR-01 QA] <suffix>` as Subject, the same text as Description, `Channel: "Manual"`, `Priority: "P2"`, `TicketType: "Incident"`, `ApprovalStatus: "NotRequired"`, the current user's email/ID and all resolved Customer/Project/Severity/Support Team lookup IDs. Set `ResolvedAt` for `RESOLVED-OPEN` and `BREACHED-CLOSED`; set `ClosedAt` and `ResolutionSummary` only for `BREACHED-CLOSED`.

  Build five Ticket SLA payloads with deterministic `Title` `<TicketCode>-SLA`, resolved Ticket/SLA-definition lookup IDs and their declared `SlaStatus`. Build the three status activities in this exact order: `New → Resolved` for `RESOLVED-OPEN`; `New → Resolved` for `BREACHED-CLOSED`; `Resolved → Closed` for `BREACHED-CLOSED`. Build seven SLA events in this exact order: START for every SLA Ticket; WARN for `AT-RISK-OPEN`; BREACH for `BREACHED-CLOSED`.

  `createFixtureDefinition(anchorDate)` must produce exactly the six Ticket scenarios, five SLA snapshots, three `ActivityType="Status"` rows and seven SLA events above. It must use SharePoint ticket choice values (`InProgress`) but status JSON values required by REP (`In Progress`). Freeze the returned static definition deeply.

- [ ] **Step 5: Add invalid-definition coverage and implement validation.**

  Add tests:

  ```ts
  it("rejects duplicate Ticket codes and an At Risk Ticket without WARN", () => {
    const fixture = seeder.createFixtureDefinition("2026-08-02");
    const duplicateCode = { ...fixture, tickets: fixture.tickets.concat(fixture.tickets[0]) };
    const missingWarn = { ...fixture, slaEvents: fixture.slaEvents.filter((event: { eventType: string }) => event.eventType !== "WARN") };

    expect(() => seeder.validateFixtureDefinition(duplicateCode)).toThrow("DUPLICATE_TICKET_CODE");
    expect(() => seeder.validateFixtureDefinition(missingWarn)).toThrow("AT_RISK_HISTORY_INVALID");
  });
  ```

  `validateFixtureDefinition` must also reject: a NO-SLA Ticket with any SLA row/event, an SLA Ticket with no `START`, a WARN/BREACH preceding START, an unsupported status JSON value, incorrect row counts and an oracle that differs from `EXPECTED_METRICS`.

- [ ] **Step 6: Run the Task 1 tests.**

  Run:

  ```powershell
  npx jest test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts --runInBand
  node --check .docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js
  ```

  Expected: PASS and no syntax errors.

### Task 2: Implement preflight, exact identity planning and idempotency

**Files:**

- Modify: `.docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js`
- Modify: `test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts`
- Read: `.docs/knowledge/sharepoint/odata-lookup-user-payload-pattern.md`
- Read: `src/features/reporting/config/reportSharePointSchema.ts`
- Read: `src/features/reporting/domain/policies/ReportStateReconstructor.ts`

**Consumes:** `createFixtureDefinition`, `createTimeAnchor`, verified list field contracts and current SharePoint state.

**Produces:** A read-only plan that classifies every fixture identity as create, reuse or conflict before any write.

- [ ] **Step 1: Write the failing planning and idempotency tests.**

  Add these deterministic state builders to the test file before the `describe` block:

  ```ts
  function createMatchingState(fixture: unknown) {
    const initialPlan = seeder.buildFixturePlan(fixture, {
      lists: {}, currentUser: { id: 9, email: "qa@example.com" },
    });
    const lists = initialPlan.operations.reduce((result: Record<string, unknown[]>, operation: { listTitle: string; expectedState: Record<string, unknown> }, index: number) => {
      const rows = result[operation.listTitle] || (result[operation.listTitle] = []);
      rows.push({ Id: index + 100, ...operation.expectedState });
      return result;
    }, {});

    return { lists, currentUser: { id: 9, email: "qa@example.com" } };
  }

  function createConflictingState(fixture: unknown) {
    const state = JSON.parse(JSON.stringify(createMatchingState(fixture)));
    const ticket = state.lists.TSS_Tickets.find((row: { TicketCode: string }) => row.TicketCode === "REP-FR-01-QA-AT-RISK-OPEN");
    ticket.Status = "Assigned";
    return state;
  }
  ```

  Then assert:

  ```ts
  describe("REP-FR-01 fixture planning", () => {
    it("plans creates from an empty state without TSS_ReportSummary operations", () => {
      const plan = seeder.buildFixturePlan(
        seeder.createFixtureDefinition("2026-08-02"),
        { lists: {}, currentUser: { id: 9, email: "qa@example.com" } },
      );

      expect(plan.valid).toBe(true);
      expect(plan.operations.filter((item: { action: string }) => item.action === "create")).toHaveLength(29);
      expect(plan.operations.some((item: { listTitle: string }) => item.listTitle === "TSS_ReportSummary")).toBe(false);
      expect(plan.expectedMetrics).toEqual(seeder.EXPECTED_METRICS);
    });

    it("reuses matching items and blocks a nonmatching duplicate TicketCode", () => {
      const fixture = seeder.createFixtureDefinition("2026-08-02");
      const reused = seeder.buildFixturePlan(fixture, createMatchingState(fixture));
      const conflict = seeder.buildFixturePlan(fixture, createConflictingState(fixture));

      expect(reused.valid).toBe(true);
      expect(reused.operations.every((item: { action: string }) => item.action === "reuse")).toBe(true);
      expect(conflict).toMatchObject({ valid: false, errors: [expect.stringContaining("FIXTURE_CONFLICT")] });
    });
  });
  ```

  `createMatchingState` derives one normalized, identity-matching row for every planned entity. `createConflictingState` changes only the `Status` of `REP-FR-01-QA-AT-RISK-OPEN` from `Waiting` to `Assigned` while preserving its TicketCode.

- [ ] **Step 2: Run the planning tests to confirm failure before the planner exists.**

  Run:

  ```powershell
  npx jest test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts --runInBand
  ```

  Expected: FAIL because `buildFixturePlan` does not yet classify state.

- [ ] **Step 3: Implement schema requirements and exact state shapes.**

  Add immutable list metadata:

  ```js
  const LISTS = {
    calendars: "TSS_BusinessCalendars",
    customers: "TSS_Customers",
    projects: "TSS_Projects",
    severity: "TSS_Severity",
    slaDefinitions: "TSS_SLADefinitions",
    supportTeams: "TSS_SupportTeams",
    tickets: "TSS_Tickets",
    ticketSla: "TSS_TicketSLA",
    ticketActivities: "TSS_TicketActivities",
    ticketSlaEvents: "TSS_TicketSLAEvents",
  };
  ```

  Define `buildFixturePlan(fixture, state)` to return:

  ```js
  {
    valid: true,
    errors: [],
    warnings: [],
    anchorDate: fixture.anchorDate,
    expectedMetrics: EXPECTED_METRICS,
    operations: [
      {
        action: "create",
        entity: "customer",
        listTitle: "TSS_Customers",
        identity: { field: "CustomerCode", value: "REP-FR-01-QA" },
        payload: { Title: "REP-FR-01 QA Customer", CustomerCode: "REP-FR-01-QA" },
        expectedState: { Title: "REP-FR-01 QA Customer", CustomerCode: "REP-FR-01-QA" },
        dependsOn: []
      }
    ]
  }
  ```

  Every operation must contain normalized `expectedState` fields in addition to its REST `payload`; these fields use business-key references rather than unpredictable SharePoint IDs and make reuse comparison/test state deterministic. The ordered entity sequence is `calendar`, `severityNormal`, `severityCritical`, `supportTeam`, `customer`, `slaNormal`, `slaCritical`, `project`, six Tickets, five Ticket SLA rows, three status activities and seven SLA events. The 29 count is: 1 calendar + 2 severity + 1 team + 1 customer + 2 SLA definition + 1 project + 6 Ticket + 5 SLA + 3 activity + 7 event.

- [ ] **Step 4: Implement reuse and conflict comparison rules.**

  Compare only fixture-managed fields. Require exactly one match for every identity. Use these identity fields:

  ```text
  BusinessCalendar: Title
  Severity: SeverityCode
  SupportTeam: TeamCode
  Customer: CustomerCode
  SLADefinition: SlaCodeVersion
  Project: ProjectCode
  Ticket: TicketCode
  TicketSLA: TicketId + SLADefinitionId
  TicketActivity: TicketId + ActivityType + OccurredAt + NewValueJson
  TicketSLAEvent: TicketId + EventType + OccurredAt
  ```

  A duplicate match or a managed-field difference adds a deterministic `FIXTURE_CONFLICT` error. Do not include a write operation after any conflict. A fixture whose anchor is no longer inside the default 30 completed-day range returns `FIXTURE_EXPIRED` with no writes.

- [ ] **Step 5: Add planning edge-case tests and make them pass.**

  Add assertions for: duplicate returned identities; stale anchor; missing current-user numeric ID; `NO-SLA` accidentally finding a TicketSLA row; and a matched Ticket whose `PrimaryAssigneeId` is set despite the unassigned fixture. Each must produce `valid: false` and a named error. Re-run the targeted Jest command until all Task 1 and Task 2 tests pass.

### Task 3: Build the SharePoint REST client and schema preflight

**Files:**

- Modify: `.docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js`
- Modify: `test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts`
- Read: `.docs/knowledge/sharepoint/inspect-tss-sharepoint-schema.js`
- Read: `.docs/knowledge/sharepoint/odata-lookup-user-payload-pattern.md`

**Consumes:** Pure fixture plan and the verified internal field names from current schema.

**Produces:** A client that reads safely in dry-run, validates schema before writes and uses correct REST payloads for lookup/User fields.

- [ ] **Step 1: Write failing REST client tests.**

  Add a queue-based `fetchImpl` test double and assert:

  ```ts
  it("follows nextLink below the SharePoint threshold", async () => {
    const fetchImpl = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ value: [{ Id: 1 }], "@odata.nextLink": "https://next.example/page-2" }))
      .mockResolvedValueOnce(jsonResponse({ value: [{ Id: 2 }] }));
    const client = seeder.createSharePointClient({ fetchImpl, siteUrl: seeder.SITE_URL });

    await expect(client.getPaged("/_api/web/lists/GetByTitle('TSS_Tickets')/items?$top=200")).resolves.toEqual([{ Id: 1 }, { Id: 2 }]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("keeps dry-run read-only and uses ensureUser only when applying", async () => {
    const client = seeder.createSharePointClient({ fetchImpl: jest.fn(), siteUrl: seeder.SITE_URL });

    expect(client.getCurrentUser).toBeDefined();
    expect(client.ensureUser).toBeDefined();
    expect(client.getRequestDigest).toBeDefined();
  });
  ```

- [ ] **Step 2: Implement client primitives.**

  Implement `createSharePointClient({ fetchImpl, siteUrl, now, sleepImpl })` with these exact methods:

  ```js
  {
    getPaged(relativeOrAbsoluteUrl),
    getListFields(listTitle),
    getCurrentUser(),
    getRequestDigest(),
    ensureUser(email),
    createItem(listTitle, payload, digest),
    validateUpdateItem(listTitle, itemId, formValues, digest),
    getItemById(listTitle, itemId, select, expand),
    recycleItem(listTitle, itemId, digest)
  }
  ```

  Use `Accept: application/json;odata=nometadata`; escape literal OData strings by doubling single quotes; set `$top=200`; follow `@odata.nextLink`, `odata.nextLink` and legacy `d.__next`; include a bounded three-attempt retry only for 429/503 with `Retry-After` or 500/1000/2000 ms waits. All other failures throw an error containing method, status, list/URL and a redacted response snippet.

- [ ] **Step 3: Implement preflight field and Choice validation.**

  `preflightSharePointSchema(client)` must GET metadata for every `LISTS` value and return `{ valid, errors, warnings, schema }`. Require at least these exact fields:

  ```text
  TSS_Tickets: TicketCode, Subject, Description, Channel, CustomerId, ProjectId,
  Priority, Status, RequesterEmail, RequesterId, ApprovalStatus, SeverityId,
  TicketType, AssignedTeamId, PrimaryAssignee, ClosedAt
  TSS_BusinessCalendars: Title, TimeZoneId
  TSS_SupportTeams: Title, TeamCode
  TSS_Customers: Title, CustomerCode, CustomerName, Region, ServiceGroup
  TSS_Severity: Title, SeverityCode, Level
  TSS_SLADefinitions: Title, SlaCode, VersionSLA, CalendarId, ResponseMinutes,
  ResolutionMinutes, SeverityId, Status, SlaCodeVersion
  TSS_Projects: Title, ProjectCode, ProjectName, CustomerId, SlaDefinitionId,
  SupportTeamId, ServiceStartDate, ServiceEndDate, Status, Region
  TSS_TicketSLA: TicketId, SLADefinitionId, SlaStatus
  TSS_TicketActivities: TicketId, ActivityType, Content, OccurredAt,
  PreviousValueJson, NewValueJson
  TSS_TicketSLAEvents: TicketId, TicketSLAId, EventType, OccurredAt
  ```

  Validate source Choice values such as `InProgress`, `Waiting`, `Resolved`, `Closed`, `START`, `WARN`, `BREACH`, `At Risk` and `Breached`. Verify lookup target fields from the schema metadata rather than inference. Return `SCHEMA_MISMATCH` or `CHOICE_MISMATCH` before any `POST`.

- [ ] **Step 4: Implement state reads with expand/select requirements.**

  `readFixtureState(client)` must read only exact QA identities and needed linked rows. For Ticket-related reads use child fields in `$select` and `$expand`:

  ```js
  const ticketSelect = [
    "Id", "TicketCode", "Status", "Created", "ClosedAt", "PrimaryAssignee/Id",
    "PrimaryAssignee/EMail", "CustomerId/Id", "CustomerId/CustomerCode",
    "ProjectId/Id", "ProjectId/ProjectCode", "AssignedTeamId/Id",
    "AssignedTeamId/TeamCode", "SeverityId/Id", "SeverityId/SeverityCode"
  ].join(",");
  const ticketExpand = "PrimaryAssignee,CustomerId,ProjectId,AssignedTeamId,SeverityId";
  ```

  Use equivalent expansion for `TicketId` and `TicketSLAId` in activities/events. Do not call `ensureUser` from `readFixtureState`.

- [ ] **Step 5: Add client/preflight tests and run them.**

  Test: next-link paging; request digest is not requested by dry-run paths; `ensureUser` uses `/_api/web/ensureuser('email')`; a missing required field returns `SCHEMA_MISMATCH`; a wrong Choice returns `CHOICE_MISMATCH`; and a Ticket query includes both select child fields and expand names. Run the targeted Jest command until green.

### Task 4: Apply, read-back, partial-manifest and cleanup safety

**Files:**

- Modify: `.docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js`
- Modify: `test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts`
- Read: `src/features/reporting/domain/policies/ReportMetricPopulationPolicy.ts`
- Read: `src/features/reporting/domain/policies/ReportStateReconstructor.ts`

**Consumes:** Valid preflight schema, valid fixture plan, REST client and current-user email.

**Produces:** Apply orchestration that emits verifiable manifests, fails closed on backdating/read-back failure, and recycles only user-confirmed created records.

- [ ] **Step 1: Write failing apply and cleanup tests.**

  Add tests covering these contracts:

  ```ts
  it("does not write by default", async () => {
    const result = await seeder.seedRepFr01AcceptanceData({
      fetchImpl: dryRunFetch,
      now: new Date("2026-08-03T08:00:00.000Z"),
      downloadImpl: jest.fn(),
    });

    expect(result.applied).toBe(false);
    expect(dryRunFetch.mock.calls.some(([url, init]) => /contextinfo|ensureuser|recycle|validateUpdate/i.test(String(url)) || /POST|MERGE|DELETE/i.test(init?.method || "GET"))).toBe(false);
  });

  it("writes Ticket Created through validation then reads it back before children", async () => {
    const calls: string[] = [];
    const client = fakeApplyClient(calls);

    await seeder.applyFixturePlan(client, approvedCreatePlan, { userEmail: "qa@example.com" });

    expect(calls.indexOf("validate:TSS_Tickets:101:Created")).toBeLessThan(calls.indexOf("create:TSS_TicketSLA"));
    expect(calls.indexOf("read:TSS_Tickets:101")).toBeLessThan(calls.indexOf("create:TSS_TicketSLA"));
  });

  it("returns a partial manifest and does not rollback after a failed write", async () => {
    await expect(seeder.applyFixturePlan(failingClient, approvedCreatePlan, { userEmail: "qa@example.com" }))
      .rejects.toMatchObject({ code: "WRITE_FAILED", partialManifest: expect.objectContaining({ verification: { status: "PARTIAL" } }) });
    expect(failingClient.recycleItem).not.toHaveBeenCalled();
  });
  ```

- [ ] **Step 2: Implement apply sequencing and exact payloads.**

  Implement `applyFixturePlan(client, plan, { userEmail, downloadImpl, consoleImpl })`.

  - Obtain form digest only after valid preflight/plan and immediately before the first create.
  - Call `ensureUser(userEmail)` immediately before the first Ticket payload requiring `RequesterId` or `PrimaryAssigneeId`.
  - Resolve numeric lookup IDs from created/reused dependency records; payloads use `CustomerIdId`, `ProjectIdId`, `AssignedTeamIdId`, `SeverityIdId`, `TicketIdId`, `SLADefinitionIdId`, `TicketSLAIdId`, `RequesterIdId` and `PrimaryAssigneeIdId`.
  - For every newly created Ticket call:

    ```js
    await client.validateUpdateItem("TSS_Tickets", ticketId, [{
      FieldName: "Created",
      FieldValue: anchor.ticketCreatedAt,
    }], digest);
    ```

    Inspect every validation result; any `HasException` must throw `TIME_ANCHOR_UNSUPPORTED` with a partial manifest. Read the Ticket back and require `Created < toExclusive` before the first child create.
  - Create all status activity JSON with `JSON.stringify({ status: domainStatus })`.
  - Never create, read for write, update or delete `TSS_ReportSummary`.

- [ ] **Step 3: Implement read-back verification.**

  Implement `verifyFixtureState(state, fixture, anchor)` returning:

  ```js
  {
    status: "READY_FOR_ACCEPTANCE",
    expectedMetrics: EXPECTED_METRICS,
    actualCounts: { tickets: 6, ticketSla: 5, activities: 3, slaEvents: 7 },
    ticketCodes: [
      "REP-FR-01-QA-NEW-UNASSIGNED",
      "REP-FR-01-QA-RESOLVED-OPEN",
      "REP-FR-01-QA-CRITICAL-OPEN",
      "REP-FR-01-QA-AT-RISK-OPEN",
      "REP-FR-01-QA-BREACHED-CLOSED",
      "REP-FR-01-QA-NO-SLA",
    ],
    anchorDate: anchor.anchorDate
  }
  ```

  It must throw `READ_BACK_MISMATCH` for any count/identity/lookup mismatch, a missing START, WARN/BREACH temporal ordering failure, invalid status JSON, a NO-SLA child row or `Created >= toExclusive`.

- [ ] **Step 4: Implement manifest validation and cleanup planning.**

  `validateManifest(manifest)` requires `schemaVersion: 1`, `fixtureVersion: 1`, the fixed key/site URL, `created`/`reused` arrays, unique `(listTitle,itemId)` pairs and identity `{ field, value }` on every entry.

  `buildCleanupPlan(manifest, state)` must:

  - reject invalid manifest with `MANIFEST_INVALID`;
  - consider only `manifest.created`;
  - revalidate each current ID against list title, identity field/value and QA prefix;
  - stop all recycle actions with `CLEANUP_IDENTITY_MISMATCH` on the first mismatch;
  - return operations sorted: SLA events, activities, Ticket SLA, Tickets, Project, SLA Definitions, then QA master data;
  - retain a master row when state reports a non-fixture reference, recording `STILL_REFERENCED`.

- [ ] **Step 5: Implement destructive-action confirmation and test it.**

  `applyCleanupPlan` must refuse unless all three conditions are true:

  ```js
  options.apply === true &&
  options.confirmCleanup === CLEANUP_CONFIRMATION &&
  cleanupPlan.valid === true
  ```

  Add tests proving: cleanup default performs no recycle; a valid confirmation recycles created child rows before parents; reused records are never recycled; malformed manifest stops before client recycle calls; an identity mismatch stops before the first recycle; and `STILL_REFERENCED` master data is omitted.

- [ ] **Step 6: Implement the public orchestration function and run tests.**

  `seedRepFr01AcceptanceData` must select one of three flows:

  ```js
  if (options.cleanup) return runCleanup(options);
  return options.apply === true ? runApply(options) : runDryRun(options);
  ```

  `runDryRun` performs origin guard, pure fixture validation, schema preflight, current-user GET, read state and plan output only. `runApply` repeats those reads, emits a final/partial manifest with `downloadImpl`, and runs `verifyFixtureState`. `runCleanup` never derives a delete target from prefix alone.

  Run:

  ```powershell
  npx jest test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts --runInBand
  node --check .docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js
  ```

  Expected: PASS and no syntax errors.

### Task 5: Document the operator workflow and verify the local artifact

**Files:**

- Create: `.docs/knowledge/sharepoint/REP/README.md`
- Modify: `.docs/knowledge/sharepoint/README.md`
- Modify: `test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts`
- Read: `docs/superpowers/specs/2026-08-03-rep-fr-01-acceptance-fixture-design.md`
- Read: `docs/superpowers/plans/2026-08-03-rep-fr-01-acceptance-fixture.md`

**Consumes:** Finished helper and tests.

**Produces:** An operator-ready, reviewable local artifact. It does not write to SharePoint during local verification.

- [ ] **Step 1: Write documentation-presence tests.**

  Add a Jest test that reads both README files and asserts they contain the exact command names:

  ```ts
  expect(repReadme).toContain("await seedRepFr01AcceptanceData();");
  expect(repReadme).toContain("await seedRepFr01AcceptanceData({ apply: true });");
  expect(repReadme).toContain("RECYCLE_REP_FR_01_QA_V1");
  expect(rootReadme).toContain("seed-rep-fr-01-acceptance-data.js");
  ```

- [ ] **Step 2: Create the REP operator README.**

  Document all of the following concretely:

  - paste the helper only in DevTools on `https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat` after authentication;
  - default dry-run, then `apply: true` only after reading its plan;
  - manifest is downloaded on success and partial failure and must be retained before cleanup;
  - `TSS_ReportSummary` is not seeded; choose Customer/Project `REP-FR-01-QA`, select the manifest period, click **Áp dụng** and **Tính lại báo cáo**;
  - expected card values and exact drill-down Ticket-code membership from the approved design;
  - `Created` backdating may be blocked by the tenant; `TIME_ANCHOR_UNSUPPORTED` means wait until the next completed local day rather than change REP semantics;
  - cleanup is dry-run first and uses only manifest-created IDs plus the exact confirmation string;
  - test responsive checkpoints `390×844`, `820×1180`, `1440×900`;
  - no live apply or cleanup happens during local implementation verification.

- [ ] **Step 3: Update the SharePoint knowledge index.**

  Add one bullet under the helper list in `.docs/knowledge/sharepoint/README.md` linking to `REP/README.md`. State it is an REP-FR-01 QA fixture seeder, dry-run by default, and never seeds `TSS_ReportSummary`.

- [ ] **Step 4: Run local verification.**

  Run:

  ```powershell
  node --check .docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js
  npx jest test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts --runInBand
  git status --short
  ```

  Expected: syntax check and targeted Jest pass. Do not run the full Jest suite as an acceptance gate: the recorded REP verification notes existing unrelated failures and a Node heap-out-of-memory termination. Report any targeted-test failure exactly.

- [ ] **Step 5: Hand off without tenant writes.**

  Report the created/modified files, targeted test output and that SharePoint received no write during local implementation. Do not run dry-run, apply or cleanup against the tenant unless the user explicitly requests that external action after reviewing the local artifact.

---

## Spec Coverage Review

| Approved design requirement | Implementation task |
| --- | --- |
| Dependency-free DevTools/CommonJS helper | Task 1 |
| Six-Ticket fixture, related rows and KPI oracle | Task 1 |
| Create/reuse/conflict/idempotency behavior | Task 2 |
| Internal schema verification, pagination, lookup/User REST rules | Task 3 |
| Created backdating probe and fail-closed behavior | Task 4 |
| Read-back verification and manifests | Task 4 |
| Recycle-bin cleanup constrained by exact manifest identities | Task 4 |
| Dashboard/manual/responsive acceptance instructions | Task 5 |
| No `TSS_ReportSummary` writes and no live run during implementation | Global constraints, Tasks 2–5 |

## Plan Self-Review

- Spec coverage: every approved design section is mapped above; no runtime REP code or report formula change is planned.
- Placeholder scan: this plan contains no deferred implementation markers. Every task names files, symbols, expected contracts and test commands.
- Type consistency: the public function is consistently `seedRepFr01AcceptanceData`; fixture builder is `createFixtureDefinition`; cleanup confirmation is `RECYCLE_REP_FR_01_QA_V1`; manifests use `created`/`reused` arrays everywhere.
- Scope: the plan remains one isolated SharePoint fixture helper plus co-located documentation/tests. It deliberately excludes generic TKT/SLA seed framework work.
