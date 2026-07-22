# HTKT SLA Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver an HTKT SLA module that runs from JSON seed data without SharePoint, supports policy versioning, business calendars, ticket clock projections, monitoring and idempotent alerts.

**Architecture:** `supportSla` holds framework-independent domain contracts and services. `supportMock` persists the same contracts in browser local storage, seeding only on first use from typed JSON. UI calls view models; ticket workflows call a narrow projection service.

**Tech Stack:** TypeScript 4.7, React 17, SPFx, Jest, JSON fixtures, browser localStorage.

## Global Constraints

- No page, component or ticket workflow reads JSON/local storage directly.
- A published SLA policy is immutable. Replacing it publishes a new version and retires its predecessor.
- Persist ISO strings; hydrate domain values to `Date`.
- Monitoring takes explicit `asOf`; no browser timer is authoritative.
- Each behavior starts with a failing test.

---

### Task 1: Define SLA policy and calendar contracts

**Files:**
- Create: `src/features/supportSla/models/ISlaPolicyCatalog.ts`
- Create: `src/features/supportSla/models/IBusinessCalendar.ts`
- Create: `src/features/supportSla/services/SlaPolicyService.ts`
- Create: `test/features/supportSla/services/SlaPolicyService.test.ts`
- Modify: `src/features/supportCatalog/models/ISlaPolicy.ts`
- Modify: `src/features/supportCatalog/index.ts`

**Produces:** `ISlaPolicyCatalog`, `IBusinessCalendarRepository`, and a policy service with `publishNextVersion` and `retire`.

- [ ] Write a failing policy test.

```ts
await expect(service.publishNextVersion(actor, validInput)).resolves.toMatchObject({
  code: "NORTH-HIGH", version: 2, isActive: true,
});
await expect(service.publishNextVersion(actor, invalidThresholds)).rejects.toThrow("threshold");
```

- [ ] Run `env -u NODE_EXTRA_CA_CERTS npx --yes node@18 node_modules/jest/bin/jest.js test/features/supportSla/services/SlaPolicyService.test.ts --runInBand`; expect missing-service failure.
- [ ] Implement validation for catalog permission, positive targets, valid threshold ordering and immutable next-version publication.
- [ ] Re-run the focused test; expect pass.
- [ ] Commit with `feat: add HTKT SLA policy versioning`.

### Task 2: Persist mock policy and calendar data

**Files:**
- Create: `src/features/supportMock/MockSlaPolicyCatalog.ts`
- Create: `src/features/supportMock/MockBusinessCalendarRepository.ts`
- Modify: `src/features/supportMock/data/catalog.json`
- Modify: `src/features/supportMock/MockSupportData.ts`
- Modify: `src/features/supportMock/index.ts`
- Create: `test/features/supportMock/MockSlaPolicyCatalog.test.ts`

**Produces:** Seed-once local storage, policy clone-on-read, atomic mock publish/retire and a test-only reset.

- [ ] Write a failing repository test.

```ts
const published = await catalog.publish(nextPolicy, 501);
expect(published.version).toBe(2);
expect((await catalog.getById(501))?.isActive).toBe(false);
expect((await catalog.getById(published.id))?.code).toBe("SLA-N-HIGH-V2");
```

- [ ] Run the new test; expect a missing-module failure.
- [ ] Implement a small storage adapter that reads/seeds/writes one schema-versioned state document and returns cloned records.
- [ ] Re-run focused tests; expect pass.
- [ ] Commit with `feat: persist mock SLA catalog state`.

### Task 3: Project clocks onto tickets

**Files:**
- Create: `src/features/supportSla/models/ITicketSla.ts`
- Create: `src/features/supportSla/services/TicketSlaProjectionService.ts`
- Create: `test/features/supportSla/services/TicketSlaProjectionService.test.ts`
- Modify: `src/features/tickets/models/ITicket.ts`
- Modify: `src/features/tickets/services/TicketWorkflowService.ts`
- Modify: `src/features/tickets/models/ITicketRepository.ts`
- Modify: `src/features/tickets/repositories/TicketRepository.ts`
- Modify: `src/features/tickets/config/ticketSharePointSchema.ts`

