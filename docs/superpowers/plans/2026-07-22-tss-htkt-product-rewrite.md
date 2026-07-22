# TSS HTKT Product Rewrite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace CTIN-TSS project/worklog business logic with a clean HTKT 3-miền product that operates tickets, support-project contracts, SLA, on-call, assets/RMA, and operational dashboards.

**Architecture:** Retain only platform infrastructure (SPFx shell, generic SharePoint repository, responsive primitives, HRM directory, Power Automate transport, and import/export tooling). Replace the active product domain with independent bounded modules; Tickets and immutable TicketEvents are the operational source of truth, while SupportProjects, SlaPolicies, Assets, support access, and rotations are master data.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI 8, SharePoint REST, Power Automate, ExcelJS, Jest 29/ts-jest 29.

## Global Constraints

- Do not reuse `LST_Projects`, `LST_WorkLog`, `LST_Plan`, or their DTOs for HTKT.
- Do not hard-code target URLs, list titles, recipient addresses, calendar values, field internal names, or Power Automate workflow URLs. All target-specific values flow from `.env`/`.env.staging` to generated `EnvConfig.ts` and test mocks.
- Do not edit generated `src/config/EnvConfig.ts` manually.
- Keep modules narrow: models contain types, repositories map SharePoint, services own business rules, viewmodels orchestrate a page, and components render props only.
- Use named TypeScript types and command objects; do not pass untyped `any` across feature boundaries.
- All ticket mutations append an audit event. UI action visibility is not authorization; repository/service methods require explicit access scope.
- Tests precede new production behavior. Build with Node 18.

---

### Task 1: Establish HTKT configuration, shared types, and a working test harness

**Files:**
- Create: `docs/architecture/htkt-sharepoint-contract.md`
- Create: `src/features/supportCore/models/SupportEnums.ts`
- Create: `src/features/supportCore/models/SupportTypes.ts`
- Create: `src/features/supportCore/index.ts`
- Create: `test/features/supportCore/models/SupportEnums.test.ts`
- Modify: `.env`, `.env.staging`, `test/__mocks__/envConfig.ts`
- Modify: `package.json`, `package-lock.json`

**Produces:** `SupportRegion`, `SupportLevel`, `SupportRole`, `TicketSource`, `TicketSeverity`, `TicketStatus`, `SlaState`, `TicketEventType`; all later modules import these from `@features/supportCore`.

- [x] Write failing enum/transition tests that expect the seven regions/levels/status vocabularies declared in the design and reject an unknown status.
- [x] Run the focused test and confirm failure occurs because `@features/supportCore` does not exist.
- [x] Add only the enums/types required by those tests and export them through one feature barrel.
- [x] Add title/key configuration variables for all HTKT lists, mailbox, default timezone, and feature flags to both environment files and test mock. Use empty strings only for target values the user has not supplied.
- [x] Repair the Jest 29 dependency tree so `npm test` can load `ts-jest`; preserve Jest/ts-jest major version compatibility.
- [x] Run the focused test and full `npm test`; record any non-HTKT legacy failure before proceeding.
- [x] Commit: `chore: establish HTKT platform contract`.

### Task 2: Implement explicit HTKT access and staff-skill data

**Files:**
- Create: `src/features/supportAccess/models/ISupportAccess.ts`
- Create: `src/features/supportAccess/models/IStaffProfile.ts`
- Create: `src/features/supportAccess/repositories/SupportAccessRepository.ts`
- Create: `src/features/supportAccess/services/SupportAccessService.ts`
- Create: `src/features/supportAccess/index.ts`
- Create: `test/features/supportAccess/services/SupportAccessService.test.ts`

**Produces:** `SupportAccessService.getAccess(email): Promise<ISupportAccess>`, `canAccessRegion(access, region)`, `canPerform(access, action)`.

- [x] Write failing tests for inactive staff, L1 restricted to home region, RegionalLead with approved cross-region access, OperationsManager global access, and an action denied to ExecutiveReader.
- [x] Implement the repository with a single staff-profile lookup and explicit region/skill mappings; reuse `DepartmentRepository` only to resolve display names/email.
- [x] Implement pure authorization helpers and expose no mutable access object.
- [x] Run focused tests, then verify the service returns a deny-by-default result on repository failure.
- [ ] Commit: `feat: add HTKT access and staff profile domain`.

### Task 3: Implement support-project, SLA, and asset master-data domain

**Files:**
- Create: `src/features/supportCatalog/models/ISupportProject.ts`
- Create: `src/features/supportCatalog/models/ISlaPolicy.ts`
- Create: `src/features/supportCatalog/models/IAsset.ts`
- Create: `src/features/supportCatalog/repositories/SupportProjectRepository.ts`
- Create: `src/features/supportCatalog/repositories/SlaPolicyRepository.ts`
- Create: `src/features/supportCatalog/repositories/AssetRepository.ts`
- Create: `src/features/supportCatalog/services/SupportCatalogService.ts`
- Create: `src/features/supportCatalog/index.ts`
- Create: `test/features/supportCatalog/services/SupportCatalogService.test.ts`

