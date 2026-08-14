# REP SLA Timeline Diverse Seed Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Seed a deterministic 14-day REP SLA timeline with 192 visible SLA events and 26 sent escalation logs, without changing production records or making the final reconstructed SLA state contradictory.

**Architecture:** Extend only the browser-run QA seeder with a pure planner that selects existing `REP-MASTER-QA` TicketSLA rows by their current state. The planner emits deterministic, date-keyed event and notification intents; SharePoint reads use expanded lookup subproperties and existing idempotency keys/titles suppress re-run duplicates. A post-write verification reads the report-facing fields and requires the exact requested aggregate counts.

**Tech Stack:** JavaScript ES5-compatible browser DevTools script, SharePoint REST/OData, Jest/ts-jest.

---

## File structure

- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js`
  - Adds `TSS_NotificationLogs`, expanded preflight validation, deterministic diverse timeline builders, idempotent SharePoint operations, and aggregate verification.
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`
  - Covers exact planner volume, 14-day distribution, pause/resume ordering, idempotent keys, and escalation payloads.

### Task 1: Define and test the pure 14-day planner

**Files:**
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`
- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js:39-43,456-506,817-831`

- [x] **Step 1: Write the failing planner tests**

```ts
it("builds 192 diverse REP SLA events across 14 completed days", () => {
  const slas = Array.from({ length: 164 }, (_, index) => ({
    Id: index + 1,
    TicketIdId: index + 1001,
    SlaStatus: index < 88 ? "At Risk" : index < 136 ? "Breached" : "On Track",
  }));
  const plan = seeder.buildDiverseTimelinePlan(slas, new Date("2026-08-13T12:00:00.000Z"));
  expect(plan.events).toHaveLength(192);
  expect(plan.events.filter((item: any) => item.eventType === "WARN")).toHaveLength(88);
  expect(plan.events.filter((item: any) => item.eventType === "BREACH")).toHaveLength(48);
  expect(plan.events.filter((item: any) => item.eventType === "PAUSE")).toHaveLength(28);
  expect(plan.events.filter((item: any) => item.eventType === "RESUME")).toHaveLength(28);
  expect(new Set(plan.events.map((item: any) => item.dayKey))).toHaveLength(14);
});

it("keeps every PAUSE before its paired RESUME on the same SLA and day", () => {
  const slas = Array.from({ length: 164 }, (_, index) => ({
    Id: index + 1,
    TicketIdId: index + 1001,
    SlaStatus: index < 88 ? "At Risk" : index < 136 ? "Breached" : "On Track",
  }));
  const plan = seeder.buildDiverseTimelinePlan(slas, new Date("2026-08-13T12:00:00.000Z"));
  const pauses = plan.events.filter((item: any) => item.eventType === "PAUSE");
  pauses.forEach((pause: any) => {
    const resume = plan.events.find((item: any) => item.eventType === "RESUME" && item.pairKey === pause.pairKey);
    expect(new Date(resume.occurredAt).getTime()).toBeGreaterThan(new Date(pause.occurredAt).getTime());
  });
});
```

- [x] **Step 2: Run the focused test to verify it fails**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: FAIL because `buildDiverseTimelinePlan` is not exported.

- [x] **Step 3: Implement deterministic timeline intent construction**

Add the following constants and pure builder helpers to `seed-rep-master.js`:

```js
var DIVERSE_TIMELINE_DAYS = 14;
var WARN_PER_DAY = [4, 6, 8, 5, 7, 9, 4, 6, 8, 5, 7, 9, 4, 6];
var BREACH_PER_DAY = [2, 4, 3, 5, 2, 4, 3, 5, 2, 4, 3, 5, 2, 4];
var PAUSE_PAIR_PER_DAY = [1, 2, 2, 3, 1, 2, 3, 2, 1, 3, 2, 2, 1, 3];

function buildDiverseTimelinePlan(slas, now) {
  var atRisk = slas.filter(function(sla) { return sla.SlaStatus === "At Risk"; });
  var breached = slas.filter(function(sla) { return sla.SlaStatus === "Breached"; });
  var onTrack = slas.filter(function(sla) { return sla.SlaStatus === "On Track"; });
  if (atRisk.length < 88) throw new Error("TIMELINE_AT_RISK_CANDIDATES_REQUIRED:88");
  if (breached.length < 48) throw new Error("TIMELINE_BREACHED_CANDIDATES_REQUIRED:48");
  if (onTrack.length < 28) throw new Error("TIMELINE_ON_TRACK_CANDIDATES_REQUIRED:28");
  // For dayIndex 0..13 create T-14 through T-1; WARN uses only At Risk
  // rows and BREACH only Breached rows, so report reconstruction ends in
  // the same state as the TicketSLA record. PAUSE/RESUME never changes state.
  // Return { events, escalationCandidates } with Title/IdempotencyKey-like
  // deterministic keys derived from QA prefix, TicketSLA ID, dayKey, type,
  // and per-day sequence.
}
```

