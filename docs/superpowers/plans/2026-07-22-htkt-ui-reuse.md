# HTKT UI Reuse Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace duplicated HTKT page chrome and async-state rendering with typed shared UI primitives while keeping domain UI modules small.

**Architecture:** `@core/ui/page` contains presentational, data-source-free primitives. Ticket, catalog, on-call and import pages compose these primitives with viewmodel props only. Shared primitives never import feature modules, repositories, environment configuration or route metadata.

**Tech Stack:** React 17, TypeScript 4.7, Fluent UI 8, SCSS modules, Jest 29.

## Global Constraints

- Do not put SharePoint, environment, routing or business logic in shared UI primitives.
- Do not merge domain-specific Ticket Timeline, Ticket Queue and Import Preview into one component.
- Every reusable component receives typed props and owns a small SCSS module.
- Use test-first implementation and retain accessible headings and state messages.

---

### Task 1: Create shared page and asynchronous-state primitives

**Files:**
- Create: `src/core/ui/page/PageLayout.tsx`
- Create: `src/core/ui/page/PageLayout.module.scss`
- Create: `src/core/ui/page/PageLayout.module.scss.ts`
- Create: `src/core/ui/page/PageState.tsx`
- Create: `src/core/ui/page/PageState.module.scss`
- Create: `src/core/ui/page/PageState.module.scss.ts`
- Modify: `src/core/ui/index.ts`
- Create: `test/core/ui/page/PageState.test.tsx`

**Produces:** `PageLayout({ title, description?, actions?, children })` and `PageState({ kind, message, action? })`, where `kind` is `loading | empty | error`.

- [ ] Write a failing test that renders all three `PageState` kinds and expects the supplied message plus an optional action.
- [ ] Run `env -u NODE_EXTRA_CA_CERTS npx --yes node@18 node_modules/jest/bin/jest.js --config jest.config.js --runInBand test/core/ui/page/PageState.test.tsx`; expect module-not-found failure.
- [ ] Implement `PageState` with typed props and semantic `role=status` for loading/empty and `role=alert` for error.
- [ ] Implement `PageLayout` with one `h1`, optional description and action slot; add only local layout SCSS.
- [ ] Export both primitives through `src/core/ui/index.ts`.
- [ ] Run the focused test; expect PASS.
- [ ] Commit `refactor: add shared HTKT page primitives`.

### Task 2: Migrate ticket and HTKT static pages

**Files:**
- Modify: `src/features/tickets/components/TicketQueue/TicketQueue.tsx`
- Modify: `src/features/tickets/components/Tickets/Tickets.tsx`
- Modify: `src/features/tickets/pages/detailPage/DetailPage.tsx`
- Modify: `src/features/onCall/pages/OnCallPage.tsx`
- Modify: `src/features/supportCatalog/pages/SupportProjectsPage.tsx`
- Modify: `src/features/supportCatalog/pages/AssetsPage.tsx`
- Modify: `src/features/supportCatalog/pages/SlaPoliciesPage.tsx`
- Modify: `src/features/supportImport/pages/SupportImportPage.tsx`
- Modify: `src/core/helper/pageFactory.tsx`
- Modify: `test/features/tickets/components/TicketQueue.test.tsx`

**Consumes:** `PageLayout` and `PageState` from `@core/ui`.

**Produces:** Each HTKT page renders consistent heading/state UI without duplicated loading, error, empty or shell markup.

- [ ] Add a failing Ticket Queue test that expects loading, error and empty paths to render through shared state semantics.
- [ ] Run the focused test; expect current markup assertion failure.
- [ ] Replace inline Ticket Queue status paragraphs with `PageState`; retain queue row and ticket-open callback behavior.
- [ ] Wrap Ticket, detail, on-call, catalog and import page content in `PageLayout`; remove only duplicated title/description section markup.
- [ ] Replace `OperationalShellPage` in page factory with `PageLayout`, keeping the deny-by-default datasource boundary unchanged.
- [ ] Run ticket component/viewmodel focused tests; expect PASS.
- [ ] Commit `refactor: compose HTKT pages from shared primitives`.

### Task 3: Verify reuse boundaries and styling

**Files:**
- Modify only the SCSS modules touched by Task 2 if obsolete selectors remain.
- Test: `test/core/ui/page/PageState.test.tsx`, `test/features/tickets/components/TicketQueue.test.tsx`, `test/features/tickets/viewmodels/useTicketListVM.test.ts`

- [ ] Run `rg -n 'Đang tải yêu cầu hỗ trợ|OperationalShellPage|<section aria-labelledby=.*page-title' src/features/tickets src/features/onCall src/features/supportCatalog src/features/supportImport src/core/helper/pageFactory.tsx` and remove duplicated state/shell rendering that is now represented by the primitives.
- [ ] Run focused Jest tests and `env -u NODE_EXTRA_CA_CERTS npx --yes node@18 node_modules/typescript/bin/tsc --noEmit --pretty false`; expect PASS.
- [ ] Run `git diff --check`; expect no output.
- [ ] Commit `test: verify reusable HTKT UI boundaries` when changes remain.