**Produces:** Pinned policy/version, target clocks/due dates and `SlaUpdated` audit events.

- [ ] Write a failing projection test.

```ts
const projection = service.start(policy, openedAt);
expect(projection.responseDueAt).toEqual(new Date("2026-07-22T00:30:00Z"));
expect(service.pause(projection, "PendingVendor", asOf).clocks.response.pausedAt).toEqual(asOf);
```

- [ ] Run the test; expect missing service.
- [ ] Implement target clocks, due-date calculation and policy-version pinning.
- [ ] Extend workflow tests to prove triage stores the projection and pending/resume states audit SLA changes.
- [ ] Re-run projection and ticket-workflow suites; expect pass.
- [ ] Commit with `feat: project SLA clocks onto HTKT tickets`.

### Task 4: Monitor clocks and record idempotent alerts

**Files:**
- Create: `src/features/supportSla/models/ISlaAlert.ts`
- Create: `src/features/supportSla/services/SlaMonitoringService.ts`
- Create: `src/features/supportMock/MockSlaAlertRepository.ts`
- Create: `test/features/supportSla/services/SlaMonitoringService.test.ts`
- Create: `test/features/supportMock/MockSlaAlertRepository.test.ts`
- Modify: `src/features/tickets/viewmodels/useTicketListVM.ts`

**Produces:** Target state evaluation and persisted warning/breach candidates keyed by ticket, target, state and policy version.

- [ ] Write failing monitoring and duplicate-alert tests.

```ts
expect(result.alerts).toContainEqual(expect.objectContaining({ target: "Response", state: "AtRisk" }));
await repository.appendIfAbsent(result.alerts[0]);
await repository.appendIfAbsent(result.alerts[0]);
expect(await repository.getAll()).toHaveLength(1);
```

- [ ] Run focused suites; expect missing-module failure.
- [ ] Implement deterministic evaluation and `appendIfAbsent`.
- [ ] Re-run focused suites; expect pass.
- [ ] Commit with `feat: monitor HTKT SLA and persist alerts`.

### Task 5: Provide management UI

**Files:**
- Create: `src/features/supportSla/viewmodels/useSlaPolicyVM.ts`
- Create: `src/features/supportSla/pages/SlaManagementPage.tsx`
- Create: `src/features/supportSla/components/SlaPolicyTable.tsx`
- Create: `src/features/supportSla/components/SlaPolicyVersionForm.tsx`
- Create: `src/features/supportSla/components/BusinessCalendarPanel.tsx`
- Create: `src/features/supportSla/components/SlaOperationsSummary.tsx`
- Create: `test/features/supportSla/viewmodels/useSlaPolicyVM.test.ts`
- Modify: `src/core/helper/pageFactory.tsx`

**Produces:** SLA route with version publishing, retire action, calendar setup and current warning/at-risk/breach summary.

- [ ] Write a failing view-model test that publishes a version and reloads the list.
- [ ] Run the suite; expect missing-view-model failure.
- [ ] Implement view model and presentational components using page primitives.
- [ ] Re-run UI/view-model suite; expect pass.
- [ ] Commit with `feat: add HTKT SLA management UI`.

### Task 6: Verify and document the operational contract

**Files:**
- Modify: `docs/architecture/htkt-sharepoint-contract.md`
- Create: `docs/runbooks/htkt-sla-operations.md`

- [ ] Document ticket SLA projection fields, mock reset behavior, future scheduled monitoring and SharePoint adapter boundary.
- [ ] Run `env -u NODE_EXTRA_CA_CERTS npx --yes node@18 node_modules/jest/bin/jest.js --runInBand`; expect no failed suite.
- [ ] Run `env -u NODE_EXTRA_CA_CERTS npx --yes node@18 node_modules/typescript/bin/tsc --noEmit --pretty false`; expect exit 0.
- [ ] Run `env -u NODE_EXTRA_CA_CERTS npx --yes node@18 node_modules/gulp/bin/gulp.js build --ship`; record PostCSS stderr warning separately if TypeScript completes.
- [ ] Commit with `docs: document HTKT SLA operations`.

