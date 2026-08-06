# REP-FR-01 QA Reset Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a dry-run-first reset mode that recycles exactly the complete `REP-FR-01-QA` SharePoint fixture graph, then lets operators invoke the existing seed flow separately.

**Architecture:** Keep `seedRepFr01AcceptanceData` as the only browser entry point. Reuse scoped fixture reads and the non-QA-reference scan; add a reset-plan builder for current QA rows and call the existing recycle client only after distinct confirmation.

**Tech Stack:** Browser CommonJS JavaScript, SharePoint REST, Jest/ts-jest, TypeScript tests.

## Global Constraints

- Target only `https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat`.
- No dependency or SPFx/runtime source change; never mutate `TSS_ReportSummary`.
- Reset accepts only rows from the 12 fixture lists; Severity is QA only when `Title` starts `REP-FR-01 QA`.
- Default is read-only; recycle requires `apply: true` and `RESET_REP_FR_01_QA_V1`.
- Do not stage, commit, push, or alter unrelated worktree changes.

---

### Task 1: Add reset plan and guarded execution

**Files:**

- Modify: `.docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js`
- Test: `test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts`

**Interfaces:**

- Consumes: `readFixtureState(client)`, `readNonFixtureMasterReferences(client, state)`, `getIdentityValue(row, identity)`, and `client.recycleItem`.
- Produces: `buildQaResetPlan(state)`, `applyQaResetPlan(client, plan, options)`, `runQaReset(options)`, `resetQa`, and `confirmReset`.

- [x] **Step 1: Write failing reset tests**

Create a complete state with QA records in all 12 lists. Assert that `buildQaResetPlan` returns valid operations ordered as Events, Activities, TicketSLA, Tickets, Devices, Vendor, Project, SLA Definitions, Calendars, Support Teams, Customers, Severity. Also assert an empty state is valid, a QA master with a non-QA reference returns `RESET_NON_QA_REFERENCE`, and no confirmation never calls digest or recycle.

- [x] **Step 2: Verify tests initially fail**

Run `npx jest test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts --runInBand`.

Expected: failures because `buildQaResetPlan` and reset routing do not exist.

- [x] **Step 3: Implement reset identities and plan validation**

Add `RESET_CONFIRMATION = "RESET_REP_FR_01_QA_V1"` and an immutable map of list title to existing identity field: `Title`, `SeverityCode`, `TeamCode`, `CustomerCode`, `SlaCodeVersion`, `ProjectCode`, `VendorID`, `DeviceCode`, `TicketCode`, then the three compound identities already handled by `getIdentityValue` for TicketSLA, Activity, and SLA Event.

Implement `buildQaResetPlan(state)` to iterate only those known lists in `state.lists`, validate each QA identity, reject duplicate IDs, and return only `{ listTitle, itemId, identity }` operations. A `nonFixtureReferences` hit on any master must invalidate the entire plan with `RESET_NON_QA_REFERENCE`; no force path is allowed. Sort operations child → parent in the tested order.

- [x] **Step 4: Implement reset runner and option routing**

Implement `applyQaResetPlan(client, resetPlan, options)` with its own `confirmReset === RESET_CONFIRMATION` gate, then one request digest and ordered `client.recycleItem` calls. Implement `runQaReset(options)` to read fixture state and references, return `{ applied: false, resetPlan }` by default, and call `applyQaResetPlan` only after the reset confirmation passes. Add `resetQa` and `confirmReset` to `normalizeOptions`; route `resetQa` before manifest cleanup; export `buildQaResetPlan` and `RESET_CONFIRMATION` for tests. Reset must return `{ applied: true, resetPlan, resetResult }` and never call `runSeed`.

- [x] **Step 5: Verify Task 1**

Run `node --check .docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js`, then `npx jest test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts --runInBand`, then `git diff --check`.

Expected: reset tests and existing fixture tests pass with no whitespace errors.

### Task 2: Document reset then seed

**Files:**

- Modify: `.docs/knowledge/sharepoint/REP/README.md`
- Test: `test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts`

**Interfaces:**

- Consumes: `seedRepFr01AcceptanceData({ resetQa: true })` and `RESET_REP_FR_01_QA_V1`.
- Produces: copy-paste operator instructions with a mandatory dry-run gate.

- [x] **Step 1: Write failing README assertions**

Assert the README contains `await seedRepFr01AcceptanceData({ resetQa: true });`, `RESET_REP_FR_01_QA_V1`, and `không tự seed`.

- [x] **Step 2: Verify documentation assertion fails**

Run `npx jest test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts --runInBand`.

Expected: failure until the reset section is written.

- [x] **Step 3: Add exact operator flow**

Document this sequence: dry-run reset; confirmed reset with `apply: true`; dry-run seed; confirmed seed. State that reset only recycles QA graph items, blocks non-QA references, excludes `TSS_ReportSummary`, and does not seed automatically.

- [x] **Step 4: Verify Task 2 and hand off**

Run `node --check .docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js`; run the targeted Jest file; run `git diff --check`; run `git status --short`. Report changed files and leave all changes unstaged.
