# REP Deferred Reports Scroll Load Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automatically load Customer/Project and SLA Timeline reports as their sections approach the viewport.

**Architecture:** Keep deferred state in existing ViewModels. Add a small top-level observer hook in `ReportPhase2Panel.tsx`, attach it to each section, and call the existing `load()` functions exactly once per idle state.

**Tech Stack:** React 17, TypeScript 4.7, Fluent UI v8, Jest.

---

### Task 1: Cover viewport-triggered loading

**Files:**
- Test: `test/features/reporting/components/ReportPhase2Panel.test.ts`

- [ ] Add a mock `IntersectionObserver` that captures the observed element and callback.
- [ ] Render the panel with both deferred reports idle, trigger an intersecting entry for each section, and assert the corresponding service `load` is called once.
- [ ] Render a non-idle state and assert no additional automatic load starts.
- [ ] Run the focused panel test and confirm the new assertions fail before implementation.

### Task 2: Add one-time viewport loading

**Files:**
- Modify: `src/features/reporting/components/phase2/ReportPhase2Panel.tsx`
- Test: `test/features/reporting/components/ReportPhase2Panel.test.ts`

- [ ] Add a top-level `useDeferredReportOnVisible` hook that observes a supplied section ref only while its state is `idle`.
- [ ] Configure `rootMargin: "0px 0px 200px 0px"`, disconnect after the first intersecting entry, and call the existing load function.
- [ ] Attach the hook/ref to Customer/Project and SLA Timeline regions without changing the manual button or report state rendering.
- [ ] Run the focused panel and component tests; leave worktree changes unstaged.
