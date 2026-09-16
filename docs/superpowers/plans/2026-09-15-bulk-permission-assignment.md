# Bulk Permission Assignment Implementation Plan

> **For agentic workers:** Implement this plan directly as one bounded task. Do not delegate onward and do not perform Git state-changing operations.

**Goal:** Allow an administrator to select multiple users and assign one permission set and data scope to each user in a single confirmed operation.

**Architecture:** The dialog owns selection and confirmation UI only. `AdmHubPage` delegates the create branch to a bulk operation on `PermissionAssignmentViewModel`; the ViewModel processes users sequentially, reuses the existing duplicate/reactivation behavior, continues after individual failures, and returns an aggregate result. Edit mode remains a single-principal operation.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, Jest with react-test-renderer.

**Spec:** User-approved design in the current task: independent assignment rows, active duplicates skipped, inactive duplicates reactivated, other users continue after an individual failure, and a completion summary is shown.

## Global Constraints

- Preserve `Page/Component → ViewModel → Service → Repository`; no SharePoint logic in the component.
- Preserve the existing duplicate-protection changes already present in the worktree.
- Use Vietnamese-only UI labels and the existing light operational visual language.
- Bulk grants require an explicit confirmation and visible submit progress.
- Do not add dependencies, edit `src/core/**`, or modify unrelated worktree changes.
- Do not stage, commit, push, merge, rebase, or edit `.gitignore`.

---

### Task 1: Bulk assignment result and ViewModel orchestration

**Files:**
- Modify: `src/features/supportAccess/ui/viewmodels/PermissionAssignmentViewModel.ts`
- Modify: `test/features/supportAccess/ui/PermissionAssignmentViewModel.test.ts`

**Interfaces:**
- Produce `createAssignments(...)` returning counts and per-principal failures.
- Reuse the single-assignment duplicate policy without bypassing authorization or validation.

- [x] Add failing tests for mixed success/duplicate/failure, continuation after failure, and empty input.
- [x] Implement sequential bulk orchestration with one loading lifecycle and deterministic aggregate counts.
- [x] Keep `createAssignment(...)` behavior and double-submit protection compatible with existing callers/tests.
- [x] Run the focused ViewModel test file.

### Task 2: Multi-user selection and confirmation dialog

**Files:**
- Modify: `src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx`
- Modify: `test/features/supportAccess/ui/CreateAssignmentDialog.test.ts`

**Interfaces:**
- Create mode submits normalized `principalKeys: string[]`; edit mode submits exactly one principal.
- `CreateAssignmentResult` carries a success summary for bulk create while retaining validation errors.

- [x] Add failing tests for selecting/removing multiple users, deduplicating normalized emails, dynamic submit count, confirmation, and keeping the dialog open for a total failure.
- [x] Implement accessible multi-selection using existing Fluent UI v8 controls or established picker patterns.
- [x] Show the selected count and require confirmation before the consequential bulk grant.
- [x] Display aggregate completion feedback; close only after at least one assignment succeeds/reactivates.
- [x] Keep edit mode single-user and preserve data-scope validation.

### Task 3: Page integration and verification

**Files:**
- Modify: `src/features/supportOrganization/pages/AdmHubPage.tsx`
- Modify when needed: `test/features/supportOrganization/pages/AdmHubPage.test.ts`

**Interfaces:**
- The create branch calls the ViewModel bulk operation once and refreshes once.
- Support-team and edit paths retain their existing single-principal behavior.

- [x] Add or update integration tests for the bulk result mapping and single refresh.
- [x] Wire create mode to `createAssignments(...)` and return the Vietnamese aggregate summary.
- [x] Run focused dialog, ViewModel, and page tests.
- [x] Run all `test/features/supportAccess` tests and `npx tsc --noEmit`.
- [ ] Inspect the final scoped diff for correctness, RBAC safety, performance, and responsive behavior at mobile, tablet, and desktop breakpoints. Source and tests were reviewed; live breakpoint rendering remains unavailable because the open SharePoint workbench tabs host a different web part.