**Produces:** `SupportCatalogService.resolveTicketContext({ supportProjectId, assetId, severity, occurredAt })` returning the resolved service windows, matching SLA policy and explicit validation warnings.

- [x] Write failing tests for an active matching policy, expired customer service, expired vendor service, absent policy, and asset/project mismatch.
- [x] Map SharePoint lookups and list fields in repositories; query by indexed business keys/IDs and page collections rather than fetch all rows for a queue request.
- [x] Implement context resolution with no automatic fallback to a different project or policy.
- [ ] Run focused tests and commit: `feat: add HTKT support catalog`.

### Task 4: Implement ticket lifecycle, numbering, audit, and SLA clock services

**Files:**
- Create: `src/features/tickets/models/ITicket.ts`
- Create: `src/features/tickets/models/ITicketEvent.ts`
- Create: `src/features/tickets/models/ISlaClock.ts`
- Create: `src/features/tickets/services/TicketNumberService.ts`
- Create: `src/features/tickets/services/TicketWorkflowService.ts`
- Create: `src/features/tickets/services/SlaClockService.ts`
- Create: `src/features/tickets/repositories/TicketRepository.ts`
- Create: `src/features/tickets/repositories/TicketEventRepository.ts`
- Create: `src/features/tickets/index.ts`
- Create: `test/features/tickets/services/TicketWorkflowService.test.ts`
- Create: `test/features/tickets/services/SlaClockService.test.ts`

**Produces:** `create`, `triage`, `assign`, `changeStatus`, `escalate`, `resolve`, and `close` workflow commands; each command accepts actor access and appends an immutable event.

- [ ] Write failing tests for number format/collision retry, legal/illegal transitions, mandatory triage data, unauthorized assignment, resolution evidence, closure evidence, 24x7 deadline, business-hours deadline, pause/resume, and 50/80/100 percent SLA state.
- [ ] Implement minimal command discriminated unions and an explicit status-transition map; do not expose generic patch methods from the service.
- [ ] Implement deterministic SLA calculation from policy/calendar input; persist clock anchors and selected policy version on a ticket.
- [ ] Add repositories that map one concise ticket row for queues and obtain event/communication details separately for a detail view.
- [ ] Run focused tests and commit: `feat: add audited HTKT ticket workflow`.

### Task 5: Implement escalation, notification intents, on-call coverage, and RMA workflow

**Files:**
- Create: `src/features/tickets/services/EscalationService.ts`
- Create: `src/features/tickets/services/TicketNotificationService.ts`
- Create: `src/features/tickets/templates/ticketEmailTemplates.ts`
- Create: `src/features/onCall/models/IOnCallRotation.ts`
- Create: `src/features/onCall/repositories/OnCallRepository.ts`
- Create: `src/features/onCall/services/OnCallDispatchService.ts`
- Create: `src/features/assets/models/IAssetRmaCase.ts`
- Create: `src/features/assets/repositories/AssetRmaRepository.ts`
- Create: `src/features/assets/services/RmaWorkflowService.ts`
- Create: `test/features/tickets/services/EscalationService.test.ts`
- Create: `test/features/onCall/services/OnCallDispatchService.test.ts`
- Create: `test/features/assets/services/RmaWorkflowService.test.ts`

- [ ] Write failing tests for missing coverage, primary/backup selection, L2/L3/leadership escalation, duplicate notification suppression, invalid RMA transition, and replacement serial lineage.
- [ ] Implement pure escalation evaluation and notification intent generation; adapt intents to `PowerAutomateEmailService` in one service, never in a component.
- [ ] Implement on-call and RMA repositories/services with access checks, explicit state transitions, and ticket event append commands.
- [ ] Run focused tests and commit: `feat: add HTKT escalation on-call and RMA workflows`.

### Task 6: Replace routes and pages with the TSS operational experience

**Files:**
- Create: `src/features/tickets/components/Tickets/Tickets.tsx`
- Create: `src/features/tickets/components/TicketQueue/TicketQueue.tsx`
- Create: `src/features/tickets/components/TicketForm/TicketForm.tsx`
- Create: `src/features/tickets/components/TicketTimeline/TicketTimeline.tsx`
- Create: `src/features/tickets/pages/listPage/ListPage.tsx`
- Create: `src/features/tickets/pages/detailPage/DetailPage.tsx`
- Create: `src/features/tickets/viewmodels/useTicketListVM.ts`
- Create: `src/features/tickets/viewmodels/useTicketDetailVM.ts`
- Create: `src/features/onCall/pages/OnCallPage.tsx`
- Create: `src/features/supportCatalog/pages/SupportProjectsPage.tsx`
- Create: `src/features/supportCatalog/pages/AssetsPage.tsx`
- Create: `src/features/supportCatalog/pages/SlaPoliciesPage.tsx`
- Modify: `src/webparts/tss/Tss.tsx`
- Modify: `src/webparts/tss/routing/routes.tsx`
- Modify: `src/core/helper/routes_helper.tsx`
- Modify: `src/features/layout/sidebar/Sidebar.tsx`
- Modify: `src/features/layout/header/Header.tsx`
- Create: `test/features/tickets/viewmodels/useTicketListVM.test.ts`

