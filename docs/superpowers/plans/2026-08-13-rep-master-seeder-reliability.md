# REP Master Seeder Reliability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the REP master seeder dry-run-first, safely upsert QA records through direct SharePoint REST calls, and report only verified QA-scoped results.

**Architecture:** Keep the seed dataset and lookup builders in the existing standalone DevTools script. Replace its MIME `$batch` transport with a small SharePoint REST client, a bounded worker pool, explicit operation results, and post-write verification scoped by the `REP-MASTER-QA` ticket prefix. Export only pure planning/verification helpers when CommonJS is available so Jest can test them without a SharePoint session.

**Tech Stack:** Browser JavaScript, SharePoint REST/OData, Node `--check`, Jest 29 / TypeScript test harness.

---

## File structure

- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js` — standalone QA seeder, its request client, options, preflight, direct-write executor, cleanup guard, and verified report.
- Create: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts` — unit tests for the exported pure helpers and mocked REST client behavior.
- Modify: `.docs/knowledge/sharepoint/REP/README.md` — document the dry-run and confirmed apply commands for this seeder.

### Task 1: Establish the test seam and write regression tests

**Files:**

- Create: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`
- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js:1-626`

- [ ] **Step 1: Create the failing Jest test file with the required pure-helper expectations.**

```ts
// eslint-disable-next-line @typescript-eslint/no-var-requires
const seeder = require("../../../../.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js");

describe("REP master seeder options", () => {
  it("is dry-run unless apply is explicitly true and protects cleanup", () => {
    expect(seeder.normalizeOptions()).toMatchObject({ apply: false, cleanupDuplicates: false });
    expect(seeder.normalizeOptions({ apply: true })).toMatchObject({ apply: true, cleanupDuplicates: false });
    expect(seeder.normalizeOptions({ apply: true, cleanupDuplicates: true })).toMatchObject({
      apply: true, cleanupDuplicates: true,
    });
    expect(() => seeder.assertCleanupConfirmation({ apply: true, cleanupDuplicates: true })).toThrow("CLEANUP_CONFIRMATION_REQUIRED");
  });
});

describe("REP master seeder verification", () => {
  it("counts SLA only when its TicketId belongs to a QA ticket", () => {
    const result = seeder.buildVerification({
      tickets: [
        { Id: 1, Title: "REP-MASTER-QA-A", Status: "New" },
        { Id: 2, Title: "REP-MASTER-QA-B", Status: "Assigned" },
      ],
      slas: [
        { TicketIdId: 1, SlaStatus: "On Track" },
        { TicketIdId: 999, SlaStatus: "Breached" },
      ],
      expectedTicketCount: 2,
      expectedSlaCount: 1,
      failures: [],
    });

    expect(result.success).toBe(true);
    expect(result.ticketStatusCounts).toMatchObject({ New: 1, Assigned: 1 });
    expect(result.slaStatusCounts).toMatchObject({ "On Track": 1, Breached: 0 });
  });

  it("never reports success when a write failed or a count is incomplete", () => {
    expect(seeder.buildVerification({ tickets: [], slas: [], expectedTicketCount: 1, expectedSlaCount: 0, failures: [] }).success).toBe(false);
    expect(seeder.buildVerification({ tickets: [{ Id: 1, Title: "REP-MASTER-QA-A", Status: "New" }], slas: [], expectedTicketCount: 1, expectedSlaCount: 0, failures: [{ listTitle: "TSS_Tickets", status: 400 }] }).success).toBe(false);
  });
});
```

- [ ] **Step 2: Run the new test to prove the exports do not exist yet.**

Run:

```powershell
npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand
```

Expected: FAIL because `normalizeOptions` and `buildVerification` are not exported.

- [ ] **Step 3: Add a CommonJS-only export block and pure option/verification helpers to the seeder.**

Place these helpers before the IIFE closes; preserve browser operation by only reading `module` conditionally.