Implement local-time `occurredAt` creation at 09:00 for PAUSE, 15:00 for RESUME, 11:00 for WARN, and 12:00 for BREACH. Generate dates from T-14 through T-1, not future timestamps. Add `PAUSE` and `RESUME` to `SLA_EVENT_TYPES`, export `buildDiverseTimelinePlan`, and retain the current base START/terminal-event builder unchanged.

- [x] **Step 4: Run the focused test to verify it passes**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: PASS, including the new exact-count and ordering tests.

- [x] **Step 5: Verify the planner contract**

Confirm the arrays sum to 88 WARN, 48 BREACH, and 28 PAUSE/RESUME pairs: `88 + 48 + (28 * 2) = 192` events.

### Task 2: Persist idempotent timeline events and escalation logs

**Files:**
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`
- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js:26-36,475-506,552-583,779-814`

- [x] **Step 1: Write failing operation and escalation tests**

```ts
it("builds 26 Sent SLA escalation logs with deterministic keys", () => {
  const candidates = Array.from({ length: 48 }, (_, index) => ({
    ticketId: index + 1001,
    ticketSlaId: index + 1,
    ticketCode: `REP-MASTER-QA-${index + 1}`,
  }));
  const logs = seeder.buildSlaEscalationIntents(candidates, 7, new Date("2026-08-13T12:00:00.000Z"));
  expect(logs).toHaveLength(26);
  expect(logs.filter((item: any) => item.actionType === "EscalateL1")).toHaveLength(9);
  expect(logs.filter((item: any) => item.actionType === "EscalateL2")).toHaveLength(9);
  expect(logs.filter((item: any) => item.actionType === "EscalateL3")).toHaveLength(8);
  expect(logs.every((item: any) => item.sourceModule === "SLA" && item.status === "Sent")).toBe(true);
});

it("does not build duplicate SharePoint posts when the deterministic event or log key already exists", () => {
  const event = { key: "REP-MASTER-QA-TIMELINE-1-20260812-WARN-1", title: "REP-MASTER-QA-TIMELINE-1-20260812-WARN-1" };
  expect(seeder.buildMissingTimelineEventOperations([event], [{ Title: event.title }])).toEqual([]);
  expect(seeder.buildMissingEscalationOperations([{ idempotencyKey: "REP-MASTER-QA-ESC-1" }], [{ IdempotencyKey: "REP-MASTER-QA-ESC-1" }])).toEqual([]);
});
```

- [x] **Step 2: Run the focused test to verify it fails**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: FAIL because the escalation and idempotent operation builders are not exported.

- [x] **Step 3: Implement schema validation, read helpers, and post builders**

Add `notificationLogs: "TSS_NotificationLogs"` to `LISTS`. Extend `preflightSchema` with `getListFields(LISTS.notificationLogs)` and require these fields before any write:

```js
["Title", "EntityKey", "IdempotencyKey", "TicketId", "TicketSLAId", "ProjectId", "SLADefinitionId", "Target",
 "ActionType", "Channel", "RecipientsJson", "Status", "RetryCount", "MaxRetries",
 "SentAt", "SourceModule"]
```

Validate choice values `EscalateL1`, `EscalateL2`, `EscalateL3`, `Sent`, `Email`, and a supported target (`"resolution"`). Read existing events with `TicketId/Id` and `TicketSLAId/Id` in `$select` plus `$expand=TicketId,TicketSLAId`; read existing notifications with `TicketId/Id`, `TicketSLAId/Id`, and `IdempotencyKey` plus the same lookup expansion. Page with the existing helper and keep every request below 5,000 rows.

