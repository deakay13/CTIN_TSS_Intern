# Report Filter Panel Responsive Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the REP filter panel readable at its real container width and prevent repeated filter selections.

**Architecture:** Keep shared `src/core` controls unchanged. Add reporting-local normalization in `ReportFilterPanel` and reporting-local adaptive/overflow styles in `ReportDashboardPage.module.scss`.

**Tech Stack:** React 17, TypeScript 4.7, Fluent UI v8, SCSS modules, Jest 29, react-test-renderer.

## Global Constraints

- Preserve REP permissions, data scope, query, export, saved-view, Apply, and Reset behavior.
- Do not edit `src/core`, dependencies, lockfiles, build tooling, generated environment files, or `.gitignore`.
- Preserve existing worktree changes in `ReportRebuildAction.tsx` and its test.
- Do not stage or commit changes.

---

### Task 1: Add regression coverage

**Files:**
- Create: `test/features/reporting/components/ReportDimensionDropdown.test.ts`

**Interfaces:**
- Consumes: the real `ReportDimensionDropdown` and `MultiSelectDropdown` boundary.
- Produces: regression checks for unique selected keys and unique change publication.

- [ ] Add a focused component test that renders `ReportDimensionDropdown` with duplicate selected keys and expects the `MultiSelectDropdown` value to contain each key once.
- [ ] In the same test, invoke the dropdown change callback with repeated keys and expect the reporting callback to receive unique keys in first-seen order.
- [ ] Run only the new component test and verify it fails for the missing behavior.

### Task 2: Implement the reporting-local fix

**Files:**
- Modify: `src/features/reporting/components/ReportFilterPanel.tsx`
- Modify: `src/features/reporting/pages/ReportDashboardPage.module.scss`

**Interfaces:**
- Consumes: existing `IReportDimensionDropdownProps`, `MultiSelectDropdown`, and `styles.filterGrid`.
- Produces: unique selected-key arrays and an adaptive filter grid without changing public props.

- [ ] Add a small order-preserving selected-key normalizer in `ReportFilterPanel.tsx`.
- [ ] Use it for controlled dropdown values, dropdown changes, and active chips.
- [ ] Replace the desktop four-column rule with an auto-fitting 220px minimum grid.
- [ ] Add reporting-local overflow/ellipsis and minimum-control-height rules under `.filterGroup`.
- [ ] Preserve the existing tablet and mobile checkpoint behavior.
- [ ] Run the focused component test and verify it passes; verify CSS behavior in the Task 3 visual smoke test rather than asserting stylesheet source text.

### Task 3: Verify and hand off

**Files:**
- Review only all files changed by Tasks 1 and 2.

**Interfaces:**
- Consumes: repository scripts and package scripts.
- Produces: fresh test, build, diff, and visual evidence.

- [ ] Run the adjacent reporting component and responsive tests.
- [ ] Run `npm run build`.
- [ ] Run the CTIN-TSS change inspector, `git diff --check`, and `git status --short`.
- [ ] Smoke test normal desktop, large/fullscreen desktop, tablet, and mobile in Workbench if available; otherwise report the exact visual risk.
- [ ] Confirm unrelated worktree changes remain untouched and hand off without staging or committing.
