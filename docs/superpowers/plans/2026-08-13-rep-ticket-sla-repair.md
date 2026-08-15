# REP TicketSLA Repair Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an explicit, verified repair path for user-selected TicketSLA records whose SLA Definition or state-event graph prevents REP from loading.

**Architecture:** Keep the repair implementation inside the standalone SharePoint seeder. The option normalizes a caller-provided allowlist, updates only `SLADefinitionIdId` on those TicketSLA records, backfills missing state events, and reuses graph verification before returning success. Default QA seed behavior remains unchanged.

**Tech Stack:** Browser JavaScript, SharePoint REST/OData, Jest/ts-jest.

---

### Task 1: Specify repair option behaviour with failing tests

**Files:**
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`

- [ ] **Step 1: Write failing option-normalization and operation tests**

```ts
it("normalizes only unique positive repair TicketSLA identifiers", () => {
  expect(seeder.normalizeOptions({ repairTicketSlaIds: [782, "782", 0, -1, "x", 783] }))
    .toMatchObject({ repairTicketSlaIds: [782, 783] });
});

it("builds a repair update that changes only the SLA definition lookup", () => {
  expect(seeder.buildTicketSlaRepairOperations([
    { Id: 782, TicketIdId: 852, SLADefinitionIdId: 1, SlaStatus: "Breached" },
  ], 7)).toMatchObject([{
    method: "MERGE",
    body: { SLADefinitionIdId: 7 },
  }]);
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: FAIL because the normalizer does not expose `repairTicketSlaIds` and `buildTicketSlaRepairOperations` does not exist.

- [ ] **Step 3: Implement the smallest option and repair-operation helpers**

```js
function normalizePositiveIds(values) {
  var seen = {};
  return (Array.isArray(values) ? values : []).reduce(function(ids, value) {
    var id = Number(value);
    if (Number.isInteger(id) && id > 0 && !seen[id]) { seen[id] = true; ids.push(id); }
    return ids;
  }, []);
}

function buildTicketSlaRepairOperations(slas, slaDefId) {
  return slas.map(function(sla) {
    return { listTitle: LISTS.ticketSla, key: "TicketSLA#" + sla.Id, method: "MERGE",
      url: "lists/getByTitle('" + LISTS.ticketSla + "')/items(" + sla.Id + ")",
      body: { SLADefinitionIdId: slaDefId } };
  });
}
```

- [ ] **Step 4: Run the focused test to verify it passes**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: PASS.

- [ ] **Step 5: Verify task**

Confirm the default option has an empty repair ID list and no test requires a live SharePoint call. Leave changes unstaged.

### Task 2: Read, repair, and verify only requested TicketSLA records

**Files:**
- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js`
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`

- [ ] **Step 1: Write failing target validation and graph-verification tests**

```ts
it("rejects repair targets that are not returned by SharePoint", () => {
  expect(() => seeder.assertRepairTargets([782], [])).toThrow("REPAIR_TICKET_SLA_NOT_FOUND: 782");
});

it("requires the repaired ticket SLA graph to contain a usable definition and its state events", () => {
  const result = seeder.buildVerification({
    tickets: [{ Id: 852, Title: "Production ticket", Status: "InProgress" }],
    slas: [{ Id: 782, TicketIdId: 852, SLADefinitionIdId: 7, SlaStatus: "Breached" }],
    definitions: [{ Id: 7, SlaCode: "STANDARD", OData__UIVersionString: "1.0", SeverityId: { Level: "Normal" } }],
    events: [
      { TicketIdId: 852, TicketSLAIdId: 782, EventType: "START", OccurredAt: "2026-08-01T00:00:00.000Z" },
      { TicketIdId: 852, TicketSLAIdId: 782, EventType: "BREACH", OccurredAt: "2026-08-02T00:00:00.000Z" },
    ],
    expectedTicketCount: 1, expectedSlaCount: 1, failures: [],
  });
  expect(result.success).toBe(true);
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: FAIL because repair target validation is absent and graph verification is scoped only to QA ticket titles.

- [ ] **Step 3: Add targeted SharePoint reads and repair orchestration**

```js
async function getTicketSlaByIds(ids) {
  var filter = "(" + ids.map(function(id) { return "Id eq " + id; }).join(" or ") + ")";
  return getAllListItems(LISTS.ticketSla, "Id,TicketIdId,SLADefinitionIdId,SlaStatus", filter, 50);
}

async function repairTicketSlas(ids, slaDefId, digest, options) {
  var slas = await getTicketSlaByIds(ids);
  assertRepairTargets(ids, slas);
  await sendOperations(buildTicketSlaRepairOperations(slas, slaDefId), digest, options);
  var events = await getTicketSlaEventsForTicketIds(slas.map(function(sla) { return sla.TicketIdId; }));
  await sendOperations(buildMissingSlaEventOperations(slas, events), digest, options);
  return slas;
}
```

Invoke `repairTicketSlas` only after `apply: true` and only when `repairTicketSlaIds.length > 0`. Add a scoped verification helper that passes the exact repaired ticket and SLA rows, their definitions, and events to `buildVerification`.

- [ ] **Step 4: Run the focused test to verify it passes**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: PASS.

- [ ] **Step 5: Verify task**

Confirm the MERGE payload contains only `SLADefinitionIdId`, lookup reads use `$select` child properties with `$expand`, and an omitted repair list performs no production repair.

### Task 3: Validate complete behaviour and handoff

**Files:**
- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js`
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`

- [ ] **Step 1: Add a run-level dry-run test for repair IDs**

```ts
it("does not write a requested repair during dry-run", async () => {
  await expect(seeder.runRepMasterSeeder({ repairTicketSlaIds: [782] })).resolves.toMatchObject({
    applied: false, dryRun: true, repairTicketSlaIds: [782],
  });
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: FAIL until the dry-run result reports the validated requested IDs.

- [ ] **Step 3: Expose safe diagnostics and repair result metadata**

```js
var dryRun = {
  applied: false, dryRun: true,
  repairTicketSlaIds: options.repairTicketSlaIds,
  plannedTickets: expectedCounts.tickets,
  plannedTicketSla: expectedCounts.slas,
  existingQaTickets: existingTickets.length
};
```

Return `repairedTicketSlaIds` only after the post-repair scoped verification succeeds. Keep the existing final QA seed verification unchanged.

- [ ] **Step 4: Run all changed-code checks**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand; node --check .docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js; npx tsc --noEmit --pretty false`

Expected: all seeder tests pass, JavaScript syntax check exits zero, TypeScript exits zero.

- [ ] **Step 5: Manual SharePoint handoff verification**

Run in the SharePoint DevTools console:

```js
await runRepMasterSeeder({ repairTicketSlaIds: [782] });
await runRepMasterSeeder({ apply: true, repairTicketSlaIds: [782] });
```

Expected: the first command performs no writes; the second reports TicketSLA `782` repaired. Reload REP and verify there is no `REPORT_SLA_TIMELINE_SLA_DEFINITION_NOT_FOUND` for ticket `852`. Leave changes unstaged for user review and commit.
