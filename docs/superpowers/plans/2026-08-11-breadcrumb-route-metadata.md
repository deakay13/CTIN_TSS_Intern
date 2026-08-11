# Breadcrumb Route Metadata Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render every breadcrumb module and action with the authoritative label and icon from registered route metadata.

**Architecture:** The SPFx composition root injects the full route catalog through `Layout` into `Breadcrumbs`. The breadcrumb component matches registered route patterns against successive concrete pathname prefixes and renders the resulting hierarchy.

**Tech Stack:** SPFx 1.20, React 17, React Router, TypeScript 4.7, Fluent UI v8, Jest, react-test-renderer.

## Global Constraints

- Preserve route keys, paths, URL parameters, deep links, authorization, and navigation behavior.
- Keep `src/core` read-only and add no dependency.
- Preserve the existing SCSS and mobile `<= 768px` behavior.
- Do not stage, commit, push, merge, or edit `.gitignore`.

---

### Task 1: Route-backed breadcrumb behavior

**Files:**
- Create: `test/features/layout/breadcrumbs/Breadcrumbs.test.ts`
- Modify: `src/features/layout/breadcrumbs/Breadcrumbs.tsx`

**Interfaces:**
- Consumes: `routes: readonly IRouteMeta[]`, the current router location, and optional `location.state.breadcrumbLabel`.
- Produces: breadcrumb links/current item whose labels and Fluent UI icon names come from matching route metadata.

- [ ] **Step 1: Write failing tests**

Cover `/assets`, `/tickets/new`, and `/tickets/123` using literal expected labels and icon names.

- [ ] **Step 2: Verify RED**

Run `npx jest --config jest.config.js --runInBand test/features/layout/breadcrumbs/Breadcrumbs.test.ts` and confirm the old component cannot consume route metadata or renders the generic fallback.

- [ ] **Step 3: Implement the minimal resolver and rendering change**

Match every successive pathname prefix with `matchPath({ path: route.path, end: true }, prefix)`, deduplicate matched routes, use route label/icon, and apply `breadcrumbLabel` only to the final item.

- [ ] **Step 4: Verify GREEN**

Run the focused Jest command and confirm all breadcrumb cases pass.

### Task 2: Inject the route catalog

**Files:**
- Modify: `src/features/layout/layout.tsx`
- Modify: `src/webparts/tss/Tss.tsx`

**Interfaces:**
- `LayoutProps` gains `routes: readonly IRouteMeta[]`.
- `Breadcrumbs` receives the same catalog through its `routes` prop.

- [ ] **Step 1: Extend the failing integration expectation**

Compile the call sites against the required `routes` prop as part of the focused test/build boundary.

- [ ] **Step 2: Pass the catalog through composition**

Derive the route metadata array from `routeElements` once per render and pass it to every `Layout`, then to `Breadcrumbs`.

- [ ] **Step 3: Verify routing and build**

Run the focused test, applicable routing tests, and `npm run build`.

### Task 3: Final audit

**Files:**
- Review all files above without expanding scope.

- [ ] **Step 1: Run guardrails and diff checks**

Run the TSS inspector with the five task paths, `git diff --check`, and `git status --short`.

- [ ] **Step 2: Report visual QA accurately**

Smoke-test desktop, tablet, and mobile in Workbench when available; otherwise report the exact visual risk.
