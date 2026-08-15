# REP Shared Source Performance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deduplicate Phase 2 source loads and remove redundant SLA Risk detail hydration while preserving report results and KPI cache behavior.

**Architecture:** Add a short-lived in-flight source broker at the Phase 2 service boundary. Extend source SLA facts with `ResolutionDueAt`, then calculate SLA Risk directly from source facts. Keep KPI rebuild isolated.

**Tech Stack:** React 17, TypeScript 4.7, Jest, SharePoint REST through existing repositories.

---

### Task 1: Extend source SLA facts

**Files:**
- Modify: `src/features/reporting/domain/models/ReportFacts.ts`
- Modify: `src/features/reporting/config/reportSharePointSchema.ts`
- Modify: `src/features/reporting/repositories/ReportSharePointMapper.ts`
- Modify: `src/features/reporting/repositories/SharePointReportRepository.ts`
- Test: `test/features/reporting/repositories/ReportSharePointMapper.test.ts`

- [x] Add optional `resolutionDueAt?: string` to `IReportTicketSlaFact`.
- [x] Select `ResolutionDueAt` from `TSS_TicketSLA`.
- [x] Map it with the existing ISO-date validation helper.
- [x] Add/retain mapper assertions for valid and invalid date behavior.
- [x] Run the focused mapper test.

### Task 2: Add the in-flight source broker

**Files:**
- Create: `src/features/reporting/services/ReportSourceDataBroker.ts`
- Modify: `src/features/reporting/services/createReportPhase2Services.ts`
- Test: `test/features/reporting/services/ReportSourceDataBroker.test.ts`

- [x] Implement a stable key from date range, resolved filter, and data-scope values, excluding the per-call abort signal and build timestamp.
- [x] Return one in-flight promise for equivalent concurrent requests and retain the successful snapshot for 15 seconds.
- [x] Pass a request without a consumer signal and with a broker-owned budget to the underlying repository, then assert each caller's budget before returning.
- [x] Instantiate one broker in `createReportPhase2Services` and inject it into both detail and workload readers.
- [x] Test deduplication and separation by scope/query.

### Task 3: Calculate SLA Risk from source facts

**Files:**
- Modify: `src/features/reporting/services/ReportDetailReadService.ts`
- Modify: `test/features/reporting/services/ReportDetailReadService.test.ts`

- [x] Replace `loadSlaRiskTicketRows` and `loadSlaRows` calls with source ticket/SLA indexes.
- [x] Preserve quarantine filtering, sorting, pagination, remaining-minute calculation, and data-quality output.
- [x] Preserve the existing source-invalid error when a risk ticket has no source SLA row.
- [x] Add a test proving SLA Risk returns the expected row and does not call detail hydration methods.
- [x] Run focused detail and workload tests.

### Task 4: Verify integration and repository state

**Files:**
- Modify only files required by Tasks 1-3.

- [x] Run focused reporting tests and TypeScript/Jest checks available in the repository.
- [x] Run `git diff --check`.
- [x] Run GitNexus change detection; leave all changes unstaged.
- [x] Record remaining broad-suite failures if they are pre-existing and unrelated.