```js
var CLEANUP_CONFIRMATION = "RECYCLE_REP_MASTER_QA_DUPLICATES_V1";
var SEEDED_TICKET_STATUSES = ["New", "Assigned", "InProgress", "Waiting", "Resolved", "Closed", "Cancelled"];
var SEEDED_SLA_STATUSES = ["Breached", "At Risk", "On Track", "Met"];

function normalizeOptions(rawOptions) {
  var raw = rawOptions || {};
  return {
    apply: raw.apply === true,
    cleanupDuplicates: raw.cleanupDuplicates === true,
    confirmCleanup: raw.confirmCleanup,
    concurrency: Math.max(1, Math.min(4, Number(raw.concurrency) || 4)),
    delayMs: Math.max(0, Number(raw.delayMs) || CONFIG.delayMs)
  };
}

function assertCleanupConfirmation(options) {
  if (options.cleanupDuplicates && options.confirmCleanup !== CLEANUP_CONFIRMATION) {
    throw new Error("CLEANUP_CONFIRMATION_REQUIRED");
  }
}

function buildVerification(input) {
  var tickets = input.tickets || [];
  var qaTicketIds = {};
  tickets.forEach(function(ticket) { qaTicketIds[Number(ticket.Id)] = true; });
  var scopedSlas = (input.slas || []).filter(function(sla) { return qaTicketIds[Number(sla.TicketIdId)]; });
  var ticketStatusCounts = {};
  var slaStatusCounts = {};
  SEEDED_TICKET_STATUSES.forEach(function(status) { ticketStatusCounts[status] = 0; });
  SEEDED_SLA_STATUSES.forEach(function(status) { slaStatusCounts[status] = 0; });
  tickets.forEach(function(ticket) { if (ticketStatusCounts[ticket.Status] !== undefined) ticketStatusCounts[ticket.Status] += 1; });
  scopedSlas.forEach(function(sla) { if (slaStatusCounts[sla.SlaStatus] !== undefined) slaStatusCounts[sla.SlaStatus] += 1; });
  var failures = input.failures || [];
  return {
    success: failures.length === 0 && tickets.length === input.expectedTicketCount && scopedSlas.length === input.expectedSlaCount,
    tickets: tickets, slas: scopedSlas, ticketStatusCounts: ticketStatusCounts, slaStatusCounts: slaStatusCounts, failures: failures
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { normalizeOptions: normalizeOptions, assertCleanupConfirmation: assertCleanupConfirmation, buildVerification: buildVerification };
}
```

- [ ] **Step 4: Run the focused test.**

Run:

```powershell
npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand
```

Expected: PASS.

- [ ] **Step 5: Verify browser compatibility and leave changes unstaged.**

Run:

```powershell
node --check .docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js
git status --short -- .docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts
```

Expected: syntax check exits `0`; only the two planned paths appear as worktree changes. Do not stage or commit.

### Task 2: Replace `$batch` transport with diagnosable direct requests

**Files:**

- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js:99-160`
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`

- [ ] **Step 1: Extend the Jest test with direct-write failure diagnostics and create reconciliation.**

```ts
describe("REP master seeder direct write", () => {
  it("returns the SharePoint response body and does not mask an unreconciled 400", async () => {
    const fetchImpl = jest.fn().mockResolvedValue({ ok: false, status: 400, statusText: "Bad Request", text: async () => '{"error":{"message":{"value":"TicketType invalid"}}}' });
    const client = seeder.createSharePointClient({ fetchImpl, siteUrl: "https://tenant/sites/tss" });

    await expect(client.writeOperation({ listTitle: "TSS_Tickets", key: "REP-MASTER-QA-A", method: "POST", url: "lists/getByTitle('TSS_Tickets')/items", body: { TicketType: "Bad" } }, "digest"))
      .rejects.toThrow("TicketType invalid");
  });
});
```

- [ ] **Step 2: Run the focused test and confirm it fails because `createSharePointClient` is absent.**

Run:

```powershell
npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand
```

Expected: FAIL with `createSharePointClient is not a function`.

- [ ] **Step 3: Remove `sendBatch` and introduce the direct REST client plus bounded executor.**

Use relative list paths, nometadata headers, structured failure details, and no blind retry of create operations.

```js
function createSharePointClient(config) {
  var fetchImpl = config.fetchImpl || globalObject.fetch.bind(globalObject);
  var siteUrl = config.siteUrl || SITE_URL;
  async function writeOperation(operation, digest) {
    var headers = { "X-RequestDigest": digest, "Accept": "application/json;odata=nometadata", "Content-Type": "application/json;odata=nometadata" };
    if (operation.method === "MERGE") { headers["X-HTTP-Method"] = "MERGE"; headers["IF-MATCH"] = "*"; }
    var response = await fetchImpl(siteUrl + "/_api/web/" + operation.url, { method: operation.method === "MERGE" ? "POST" : operation.method, headers: headers, body: JSON.stringify(operation.body) });
    if (!response.ok) {
      var body = await response.text();
      throw new Error("WRITE_FAILED " + operation.listTitle + " " + operation.key + " HTTP " + response.status + ": " + body);
    }
    return { operation: operation, status: response.status };
  }
  return { writeOperation: writeOperation };
}

async function runOperations(operations, client, digest, options) {
  var results = [], failures = [], cursor = 0;
  async function worker() {
    while (cursor < operations.length) {
      var operation = operations[cursor++];
      try { results.push(await client.writeOperation(operation, digest)); }
      catch (error) { failures.push({ listTitle: operation.listTitle, key: operation.key, message: error.message }); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(options.concurrency, operations.length) }, worker));
  if (failures.length) throw Object.assign(new Error("SEED_WRITE_FAILED"), { failures: failures });
  return results;
}
```