Create exactly 26 intents using the daily pattern `[1,2,3,1,2,3,1,2,3,1,2,2,1,2]`, rotate `EscalateL1`, `EscalateL2`, `EscalateL3`, and set this payload shape:

```js
{
  Title: intent.ticketCode,
  EntityKey: intent.idempotencyKey,
  IdempotencyKey: intent.idempotencyKey,
  TicketIdId: intent.ticketId,
  TicketSLAIdId: intent.ticketSlaId,
  ProjectIdId: lookups.projectId,
  SLADefinitionIdId: lookups.slaDefId,
  Target: "resolution",
  ActionType: intent.actionType,
  Channel: "Email",
  RecipientsJson: JSON.stringify(["qa.lead@ctin.vn"]),
  Status: "Sent",
  RetryCount: 0,
  MaxRetries: 5,
  SentAt: intent.sentAt,
  SourceModule: "SLA"
}
```

Use a `REP-MASTER-QA-TIMELINE-*` title for event identity and a `REP-MASTER-QA-ESC-*` `IdempotencyKey` for notification identity. Filter out records whose existing title/key already exists, then call the existing `sendOperations` only for the remaining POSTs.

- [x] **Step 4: Wire the write phase into the current seed sequence**

After the existing base SLA events are sent, retrieve the QA TicketSLA rows with their ticket codes, build the diverse timeline plan, read existing event/log identities, and write the two missing-operation lists. Add planned and created counts to dry-run and apply return values without changing the current repair or engineer workload paths.

- [x] **Step 5: Run the focused test to verify it passes**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: PASS, including 26-log distribution and duplicate suppression.

### Task 3: Verify report-facing results and regression-check the script

**Files:**
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`
- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js:731-814`

- [x] **Step 1: Write the failing aggregate verification test**

```ts
it("fails diverse timeline verification when a report-facing type count is incomplete", () => {
  const result = seeder.buildDiverseTimelineVerification({
    events: [{ EventType: "WARN" }],
    notifications: [],
  });
  expect(result).toMatchObject({
    success: false,
    failures: expect.arrayContaining(["TIMELINE_WARN_COUNT:1/88", "ESCALATION_COUNT:0/26"]),
  });
});
```

- [x] **Step 2: Run the focused test to verify it fails**

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: FAIL because `buildDiverseTimelineVerification` is not exported.

- [x] **Step 3: Implement post-write verification and expose it in the result**

Implement `buildDiverseTimelineVerification` to count only QA-marked timeline event titles and QA-marked notification idempotency keys. Require exactly 88 WARN, 48 BREACH, 28 PAUSE, 28 RESUME, and 26 `SourceModule: "SLA"` / `Status: "Sent"` escalation records with the L1/L2/L3 distribution 9/9/8. Require 14 distinct day keys in events. Combine this result with existing `verifySeededData`; throw `DIVERSE_TIMELINE_VERIFICATION_FAILED` when it fails and include the successful result in `runRepMasterSeeder` output.

- [x] **Step 4: Run syntax, focused Jest, and TypeScript checks**

Run: `node --check .docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js`

Expected: no output and exit code 0.

Run: `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand`

Expected: PASS.

Run: `npx tsc --noEmit --pretty false`

Expected: exit code 0.

- [ ] **Step 5: Perform the DevTools dry run only**

Run in the SharePoint page console:

```js
await runRepMasterSeeder();
```

Expected: `dryRun: true`, `plannedTimelineEvents: 192`, `plannedEscalations: 26`, and no `contextinfo` POST request. The user may then explicitly run `await runRepMasterSeeder({ apply: true });` in their SharePoint DevTools to write the QA-only data.

## Self-review

- Spec coverage: Task 1 supplies all 192 events across 14 completed days and protects final SLA reconstruction by choosing WARN/BREACH candidates whose stored state matches their final event. Task 2 adds report-filter-compatible, idempotent SharePoint records and exactly 26 sent escalations. Task 3 verifies all requested counts plus the report-facing metadata.
- Completeness check: each change has an exact field list, count, expected result, and command.
- Type consistency: timeline helpers use `eventType`, `dayKey`, `occurredAt`, and `pairKey`; escalation helpers use `idempotencyKey`, `actionType`, `sourceModule`, and `status` throughout tasks and tests.