- [ ] Write failing viewmodel tests for default active-ticket queue, access-scoped filter, SLA-sort order, action visibility, and a ticket detail refresh after a command.
- [ ] Register only TSS HTKT routes: dashboard, tickets, on-call, support projects, assets, SLA policies, staff/skills, and import/reconciliation.
- [ ] Remove imports and route elements for legacy project/worklog/plans/categories features from `Tss.tsx`; leave their source folders untouched until the final cleanup task.
- [ ] Implement presentational components with typed props and small SCSS modules; route pages use viewmodels, never call repositories directly.
- [ ] Run focused tests and commit: `feat: replace TSS navigation with HTKT operations`.

### Task 7: Replace worklog dashboard and import hub with HTKT read models

**Files:**
- Create: `src/features/operationsDashboard/models/IOperationsDashboard.ts`
- Create: `src/features/operationsDashboard/services/OperationsMetricsService.ts`
- Create: `src/features/operationsDashboard/repositories/OperationsDashboardRepository.ts`
- Create: `src/features/operationsDashboard/viewmodels/useOperationsDashboardVM.ts`
- Create: `src/features/operationsDashboard/pages/OperationsDashboardPage.tsx`
- Create: `src/features/supportImport/models/IImportValidation.ts`
- Create: `src/features/supportImport/services/SupportCatalogImportParser.ts`
- Create: `src/features/supportImport/services/SupportCatalogImportService.ts`
- Create: `src/features/supportImport/pages/SupportImportPage.tsx`
- Modify: `src/features/home/pages/HomePage.tsx`
- Modify: `src/features/home/viewmodels/useHomePageVM.ts`
- Modify: `src/features/systemSync/pages/ImportHubPage/ImportHubPage.tsx`
- Create: `test/features/operationsDashboard/services/OperationsMetricsService.test.ts`
- Create: `test/features/supportImport/services/SupportCatalogImportService.test.ts`

- [ ] Write failing tests for regional/global metric scope, at-risk/breached SLA counters, Critical/Major counts, workload counts, duplicate import keys and invalid foreign references.
- [ ] Implement indexed dashboard queries/read-model transformations; do not use browser-side full-collection aggregation for operational queues.
- [ ] Replace the worklog home dashboard with the operations dashboard. The old project/worklog widgets are no longer imported by any active route.
- [ ] Replace Excel history sync UI with staged HTKT master-data import: parse, validate, preview, confirm, assign batch ID, persist result, and allow batch reconciliation.
- [ ] Run focused tests and commit: `feat: add HTKT dashboard and controlled import`.

### Task 8: Remove inactive business domain and complete verification

**Files:**
- Delete: `src/features/projects/`
- Delete: `src/features/plans/`
- Delete: `src/features/reports/`
- Delete: `src/features/categories/`
- Delete: legacy project/worklog-specific tests
- Modify: `src/features/home/`, `src/core/helper/routes_helper.tsx`, `src/webparts/tss/Tss.tsx`, `src/core/models/sharepoint.ts`
- Create: `docs/runbooks/htkt-cutover.md`
- Create: `docs/runbooks/htkt-rollback.md`
- Create: `docs/runbooks/htkt-data-reconciliation.md`

- [ ] Confirm with `rg` that no active route/import references legacy feature modules, legacy environment keys or legacy SharePoint list titles.
- [ ] Delete the old feature folders with their tests in the same change; do not leave dead services, DTOs, mocks or route metadata.
- [ ] Document cutover gates, rollback feature flag, data reconciliation procedure, operating handoff and future production configuration checklist.
- [ ] Run `npm test`, `npm run build` under Node 18, `git diff --check`, and scan for dead legacy imports. Package the SPFx solution.
- [ ] Commit: `refactor: replace legacy domain with HTKT TSS`.

## Execution order and external dependency boundary

Tasks 1–7 can be built and tested against configuration-driven repository contracts without knowing the final production list values. Task 8's live cutover, SharePoint list provisioning, actual notification delivery, and production import must wait for the user-supplied TSS environment configuration and business-owned schema/permission approval. No code will invent real site URLs, mailboxes, list internal names, calendar hours, or vendor credentials.
