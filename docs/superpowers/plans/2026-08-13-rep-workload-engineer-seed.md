# REP Workload Engineer Seed Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Seed assigned QA tickets and valid worklogs so REP's Khối lượng công việc section shows three engineer rows.

**Architecture:** Extend only the standalone `REP-MASTER-QA` seeder. During apply it resolves a fixed, existing three-person SharePoint allowlist via `ensureUser`, uses their numeric IDs in `PrimaryAssigneeId`, and upserts deterministic Worklog activities for QA SLA tickets. Dry-run remains read-only, and final verification proves assignee and worklog coverage.

**Tech Stack:** Browser JavaScript, SharePoint REST/OData, Jest/ts-jest.

---

### Task 1: Define assignment and worklog seed behaviour through tests

**Files:**
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`

- [ ] **Step 1: Write failing deterministic assignment and worklog tests**

```ts
it("assigns every QA SLA ticket round-robin while preserving ACC-NOSLA as unassigned", () => {
  const assignments = seeder.buildQaAssigneePlan([
    { Id: 1, Title: "REP-MASTER-QA-ACC-NOSLA" },
    { Id: 2, Title: "REP-MASTER-QA-ACC-NEW" },
    { Id: 3, Title: "REP-MASTER-QA-BULK-1" },
    { Id: 4, Title: "REP-MASTER-QA-BULK-2" },
  ], { "minhnv@ctin.vn": 11, "tester02@ctin.vn": 13, "tester03@ctin.vn": 14 });
  expect(assignments).toEqual({ 2: 11, 3: 13, 4: 14 });
});

it("creates a positive-duration Worklog only for assigned QA SLA tickets", () => {
  const operations = seeder.buildQaWorklogOperations([
    { Id: 2, Title: "REP-MASTER-QA-ACC-NEW" },
  ], { 2: 11 });
  expect(operations[0].body).toMatchObject({ TicketIdId: 2, ActivityType: "Worklog", DurationMinutes: expect.any(Number) });
  expect(operations[0].body.DurationMinutes).toBeGreaterThan(0);
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: FAIL because assignment and worklog helper functions do not exist.

- [ ] **Step 3: Implement the minimal pure helpers**

```js
var QA_ENGINEER_EMAILS = ["minhnv@ctin.vn", "tester02@ctin.vn", "tester03@ctin.vn"];

function buildQaAssigneePlan(tickets, engineerIdsByEmail) {
  var assigneeIds = QA_ENGINEER_EMAILS.map(function(email) { return assertPositiveId(engineerIdsByEmail[email], "PrimaryAssignee." + email); });
  var eligible = tickets.filter(function(ticket) { return ticket.Title !== QA_PREFIX + "-ACC-NOSLA"; });
  return eligible.reduce(function(plan, ticket, index) { plan[assertPositiveId(ticket.Id, "Ticket.Id")] = assigneeIds[index % assigneeIds.length]; return plan; }, {});
}
```

Have `buildQaWorklogOperations` use `TicketIdId`, `ActivityType: "Worklog"`, `DurationMinutes: 15 + (ticketId % 4) * 15`, and a recent ISO `OccurredAt`.

- [ ] **Step 4: Run the focused test to verify it passes**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: PASS.

- [ ] **Step 5: Verify task**

Confirm pure helpers do not access SharePoint or make writes. Leave changes unstaged.

### Task 2: Add schema validation, user resolution, and idempotent QA writes

**Files:**
- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js`
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`

- [ ] **Step 1: Write failing preflight and payload tests**

```ts
it("requires the Person and DurationMinutes fields used by engineer seed data", async () => {
  await expect(seeder.preflightSchema()).resolves.toMatchObject({
    valid: false,
    missing: expect.arrayContaining(["PrimaryAssignee", "DurationMinutes"]),
  });
});

it("writes a resolved numeric Person ID, never an email, to a QA ticket", () => {
  const operation = seeder.buildQaAssigneeOperations([{ Id: 2, Title: "REP-MASTER-QA-ACC-NEW" }], { 2: 11 })[0];
  expect(operation.body).toEqual({ PrimaryAssigneeId: 11 });
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: FAIL until the new fields are validated and assignment operations are available.

- [ ] **Step 3: Implement SharePoint helpers and orchestration**

```js
async function ensureUserId(email, digest) {
  var payload = await spFetch("ensureuser('" + escapeOData(email) + "')", { method: "POST", headers: { "X-RequestDigest": digest } });
  return assertPositiveId(payload.Id || (payload.d && payload.d.Id), "PrimaryAssignee." + email);
}

async function resolveQaEngineerIds(digest) {
  var ids = {};
  for (var index = 0; index < QA_ENGINEER_EMAILS.length; index += 1) {
    ids[QA_ENGINEER_EMAILS[index]] = await ensureUserId(QA_ENGINEER_EMAILS[index], digest);
  }
  return ids;
}
```

Use the already-resolved form digest as `ensureUserId(email, digest)`; add `PrimaryAssignee` to the ticket preflight requirements and `DurationMinutes` plus `ActivityType` to the activity preflight requirements. Read existing QA activities by `TicketIdId`, detect an existing `Worklog` per ticket, and insert only absent worklogs.

- [ ] **Step 4: Run the focused test to verify it passes**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: PASS.

- [ ] **Step 5: Verify task**

Confirm `PrimaryAssigneeId` uses a numeric ensured Site User ID; activity/ticket lookup writes use numeric `TicketIdId`; all reads of the Person field select child fields and expand it.

### Task 3: Verify engineer data and complete handoff

**Files:**
- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js`
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`

- [ ] **Step 1: Write failing coverage-verification tests**

```ts
it("fails QA verification when an SLA ticket lacks an allowed assignee or valid Worklog", () => {
  const result = seeder.buildEngineerSeedVerification({
    tickets: [{ Id: 2, Title: "REP-MASTER-QA-ACC-NEW", PrimaryAssigneeId: 11 }],
    ticketIdsWithSla: [2],
    worklogs: [],
    allowedAssigneeIds: [11, 13, 14],
  });
  expect(result.success).toBe(false);
  expect(result.failures).toEqual(["WORKLOG_MISSING:2"]);
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: FAIL because engineer seed verification is absent.

- [ ] **Step 3: Implement post-write readback verification and return metadata**

```js
var engineerVerification = buildEngineerSeedVerification({
  tickets: qaTickets,
  ticketIdsWithSla: qaSlas.map(function(sla) { return sla.TicketIdId; }),
  worklogs: qaWorklogs,
  allowedAssigneeIds: QA_ENGINEER_EMAILS.map(function(email) { return engineerIds[email]; })
});
if (!engineerVerification.success) throw new Error("ENGINEER_SEED_VERIFICATION_FAILED: " + JSON.stringify(engineerVerification.failures));
```

Return `engineerSeed` counts only after verification succeeds. Add the read-only dry-run test ensuring no call has a non-GET method.

- [ ] **Step 4: Run all changed-code checks**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand; node --check .docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js; npx tsc --noEmit --pretty false`

Expected: focused seeder tests pass, JavaScript syntax check exits zero, and TypeScript exits zero.

- [ ] **Step 5: Manual SharePoint handoff verification**

Run in the SharePoint DevTools console:

```js
await runRepMasterSeeder();
await runRepMasterSeeder({ apply: true });
```

Expected: the first command is read-only. After the second command and REP reload, the Kỹ sư table contains rows for Nguyễn Văn Minh, Tester 02, and Tester 03, each with assigned tickets and a positive worklog duration. Leave changes unstaged for user review and commit.