Also add `listTitle` and `key` to every operation returned by `buildTicketOperation` and `buildTicketSlaOperations`; do not change their SharePoint URLs or business payloads in this task.

- [ ] **Step 4: Export the client and executor to the existing CommonJS export object, then run the focused test.**

Run:

```powershell
npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand
```

Expected: PASS; the error text contains `TicketType invalid`.

- [ ] **Step 5: Confirm the obsolete batch transport is no longer reachable.**

Run:

```powershell
rg -n "sendBatch|/_api/\$batch|multipart/mixed" .docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js
node --check .docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js
```

Expected: `rg` returns no matches and syntax check exits `0`.

### Task 3: Add schema preflight, guarded cleanup, and apply flow

**Files:**

- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js:216-625`
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`

- [ ] **Step 1: Add failing tests for dry-run and cleanup confirmation.**

```ts
it("does not fetch a digest or write in dry-run", async () => {
  const fetchImpl = jest.fn();
  await seeder.runRepMasterSeeder({ fetchImpl });
  expect(fetchImpl.mock.calls.some(([url]: [string]) => String(url).includes("contextinfo"))).toBe(false);
});

it("requires an exact cleanup confirmation before duplicate cleanup", () => {
  expect(() => seeder.assertCleanupConfirmation(seeder.normalizeOptions({ apply: true, cleanupDuplicates: true }))).toThrow("CLEANUP_CONFIRMATION_REQUIRED");
  expect(() => seeder.assertCleanupConfirmation(seeder.normalizeOptions({ apply: true, cleanupDuplicates: true, confirmCleanup: "RECYCLE_REP_MASTER_QA_DUPLICATES_V1" }))).not.toThrow();
});
```

- [ ] **Step 2: Run the test and confirm `runRepMasterSeeder` is not exported yet.**

Run:

```powershell
npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand
```

Expected: FAIL with `runRepMasterSeeder is not a function`.

- [ ] **Step 3: Refactor the global runner into an exported function with preflight before writes.**

```js
async function runRepMasterSeeder(rawOptions) {
  var options = normalizeOptions(rawOptions);
  assertCleanupConfirmation(options);
  var client = createSharePointClient({ fetchImpl: rawOptions && rawOptions.fetchImpl, siteUrl: SITE_URL });
  var preflight = await inspectRequiredSchema(client, [LISTS.tickets, LISTS.ticketSla]);
  if (!preflight.valid) return { applied: false, success: false, preflight: preflight };
  var plan = await buildSeedPlan(client);
  if (!options.apply) return { applied: false, success: false, dryRun: true, plan: plan, preflight: preflight };
  var digest = await getRequestDigest();
  if (options.cleanupDuplicates) await recycleDuplicateTickets(client, digest);
  var ticketResults = await runOperations(plan.ticketOperations, client, digest, options);
  var slaResults = await runOperations(plan.slaOperations, client, digest, options);
  var verification = await verifySeededData(client, plan);
  if (!verification.success) throw new Error("SEED_VERIFICATION_FAILED");
  return { applied: true, success: true, ticketResults: ticketResults, slaResults: slaResults, verification: verification };
}

globalObject.runRepMasterSeeder = runRepMasterSeeder;
```

Implement `inspectRequiredSchema` with `GET .../fields?$select=InternalName,Required,Choices`; require the ticket field names and configured choice values currently used by builders. Implement `recycleDuplicateTickets` through `/items(id)/recycle()` only after `assertCleanupConfirmation` has passed. Export `runRepMasterSeeder`.

- [ ] **Step 4: Run the focused test.**

Run:

```powershell
npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand
```

Expected: PASS; dry-run has no contextinfo request and cleanup confirmation test passes.

- [ ] **Step 5: Manually inspect the DevTools entrypoint contract.**

Verify that the usage comment at the top exposes exactly these commands:

```js
await runRepMasterSeeder();
await runRepMasterSeeder({ apply: true });
await runRepMasterSeeder({ apply: true, cleanupDuplicates: true, confirmCleanup: "RECYCLE_REP_MASTER_QA_DUPLICATES_V1" });
```

