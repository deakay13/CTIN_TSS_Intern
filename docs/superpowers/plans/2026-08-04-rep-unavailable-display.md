# REP Unavailable Display Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace every unavailable-value `N/A` rendered by the REP UI with an em dash while preserving all report data semantics.

**Architecture:** Add a presentation-only helper under the REP Phase 2 component folder. Route the four existing REP components through that helper without changing domain `unavailable` unions, services, export adapters, or repositories.

**Tech Stack:** TypeScript 4.7, React 17, Fluent UI v8, Jest with react-test-renderer.

## Global Constraints

- Helper remains under `src/features/reporting/components/phase2/`; do not add it to `src/core`.
- Replace only UI placeholders in REP; do not change policies, models, SharePoint queries, RBAC, Data Scope, workflow, or export values.
- A valid numeric zero remains `0`; only an absent/unavailable value becomes `—`.
- Preserve React 17 and Fluent UI v8 compatibility; retain existing responsive desktop/tablet/mobile layouts.
- Do not stage, commit, push, or alter unrelated worktree changes.

---

### Task 1: Add a REP-local unavailable display helper

**Files:**
- Create: `src/features/reporting/components/phase2/ReportUnavailableDisplay.ts`
- Test: `test/features/reporting/components/ReportUnavailableDisplay.test.ts`

**Interfaces:**
- Produces: `REPORT_UNAVAILABLE_DISPLAY: "—"` for REP presentation components.
- Consumes: no domain, service, repository, or core dependency.

- [ ] **Step 1: Write the failing test**

```ts
import { REPORT_UNAVAILABLE_DISPLAY } from "../../../../src/features/reporting/components/phase2/ReportUnavailableDisplay";

it("uses an em dash as the REP unavailable-value display", () => {
  expect(REPORT_UNAVAILABLE_DISPLAY).toBe("—");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```powershell
npx jest --config jest.config.js --runInBand --forceExit test/features/reporting/components/ReportUnavailableDisplay.test.ts
```

Expected: FAIL because the module does not exist.

- [ ] **Step 3: Write minimal implementation**

```ts
export const REPORT_UNAVAILABLE_DISPLAY = "—";
```

- [ ] **Step 4: Run test to verify it passes**

Run:

```powershell
npx jest --config jest.config.js --runInBand --forceExit test/features/reporting/components/ReportUnavailableDisplay.test.ts
```

Expected: PASS.

### Task 2: Apply the helper to every REP unavailable UI value

**Files:**
- Modify: `src/features/reporting/components/phase2/ReportWorkloadReport.tsx:25-31`
- Modify: `src/features/reporting/components/phase2/ReportSlaRiskWidget.tsx:35-43`
- Modify: `src/features/reporting/components/phase2/ReportDrilldownList.tsx:36`
- Modify: `src/features/reporting/components/phase2/ReportCustomerProjectReport.tsx:8-20`
- Modify: `test/features/reporting/components/ReportWorkloadReport.test.ts`
- Modify: `test/features/reporting/components/ReportSlaRiskWidget.test.ts`
- Modify: `test/features/reporting/components/ReportCustomerProjectReport.test.ts`
- Test: `test/features/reporting/components/ReportDrilldownList.test.ts`

**Interfaces:**
- Consumes: `REPORT_UNAVAILABLE_DISPLAY` from `ReportUnavailableDisplay.ts`.
- Produces: `—` for unavailable values in Workload, SLA Risk, Drill-down, and Customer/Project, across tables and mobile cards.

- [ ] **Step 1: Write failing component assertions**

```ts
expect(JSON.stringify(renderer.toJSON())).toContain("—");
expect(JSON.stringify(renderer.toJSON())).not.toContain("N/A");
```

For Workload retain the count assertion:

```ts
expect(JSON.stringify(renderer.toJSON())).toContain("0");
```

- [ ] **Step 2: Run component tests to verify they fail**

Run:

```powershell
npx jest --config jest.config.js --runInBand --forceExit test/features/reporting/components/ReportWorkloadReport.test.ts test/features/reporting/components/ReportSlaRiskWidget.test.ts test/features/reporting/components/ReportDrilldownList.test.ts test/features/reporting/components/ReportCustomerProjectReport.test.ts
```

Expected: FAIL because components still render `N/A`.

- [ ] **Step 3: Replace only unavailable display branches**

```ts
const count = (value: IReportWorkloadRow["overdue"]): string => value.kind === "count"
  ? String(value.value)
  : REPORT_UNAVAILABLE_DISPLAY;
```

Apply the same helper to missing SLA deadline/remaining minutes, missing Drill-down status, and Customer/Project missing labels, dimensions, and durations. Do not change branches that render valid strings, valid counts, or valid minute values.

- [ ] **Step 4: Run component tests to verify they pass**

Run:

```powershell
npx jest --config jest.config.js --runInBand --forceExit test/features/reporting/components/ReportWorkloadReport.test.ts test/features/reporting/components/ReportSlaRiskWidget.test.ts test/features/reporting/components/ReportDrilldownList.test.ts test/features/reporting/components/ReportCustomerProjectReport.test.ts
```

Expected: PASS, including existing mobile/tablet rendering checks.

### Task 3: Verify scope and regression safety

**Files:**
- Verify: `src/features/reporting/components/phase2/**/*.tsx`
- Verify: `test/features/reporting/components/**/*.test.ts`

**Interfaces:**
- Consumes: completed UI helper and component changes.
- Produces: evidence that REP UI has no `N/A` literal and data/export semantics remain unchanged.

- [ ] **Step 1: Confirm no REP UI source literal remains**

Run:

```powershell
rg -n '"N/A"' src/features/reporting/components
```

Expected: no matches.

- [ ] **Step 2: Run REP component regression suite**

Run:

```powershell
npx jest --config jest.config.js --runInBand --forceExit test/features/reporting/components
```

Expected: PASS.

- [ ] **Step 3: Build the SPFx package**

Run:

```powershell
npm run build
```

Expected: successful TypeScript compilation and package build.

## Self-review

- Spec coverage: Task 1 keeps the helper local to REP; Task 2 covers all four discovered UI rendering locations; Task 3 confirms no UI literal remains and verifies responsive component regressions.
- Placeholder scan: no undecided behavior or deferred implementation remains.
- Type consistency: all consumers import the same string constant and retain their existing return types.
