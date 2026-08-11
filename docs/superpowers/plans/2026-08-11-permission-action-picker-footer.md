# Permission Action Picker Footer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an explicit, fixed Apply/Cancel footer to the permission action picker without creating a second persistence path.

**Architecture:** Extract the picker into a component that owns a local selection draft. `PermissionCatalogModal` passes the current form value and accepts the draft only through `onApply`; repository persistence remains in `handleSaveSet`.

**Tech Stack:** React 17, TypeScript 4.7, Fluent UI v8, existing core SidePanel, Jest 29, react-test-renderer.

## Global Constraints

- Do not change permission codes, authorization decisions, SharePoint payloads, repositories, dependencies, lockfiles, `.gitignore`, or build tooling.
- Keep `src/core` read-only.
- Preserve all existing staged and unstaged worktree changes.
- Do not stage or commit changes.

---

### Task 1: Add action-picker behavior tests

**Files:**
- Create: `test/features/supportAccess/ui/PermissionActionPickerPanel.test.ts`

**Interfaces:**
- Consumes: `PermissionActionPickerPanel` props `isOpen`, `actionsByCategory`, `categories`, `value`, `onApply`, and `onDismiss`.
- Produces: regression coverage for explicit apply and safe cancellation.

- [ ] Write a test that toggles an action and expects `Áp dụng lựa chọn` to publish the unique draft.
- [ ] Write a test that toggles an action and expects `Hủy thay đổi` to dismiss without publishing.
- [ ] Run the focused test and verify RED because the focused picker component does not exist.

### Task 2: Extract and integrate the picker

**Files:**
- Create: `src/features/supportAccess/ui/components/PermissionActionPickerPanel.tsx`
- Modify: `src/features/supportAccess/ui/components/PermissionCatalogModal.tsx`

**Interfaces:**
- `PermissionActionPickerPanel` receives the current value and returns a new `string[]` only through `onApply`.
- `PermissionCatalogModal` keeps `handleSaveSet` as the sole repository mutation path.

- [ ] Implement a local draft synchronized when the panel opens.
- [ ] Move grouped action checkboxes, select-all behavior, and empty state into the focused component.
- [ ] Add the fixed `Hủy thay đổi` and `Áp dụng lựa chọn` footer.
- [ ] Make dismiss actions discard the local draft and Apply update the parent form then close.
- [ ] Remove obsolete picker toggle handlers from the modal.
- [ ] Run the focused tests and verify GREEN.

### Task 3: Verify and hand off

**Files:**
- Review all new task files and the existing generated/build outputs without modifying unrelated work.

**Interfaces:**
- Produces fresh test, build, audit, and optional visual evidence.

- [ ] Run focused support-access UI and repository tests.
- [ ] Run `npm run build`.
- [ ] Run the CTIN-TSS inspector, `git diff --check`, and `git status --short`.
- [ ] Smoke test desktop, tablet, and mobile in Workbench if a browser is available; otherwise report the exact remaining visual risk.
- [ ] Hand off without staging, committing, pushing, or altering prior worktree changes.