Expected: default call is read-only; the cleanup call is the only destructive option.

### Task 4: Scope the verification report and document use

**Files:**

- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js:post-apply verification section`
- Modify: `.docs/knowledge/sharepoint/REP/README.md:Master QA Seeder section`
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`

- [ ] **Step 1: Add the failing verification table test.**

```ts
it("includes every seeded ticket status and excludes non-QA SLA rows", () => {
  const report = seeder.buildVerification({
    tickets: [{ Id: 7, Title: "REP-MASTER-QA-C", Status: "Cancelled" }],
    slas: [{ TicketIdId: 7, SlaStatus: "Met" }, { TicketIdId: 8, SlaStatus: "Met" }],
    expectedTicketCount: 1, expectedSlaCount: 1, failures: [],
  });
  expect(Object.keys(report.ticketStatusCounts)).toEqual(["New", "Assigned", "InProgress", "Waiting", "Resolved", "Closed", "Cancelled"]);
  expect(report.slas).toHaveLength(1);
  expect(report.slaStatusCounts.Met).toBe(1);
});
```

- [ ] **Step 2: Run the focused test.**

Run:

```powershell
npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand
```

Expected: FAIL until the report calls `buildVerification` and uses all configured status keys.

- [ ] **Step 3: Replace the current console-table block with QA-scoped verified output.**

```js
var verification = buildVerification({
  tickets: qaTickets,
  slas: allTicketSlas,
  expectedTicketCount: plan.ticketOperations.length,
  expectedSlaCount: plan.slaOperations.length,
  failures: []
});
console.table({
  "TSS_Tickets - Total": { "Số lượng": verification.tickets.length },
  "TSS_Tickets - New": { "Số lượng": verification.ticketStatusCounts.New },
  "TSS_Tickets - Assigned": { "Số lượng": verification.ticketStatusCounts.Assigned },
  "TSS_Tickets - InProgress": { "Số lượng": verification.ticketStatusCounts.InProgress },
  "TSS_Tickets - Waiting": { "Số lượng": verification.ticketStatusCounts.Waiting },
  "TSS_Tickets - Resolved": { "Số lượng": verification.ticketStatusCounts.Resolved },
  "TSS_Tickets - Closed": { "Số lượng": verification.ticketStatusCounts.Closed },
  "TSS_Tickets - Cancelled": { "Số lượng": verification.ticketStatusCounts.Cancelled },
  "TSS_TicketSLA - Breached": { "Số lượng": verification.slaStatusCounts.Breached },
  "TSS_TicketSLA - At Risk": { "Số lượng": verification.slaStatusCounts["At Risk"] },
  "TSS_TicketSLA - On Track": { "Số lượng": verification.slaStatusCounts["On Track"] },
  "TSS_TicketSLA - Met": { "Số lượng": verification.slaStatusCounts.Met }
});
```

Read SLA with `Id,TicketIdId,SlaStatus`; keep only rows whose `TicketIdId` is in the QA ticket ID set. Throw `SEED_VERIFICATION_FAILED` before any success log if `verification.success` is false.

- [ ] **Step 4: Update the REP README with safe commands.**

Add a short subsection under `Master QA Seeder`:

````markdown
### REP master bulk fixture (dry-run first)

Paste `seed-data-total-rep/seed-rep-master.js` in DevTools on the TSS SharePoint site.

```js
await runRepMasterSeeder(); // read-only plan
await runRepMasterSeeder({ apply: true });
```

Duplicate cleanup is separate and requires explicit confirmation:

```js
await runRepMasterSeeder({
  apply: true,
  cleanupDuplicates: true,
  confirmCleanup: "RECYCLE_REP_MASTER_QA_DUPLICATES_V1"
});
```
````

- [ ] **Step 5: Run full targeted verification and leave work unstaged.**

Run:

```powershell
node --check .docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js
npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts --runInBand
git diff --check
git status --short -- .docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js .docs/knowledge/sharepoint/REP/README.md test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts
```

Expected: all commands exit `0`; no whitespace errors; only the three planned implementation paths are reported. Do not run live `apply` against SharePoint during local verification, and do not stage, commit, or push.

## Spec coverage review

- Dry-run/default apply and cleanup confirmation: Task 1 and Task 3.
- Direct REST with bounded concurrency and response-body diagnostics: Task 2.
- Required schema and lookup preflight: Task 3.
- Ticket/SLA phase ordering and failure propagation: Task 2 and Task 3.
- QA-scoped status report plus success gate: Task 1 and Task 4.
- Syntax, unit tests, diff hygiene, and unstaged handoff: every task, consolidated in Task 4.
