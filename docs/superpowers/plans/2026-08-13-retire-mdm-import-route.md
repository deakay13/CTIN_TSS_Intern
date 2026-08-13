# Retire MDM Import Route Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the unused `/import-reconciliation` screen from the MDM route registry, composition, and navigation while preserving the underlying `supportImport` feature.

**Architecture:** Keep `src/features/supportImport` and runtime import services intact. Remove only the MDM route key/metadata in the authorized core route module, the MDM page registration in the webpart composition, and the feature-local navigation mapping. The existing route-composition contract will then expose only Customer, Project, and Device pages for MDM.

**Tech Stack:** TypeScript 4.7, React 17, SPFx route metadata, Jest 29, Gulp/SPFx production build.

---

### Task 1: Lock the retired-route behavior in tests

**Files:**
- Modify: `test/webparts/tss/routing/routes.test.ts`
- Modify: `test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx`
- Modify: `test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts`

- [x] **Step 1: Update route-registry expectations**

In `test/webparts/tss/routing/routes.test.ts`, remove `"importReconciliation"` from both expected route arrays. The MDM module expectation becomes:

```ts
["mdm", ["supportProjects", "assets", "supportCategories"]],
```

The navigable route expectation must end with `"admHub"` and must no longer contain `"importReconciliation"`.

- [x] **Step 2: Update MDM composition expectations**

In `test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx`, remove the `@features/supportImport` mock, remove `MDM_IMPORT_EXECUTE` from the mocked action map, remove the three import runtime fields from the test runtime fixture, and replace the page assertions with:

```ts
expect(pages.importReconciliation).toBeUndefined();

const gates = [
  pages.supportCategories,
  pages.supportProjects,
  pages.assets,
] as React.ReactElement[];
```

Keep the existing three action assertions and shell assertions unchanged for the remaining pages.

- [x] **Step 3: Update MDM navigation expectations**

In `test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts`, replace the test that grants `MDM_IMPORT_EXECUTE` with:

```ts
it("does not expose the retired Import route", () => {
  const items = buildMdmNavigationItems(
    "/import-reconciliation",
    accessFor([MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW]),
  );

  expect(items.map((item) => item.key)).toEqual(["supportCategories"]);
  expect(items.some((item) => item.path === "/import-reconciliation")).toBe(false);
});
```

- [x] **Step 4: Run the focused tests and verify they fail for the old implementation**

Run:

```text
npm test -- --runInBand --silent test/webparts/tss/routing/routes.test.ts test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts
```

Expected: FAIL because the current route registry, composition, and navigation still contain `importReconciliation`.

### Task 2: Remove the route and page composition

**Files:**
- Modify: `src/core/config/tssRoutes/modules/mdmRoutes.ts`
- Modify: `src/webparts/tss/composition/modules/mdmModule.tsx`
- Modify: `src/features/supportCatalog/viewmodels/useMdmNavigationVM.ts`

- [x] **Step 1: Remove the route metadata**

In `src/core/config/tssRoutes/modules/mdmRoutes.ts`, change the route key union to:

```ts
export type MdmRouteKey =
  | "supportProjects"
  | "assets"
  | "supportCategories";
```

Remove the `importReconciliation` route object from `MDM_ROUTE_MODULE.routes`.

- [x] **Step 2: Remove the MDM page registration**

In `src/webparts/tss/composition/modules/mdmModule.tsx`:

1. Delete `import { SupportImportPage } from "@features/supportImport";`.
2. Delete the entire `importReconciliation` property from the returned `pages` object, including its `MdmRouteGate`, `MdmPageShell`, and `SupportImportPage` JSX.
3. Remove `runtime.mdm.importSchemas`, `runtime.mdm.importSources`, and `runtime.mdm.supportImportDataSource` from the `React.useMemo` dependency array.

The remaining `pages` object must contain exactly `supportProjects`, `assets`, and `supportCategories`.

- [x] **Step 3: Remove the retired navigation mapping**

In `src/features/supportCatalog/viewmodels/useMdmNavigationVM.ts`, remove these entries:

```ts
importReconciliation: MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE,
importReconciliation: "Nhập & đối soát",
```

The `ACTION_BY_ROUTE` and `LOCAL_LABEL_BY_ROUTE` records must contain only `supportCategories`, `supportProjects`, and `assets`.

- [x] **Step 4: Run the focused tests and verify they pass**

Run the command from Task 1 Step 4. Expected: PASS with the retired route absent from registry, page composition, and navigation.

### Task 3: Verify no active registration remains and build the application

**Files:**
- No additional source files.

- [x] **Step 1: Search the active route surface**

Run:

```text
rg -n --glob '!node_modules/**' "importReconciliation|/import-reconciliation|SupportImportPage" src/core/config/tssRoutes src/webparts/tss/composition src/features/supportCatalog test/webparts/tss/routing test/webparts/tss/composition test/features/supportCatalog/viewmodels
```

Expected: no matches in the active MDM route, composition, or navigation scope. Matches in `supportImport` runtime/feature files and historical docs are allowed because those are explicitly out of scope.

- [x] **Step 2: Run the MDM regression suite**

Run:

```text
npm test -- --runInBand --silent test/webparts/tss/routing/routes.test.ts test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts test/features/supportCatalog/navigation/mdmNavigation.test.tsx test/features/supportCatalog/ui/MdmNavigationUi.test.tsx
```

Expected: all selected suites pass.

- [x] **Step 3: Run TypeScript validation**

Run:

```text
npx tsc --noEmit --pretty false
```

Expected: exit code 0 with no TypeScript diagnostics.

Result: the command ran but is blocked by pre-existing errors in 
`src/features/intakeRequest/viewmodels/useIntakeEmailReplyVM.ts` and 
`src/features/tickets/pages/detailPage/DetailPage.tsx`, outside this route-retirement scope.

- [x] **Step 4: Run the SPFx production build**

Run:

```text
npm run build
```

Expected: `gulp clean`, `gulp bundle --ship`, and `gulp package-solution --ship` complete successfully and refresh `sharepoint/solution/tss.sppkg`.

Result: bundle stopped at the same pre-existing TypeScript errors, so the package step did not run.

- [x] **Step 5: Leave the worktree unstaged**

Run:

```text
git diff --check
git status --short
```

Expected: no whitespace errors; only intended route/test/plan/spec changes plus pre-existing user files remain unstaged. Do not run `git add`, `git commit`, or `git push`.
