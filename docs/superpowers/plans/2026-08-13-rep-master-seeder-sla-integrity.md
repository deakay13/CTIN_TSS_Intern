# REP Master Seeder SLA Integrity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Seed a complete and verifiable SLA graph for the `REP-MASTER-QA` fixture so SLA Risk and SLA Timeline can reconstruct its state.

**Architecture:** Extend only the standalone DevTools seeder. It will select a valid existing SLA definition using the fields REP reads, write deterministic `START` plus final-state events for each seeded TicketSLA, and read back the QA graph before reporting success. It will not repair arbitrary non-QA production tickets.

**Tech Stack:** Browser JavaScript, SharePoint REST/OData, Jest, Node syntax checking.

---

### Task 1: Test SLA graph verification

**Files:**

- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`
- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js`

- [ ] Add a test whose QA TicketSLA references an existing valid definition and has a `START` event; expect verification success.
- [ ] Add tests that reject a missing definition and a TicketSLA without a state-changing event.
- [ ] Implement pure `buildSlaIntegrityVerification` and include its failures in `buildVerification.success`.
- [ ] Run `npx jest test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts --runInBand --silent` and expect PASS.

### Task 2: Seed deterministic SLA events

**Files:**

- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js`
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`

- [ ] Add tests for event intents: every SLA gets `START`; `At Risk`, `Breached`, and `Met` get its corresponding final state-changing event.
- [ ] Add `TSS_TicketSLAEvents` to the script contract and preflight its required fields and event choices.
- [ ] After TicketSLA writes and read-back, create only missing event intents with `TicketIdId`, `TicketSLAIdId`, `EventType`, and `OccurredAt`.
- [ ] Run the focused Jest test and `node --check .docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js`; expect both PASS.

### Task 3: Verify the complete QA graph

**Files:**

- Modify: `.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js`
- Modify: `test/docs/sharepoint/rep/SeedRepMasterSeeder.test.ts`

- [ ] Read SLA Definitions with `Id,SlaCode,OData__UIVersionString,SeverityId/Level` and validate that every QA TicketSLA definition is present and complete.
- [ ] Read QA SLA events by QA Ticket IDs, retain only rows belonging to QA TicketSLA IDs, and verify all required state-changing events are present.
- [ ] Fail with `SEED_VERIFICATION_FAILED` before the completion log if ticket/SLA/event/definition checks do not pass.
- [ ] Run focused Jest, syntax check, and `git diff --check`; leave changes unstaged.

## Scope review

- Covers valid definition selection, event creation, and complete QA-only graph verification.
- Does not mutate Ticket `852` or any non-`REP-MASTER-QA` record. That record remains a separate data-repair or REP-quarantine decision.
