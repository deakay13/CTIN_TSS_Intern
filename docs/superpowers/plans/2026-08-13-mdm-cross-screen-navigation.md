# MDM Cross-Screen Navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add permission-aware MDM section navigation and URL-driven Customer → Project → Device drill-down while preserving the current routes, CRUD flows, SharePoint contracts, and RMA behavior.

**Architecture:** Keep all current MDM routes and wrap their protected content in a feature-local `MdmPageShell`. Pure navigation helpers own URL parsing/building, ViewModels own permission and filtering decisions, and presentational components render only injected destinations, context feedback, and links. Context filters are applied to the already authorized in-memory records and never expand RBAC/Data Scope.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, React Router 6.22, Fluent UI v8, SCSS Modules, Jest, ts-jest, react-test-renderer

**Design spec:** `docs/superpowers/specs/2026-08-13-mdm-cross-screen-navigation-design.md`

---

## Scope Check

This is one cohesive feature: navigation contracts, a shared MDM shell, and contextual filters for three related catalog screens. The tasks below are ordered so each layer is independently testable before a page consumes it. No route migration, global sidebar redesign, SharePoint schema change, or new replacement-history page belongs in this plan.

## File Map

### Create

- `src/features/supportCatalog/navigation/mdmNavigation.ts` — pure route/query contracts and shared context-filter types.
- `src/features/supportCatalog/viewmodels/useMdmContextQuery.ts` — React Router adapter for reading and clearing MDM-owned parameters.
- `src/features/supportCatalog/viewmodels/useMdmNavigationVM.ts` — permission-aware section-navigation items and record-link destination flags.
- `src/features/supportCatalog/ui/MdmPageShell.tsx` — shared shell and semantic section navigation.
- `src/features/supportCatalog/ui/MdmContextFilter.tsx` — active/invalid context feedback with clear action.
- `src/features/supportCatalog/ui/MdmRecordLink.tsx` — accessible record link with a plain-text fallback.
- `src/features/supportCatalog/ui/MdmNavigation.module.scss` — shared navigation, link, focus, context, and responsive styles.
- `src/features/supportCatalog/helpers/projectCustomerResolver.ts` — one canonical Project-to-Customer resolver.
- `test/features/supportCatalog/navigation/mdmNavigation.test.tsx` — URL contract and router-adapter tests.
- `test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts` — permission, label, ordering, and active-route tests.
- `test/features/supportCatalog/viewmodels/MdmContextFilters.test.ts` — Customer, Project, Device contextual-filter tests.
- `test/features/supportCatalog/ui/MdmNavigationUi.test.tsx` — semantic navigation, record-link, and context-feedback tests.
- `test/features/supportCatalog/ui/MdmNavigation.responsive.test.ts` — mobile/tablet/desktop stylesheet contract.
- `test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx` — page-level link, permission, URL, clear, and empty-state integration.

### Modify

- `src/features/supportCatalog/index.ts` — export only the shell required by composition.
- `src/webparts/tss/composition/modules/mdmModule.tsx:61-136` — place all four protected pages inside `MdmPageShell`.
- `src/features/supportCatalog/viewmodels/useCategoryList.ts:1-43` — apply exact `customerCode` context.
- `src/features/supportCatalog/components/CategoryManager/CategoryTable.tsx:7-72` — link Customer code and accept contextual empty copy.
- `src/features/supportCatalog/pages/SupportCategoriesPage.tsx:23-205` — read URL context, gate outbound links, render feedback, reset pagination.
- `src/features/supportCatalog/viewmodels/useProjectList.ts:1-78` — apply resolved Customer code and Project ID context.
- `src/features/supportCatalog/components/ProjectManager/ProjectTable.tsx:7-88` — link Project code and resolved Customer.
- `src/features/supportCatalog/pages/SupportProjectsPage.tsx:25-225` — wire context, permissions, resolver, feedback, pagination dependencies.
- `src/features/supportCatalog/viewmodels/useAssetList.ts:1-105` — replace unused `selectedProject` state with explicit Project context filtering.
- `src/features/supportCatalog/components/AssetManager/AssetTable.tsx:26-134` — link Project code and accept contextual empty copy.
- `src/features/supportCatalog/components/AssetCatalogManager.tsx:29-248` — consume Device context and render feedback in managed mode.
- `src/features/supportCatalog/pages/AssetsPage.tsx:18-475` — consume Device context in read-only and managed modes.
- `test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx:1-95` — preserve exact route gates and assert the shared shell.
- Existing page tests under `test/features/supportCatalog/pages/` — retain current CRUD assertions while accepting the new optional contracts.

### Generated during verification

- `src/features/supportCatalog/ui/MdmNavigation.module.scss.ts` — generated by the SPFx/Gulp Sass pipeline; do not hand-edit the hash values.

## Implementation Prerequisites

- Read and apply `.agents/skills/check-rule/SKILL.md` before the first source edit.
- Run `git status --short` before the first source edit and keep that output as the comparison baseline. Preserve every pre-existing worktree change and keep this work unstaged.
- Do not modify `src/core`, route paths, environment files, SharePoint schema, `package.json`, or the lockfile.
- Use TDD for each task: add the focused failing assertion, observe the expected failure, then add the minimal implementation.

### Task 1: Define URL and Query Contracts

**Files:**
- Create: `src/features/supportCatalog/navigation/mdmNavigation.ts`
- Create: `src/features/supportCatalog/viewmodels/useMdmContextQuery.ts`
- Create: `test/features/supportCatalog/navigation/mdmNavigation.test.tsx`

- [ ] **Step 1: Write failing tests for path creation, parsing, invalid values, preservation, and clearing**

Create `test/features/supportCatalog/navigation/mdmNavigation.test.tsx`:

```tsx
import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter, useLocation } from "react-router-dom";

import {
  buildAssetsByProjectPath,
  buildCustomerPath,
  buildProjectPath,
  buildProjectsByCustomerPath,
  parseMdmContextQuery,
  removeMdmContextParams,
} from "../../../../src/features/supportCatalog/navigation/mdmNavigation";
import { useMdmContextQuery } from "../../../../src/features/supportCatalog/viewmodels/useMdmContextQuery";

describe("MDM navigation URL contracts", () => {
  it("builds encoded Customer and Project drill-down paths from existing routes", () => {
    expect(buildProjectsByCustomerPath(" KH A/B ")).toBe(
      "/support-projects?customerCode=KH+A%2FB",
    );
    expect(buildCustomerPath("KH-001")).toBe(
      "/support-categories?customerCode=KH-001",
    );
    expect(buildAssetsByProjectPath(42)).toBe("/assets?projectId=42");
    expect(buildProjectPath(42)).toBe("/support-projects?projectId=42");
  });

  it("falls back to the target screen instead of creating an invalid link", () => {
    expect(buildProjectsByCustomerPath("   ")).toBe("/support-projects");
    expect(buildCustomerPath("   ")).toBe("/support-categories");
    expect(buildAssetsByProjectPath(0)).toBe("/assets");
    expect(buildProjectPath(-1)).toBe("/support-projects");
  });

  it("parses normalized values and marks malformed owned parameters", () => {
    expect(
      parseMdmContextQuery("?customerCode=%20KH-001%20&projectId=42"),
    ).toEqual({
      customerCode: "KH-001",
      projectId: 42,
      invalidCustomerCode: false,
      invalidProjectId: false,
    });

    expect(
      parseMdmContextQuery("?customerCode=%20&projectId=abc"),
    ).toEqual({
      customerCode: undefined,
      projectId: undefined,
      invalidCustomerCode: true,
      invalidProjectId: true,
    });
  });

  it("removes only requested owned parameters and preserves unrelated keys", () => {
    expect(
      removeMdmContextParams(
        "?customerCode=KH-001&projectId=42&view=compact",
        ["projectId"],
      ),
    ).toBe("?customerCode=KH-001&view=compact");
    expect(
      removeMdmContextParams(
        "?customerCode=KH-001&projectId=42&view=compact",
        ["customerCode", "projectId"],
      ),
    ).toBe("?view=compact");
  });
});

const QueryProbe: React.FC = () => {
  const query = useMdmContextQuery();
  const location = useLocation();

  return (
    <button
      type="button"
      data-search={location.search}
      data-customer={query.customerCode}
      onClick={() => query.clear("customerCode", "projectId")}
    >
      Xóa khách hàng
    </button>
  );
};

describe("useMdmContextQuery", () => {
  it("reads the current query and clears with replace semantics while preserving unknown keys", () => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <MemoryRouter
          initialEntries={[
            "/support-projects?customerCode=KH-001&projectId=42&view=compact",
          ]}
        >
          <QueryProbe />
        </MemoryRouter>,
      );
    });

    const button = renderer.root.findByType("button");
    expect(button.props["data-customer"]).toBe("KH-001");
    expect(button.props["data-search"]).toBe(
      "?customerCode=KH-001&projectId=42&view=compact",
    );

    act(() => {
      button.props.onClick();
    });

    expect(renderer.root.findByType("button").props["data-search"]).toBe(
      "?view=compact",
    );
  });
});
```

- [ ] **Step 2: Run the focused test and confirm the contract is absent**

Run:

```powershell
npm test -- --runInBand test/features/supportCatalog/navigation/mdmNavigation.test.tsx
```

Expected: FAIL because `mdmNavigation.ts` and `useMdmContextQuery.ts` do not exist.

- [ ] **Step 3: Implement the pure route/query contract**

Create `src/features/supportCatalog/navigation/mdmNavigation.ts`:

```ts
import {
  MDM_ROUTE_MODULE,
  type MdmRouteKey,
} from "@core/config/tssRoutes/modules/mdmRoutes";

export const MDM_CONTEXT_PARAMS = {
  customerCode: "customerCode",
  projectId: "projectId",
} as const;

export type MdmContextParam =
  typeof MDM_CONTEXT_PARAMS[keyof typeof MDM_CONTEXT_PARAMS];

export interface IMdmListContextFilter {
  readonly customerCode?: string;
  readonly projectId?: number;
  readonly invalid?: boolean;
}

export interface IParsedMdmContextQuery {
  readonly customerCode?: string;
  readonly projectId?: number;
  readonly invalidCustomerCode: boolean;
  readonly invalidProjectId: boolean;
}

const getRoutePath = (key: MdmRouteKey): string => {
  const route = MDM_ROUTE_MODULE.routes.find((candidate) => candidate.key === key);
  if (!route) throw new Error(`Không tìm thấy route MDM '${key}'.`);
  return route.path;
};

const normalizeCustomerCode = (value: string): string => value.trim();

const normalizeProjectId = (value: number): number | undefined =>
  Number.isInteger(value) && value > 0 && value <= 2147483647
    ? value
    : undefined;

const appendQuery = (
  path: string,
  key: MdmContextParam,
  value: string,
): string => {
  if (!value) return path;
  const params = new URLSearchParams();
  params.set(key, value);
  return `${path}?${params.toString()}`;
};

export const buildProjectsByCustomerPath = (customerCode: string): string =>
  appendQuery(
    getRoutePath("supportProjects"),
    MDM_CONTEXT_PARAMS.customerCode,
    normalizeCustomerCode(customerCode),
  );

export const buildCustomerPath = (customerCode: string): string =>
  appendQuery(
    getRoutePath("supportCategories"),
    MDM_CONTEXT_PARAMS.customerCode,
    normalizeCustomerCode(customerCode),
  );

export const buildAssetsByProjectPath = (projectId: number): string => {
  const normalized = normalizeProjectId(projectId);
  return normalized
    ? appendQuery(
        getRoutePath("assets"),
        MDM_CONTEXT_PARAMS.projectId,
        String(normalized),
      )
    : getRoutePath("assets");
};

export const buildProjectPath = (projectId: number): string => {
  const normalized = normalizeProjectId(projectId);
  return normalized
    ? appendQuery(
        getRoutePath("supportProjects"),
        MDM_CONTEXT_PARAMS.projectId,
        String(normalized),
      )
    : getRoutePath("supportProjects");
};

export const parseMdmContextQuery = (
  search: string,
): IParsedMdmContextQuery => {
  const params = new URLSearchParams(search);
  const hasCustomerCode = params.has(MDM_CONTEXT_PARAMS.customerCode);
  const rawCustomerCode = params.get(MDM_CONTEXT_PARAMS.customerCode) || "";
  const customerCode = normalizeCustomerCode(rawCustomerCode) || undefined;

  const hasProjectId = params.has(MDM_CONTEXT_PARAMS.projectId);
  const rawProjectId = (params.get(MDM_CONTEXT_PARAMS.projectId) || "").trim();
  const numericProjectId = /^[1-9]\d*$/.test(rawProjectId)
    ? Number(rawProjectId)
    : 0;
  const projectId = normalizeProjectId(numericProjectId);

  return {
    customerCode,
    projectId,
    invalidCustomerCode: hasCustomerCode && !customerCode,
    invalidProjectId: hasProjectId && !projectId,
  };
};

export const removeMdmContextParams = (
  search: string,
  ownedParams: readonly MdmContextParam[],
): string => {
  const params = new URLSearchParams(search);
  ownedParams.forEach((param) => params.delete(param));
  const next = params.toString();
  return next ? `?${next}` : "";
};
```

- [ ] **Step 4: Implement the React Router adapter**

Create `src/features/supportCatalog/viewmodels/useMdmContextQuery.ts`:

```ts
import * as React from "react";
import { useLocation, useNavigate } from "react-router-dom";

import {
  type IParsedMdmContextQuery,
  type MdmContextParam,
  parseMdmContextQuery,
  removeMdmContextParams,
} from "../navigation/mdmNavigation";

export interface IMdmContextQueryVM extends IParsedMdmContextQuery {
  clear(
    param: MdmContextParam,
    ...additionalParams: readonly MdmContextParam[]
  ): void;
}

export const useMdmContextQuery = (): IMdmContextQueryVM => {
  const location = useLocation();
  const navigate = useNavigate();
  const parsed = React.useMemo(
    () => parseMdmContextQuery(location.search),
    [location.search],
  );

  const clear = React.useCallback(
    (
      param: MdmContextParam,
      ...additionalParams: readonly MdmContextParam[]
    ): void => {
      navigate(
        {
          pathname: location.pathname,
          search: removeMdmContextParams(location.search, [
            param,
            ...additionalParams,
          ]),
        },
        { replace: true },
      );
    },
    [location.pathname, location.search, navigate],
  );

  return { ...parsed, clear };
};
```

- [ ] **Step 5: Re-run the focused test**

Run:

```powershell
npm test -- --runInBand test/features/supportCatalog/navigation/mdmNavigation.test.tsx
```

Expected: PASS with 5 tests.

- [ ] **Step 6: Verify Task 1 remains feature-scoped**

Run:

```powershell
git status --short
```

Expected: relative to the captured baseline, only the approved spec/plan plus Task 1 files are new or modified. Leave all changes unstaged and do not commit.

### Task 2: Build the Permission-Aware Navigation ViewModel

**Files:**
- Create: `src/features/supportCatalog/viewmodels/useMdmNavigationVM.ts`
- Create: `test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts`

- [ ] **Step 1: Write failing tests for route order, permissions, concise label, and active state**

Create `test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts`:

```ts
import {
  MDM_PERMISSION_ACTION_CODES,
  type MdmPermissionActionCode,
} from "../../../../src/features/supportCatalog/constants";
import type { IMdmAccessSnapshot } from "../../../../src/features/supportCatalog/services/MdmAccessService";
import {
  buildMdmDestinationAccess,
  buildMdmNavigationItems,
} from "../../../../src/features/supportCatalog/viewmodels/useMdmNavigationVM";

const accessFor = (
  allowed: readonly MdmPermissionActionCode[],
): IMdmAccessSnapshot =>
  ({
    can: (action: MdmPermissionActionCode) => allowed.indexOf(action) >= 0,
  } as IMdmAccessSnapshot);

describe("buildMdmNavigationItems", () => {
  it("returns permitted destinations in business order and uses the compact Project label", () => {
    const items = buildMdmNavigationItems(
      "/support-projects",
      accessFor([
        MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW,
        MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
        MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW,
      ]),
    );

    expect(items.map((item) => item.key)).toEqual([
      "supportCategories",
      "supportProjects",
      "assets",
    ]);
    expect(items.map((item) => item.label)).toEqual([
      "Khách hàng",
      "Dự án",
      "Thiết bị",
    ]);
    expect(items.find((item) => item.isActive)?.key).toBe("supportProjects");
  });

  it("includes the globally hidden Import route only with the exact Import action", () => {
    const withoutImport = buildMdmNavigationItems(
      "/support-categories",
      accessFor([MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW]),
    );
    const withImport = buildMdmNavigationItems(
      "/import-reconciliation",
      accessFor([MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE]),
    );

    expect(withoutImport.some((item) => item.key === "importReconciliation")).toBe(false);
    expect(withImport).toEqual([
      expect.objectContaining({
        key: "importReconciliation",
        label: "Nhập & đối soát",
        isActive: true,
      }),
    ]);
  });

  it("exposes exact record-link destination flags without leaking RBAC into pages", () => {
    expect(
      buildMdmDestinationAccess(
        accessFor([
          MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW,
          MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW,
        ]),
      ),
    ).toEqual({
      canViewCustomers: true,
      canViewProjects: false,
      canViewDevices: true,
    });
  });
});
```

- [ ] **Step 2: Run the focused test and confirm the ViewModel is absent**

Run:

```powershell
npm test -- --runInBand test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts
```

Expected: FAIL because `useMdmNavigationVM.ts` does not exist.

- [ ] **Step 3: Implement the pure builder and hook**

Create `src/features/supportCatalog/viewmodels/useMdmNavigationVM.ts`:

```ts
import * as React from "react";
import { useLocation } from "react-router-dom";

import {
  MDM_ROUTE_MODULE,
  type MdmRouteKey,
} from "@core/config/tssRoutes/modules/mdmRoutes";
import {
  MDM_PERMISSION_ACTION_CODES,
  type MdmPermissionActionCode,
} from "../constants";
import type { IMdmAccessSnapshot } from "../services/MdmAccessService";
import { useMdmAccess } from "../ui/MdmAccessContext";

export interface IMdmNavigationItem {
  readonly key: MdmRouteKey;
  readonly path: string;
  readonly label: string;
  readonly icon: string;
  readonly isActive: boolean;
}

export interface IMdmDestinationAccessVM {
  readonly canViewCustomers: boolean;
  readonly canViewProjects: boolean;
  readonly canViewDevices: boolean;
}

const ACTION_BY_ROUTE: Readonly<Record<MdmRouteKey, MdmPermissionActionCode>> = {
  supportCategories: MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW,
  supportProjects: MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
  assets: MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW,
  importReconciliation: MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE,
};

const LOCAL_LABEL_BY_ROUTE: Readonly<Record<MdmRouteKey, string>> = {
  supportCategories: "Khách hàng",
  supportProjects: "Dự án",
  assets: "Thiết bị",
  importReconciliation: "Nhập & đối soát",
};

const normalizePath = (path: string): string =>
  path === "/" ? path : path.replace(/\/+$/, "");

export const buildMdmDestinationAccess = (
  access: IMdmAccessSnapshot,
): IMdmDestinationAccessVM => ({
  canViewCustomers: access.can(
    MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW,
  ),
  canViewProjects: access.can(
    MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
  ),
  canViewDevices: access.can(
    MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW,
  ),
});

export const buildMdmNavigationItems = (
  pathname: string,
  access: IMdmAccessSnapshot,
): readonly IMdmNavigationItem[] =>
  MDM_ROUTE_MODULE.routes
    .filter((route) => access.can(ACTION_BY_ROUTE[route.key]))
    .sort((left, right) => left.navigationOrder - right.navigationOrder)
    .map((route) => ({
      key: route.key,
      path: route.path,
      label: LOCAL_LABEL_BY_ROUTE[route.key],
      icon: route.icon,
      isActive: normalizePath(pathname) === normalizePath(route.path),
    }));

export const useMdmNavigationVM = (): readonly IMdmNavigationItem[] => {
  const location = useLocation();
  const { access } = useMdmAccess();

  return React.useMemo(
    () => buildMdmNavigationItems(location.pathname, access),
    [access, location.pathname],
  );
};

export const useMdmDestinationAccessVM = (): IMdmDestinationAccessVM => {
  const { access } = useMdmAccess();
  return React.useMemo(() => buildMdmDestinationAccess(access), [access]);
};
```

- [ ] **Step 4: Re-run the ViewModel test**

Run:

```powershell
npm test -- --runInBand test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts
```

Expected: PASS with 3 tests.

- [ ] **Step 5: Verify Task 2**

Review the action mapping against `src/features/supportCatalog/constants/index.ts` and the four existing `MdmRouteGate` mappings. Leave changes unstaged and do not commit.

### Task 3: Add Shared MDM Navigation UI and Responsive Contract

**Files:**
- Create: `src/features/supportCatalog/ui/MdmPageShell.tsx`
- Create: `src/features/supportCatalog/ui/MdmContextFilter.tsx`
- Create: `src/features/supportCatalog/ui/MdmRecordLink.tsx`
- Create: `src/features/supportCatalog/ui/MdmNavigation.module.scss`
- Create: `test/features/supportCatalog/ui/MdmNavigationUi.test.tsx`
- Create: `test/features/supportCatalog/ui/MdmNavigation.responsive.test.ts`

- [ ] **Step 1: Write failing semantic UI tests**

Create `test/features/supportCatalog/ui/MdmNavigationUi.test.tsx`:

```tsx
import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Link, MemoryRouter } from "react-router-dom";

import {
  MdmSectionNav,
} from "../../../../src/features/supportCatalog/ui/MdmPageShell";
import { MdmContextFilter } from "../../../../src/features/supportCatalog/ui/MdmContextFilter";
import { MdmRecordLink } from "../../../../src/features/supportCatalog/ui/MdmRecordLink";
import type { IMdmNavigationItem } from "../../../../src/features/supportCatalog/viewmodels/useMdmNavigationVM";

const items: readonly IMdmNavigationItem[] = [
  {
    key: "supportCategories",
    path: "/support-categories",
    label: "Khách hàng",
    icon: "People",
    isActive: false,
  },
  {
    key: "supportProjects",
    path: "/support-projects",
    label: "Dự án",
    icon: "ProjectCollection",
    isActive: true,
  },
];

describe("MDM shared navigation UI", () => {
  it("renders semantic links and marks the active page", () => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <MemoryRouter>
          <MdmSectionNav items={items} />
        </MemoryRouter>,
      );
    });

    expect(renderer.root.findByType("nav").props["aria-label"]).toBe(
      "Điều hướng Quản lý dữ liệu nền",
    );
    const links = renderer.root.findAllByType(Link);
    expect(links.map((link) => link.props.to)).toEqual([
      "/support-categories",
      "/support-projects",
    ]);
    expect(links[1].props["aria-current"]).toBe("page");
  });

  it("renders a real record link when a destination exists and plain text otherwise", () => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <MemoryRouter>
          <div>
            <MdmRecordLink
              to="/assets?projectId=7"
              ariaLabel="Xem thiết bị của dự án PRJ-007"
            >
              PRJ-007
            </MdmRecordLink>
            <MdmRecordLink ariaLabel="Không dùng">PRJ-008</MdmRecordLink>
          </div>
        </MemoryRouter>,
      );
    });

    expect(renderer.root.findAllByType(Link)).toHaveLength(1);
    expect(renderer.root.findByType(Link).props["aria-label"]).toBe(
      "Xem thiết bị của dự án PRJ-007",
    );
    expect(JSON.stringify(renderer.toJSON())).toContain("PRJ-008");
  });

  it("uses a clear label for matches and a view-all label for invalid or empty context", () => {
    const onClear = jest.fn();
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <MdmContextFilter
          message="Đang xem dự án của Khách hàng KH-001"
          hasMatches={true}
          onClear={onClear}
        />,
      );
    });
    expect(renderer.root.findByType("button").children).toContain("Xóa bộ lọc");

    act(() => {
      renderer.update(
        <MdmContextFilter
          message="Liên kết không hợp lệ"
          invalid={true}
          hasMatches={false}
          onClear={onClear}
        />,
      );
    });
    expect(renderer.root.findByType("button").children).toContain("Xem tất cả");
  });
});
```

- [ ] **Step 2: Write the failing responsive stylesheet contract**

Create `test/features/supportCatalog/ui/MdmNavigation.responsive.test.ts`:

```ts
import { readFileSync } from "fs";
import { resolve } from "path";

const stylesheet = readFileSync(
  resolve(
    process.cwd(),
    "src/features/supportCatalog/ui/MdmNavigation.module.scss",
  ),
  "utf8",
);

describe("MDM navigation responsive contract", () => {
  it("declares mobile, tablet, and desktop checkpoints", () => {
    expect(stylesheet).toContain("@media (max-width: 768px)");
    expect(stylesheet).toContain(
      "@media (min-width: 769px) and (max-width: 1024px)",
    );
    expect(stylesheet).toContain("@media (min-width: 1025px)");
  });

  it("confines horizontal overflow and preserves touch/focus/reduced-motion behavior", () => {
    expect(stylesheet).toMatch(/\.navList[\s\S]*overflow-x:\s*auto/);
    expect(stylesheet).toMatch(/\.navLink[\s\S]*min-height:\s*44px/);
    expect(stylesheet).toContain("&:focus-visible");
    expect(stylesheet).toContain("@media (prefers-reduced-motion: reduce)");
  });
});
```

- [ ] **Step 3: Run both UI tests and observe missing components/styles**

Run:

```powershell
npm test -- --runInBand test/features/supportCatalog/ui/MdmNavigationUi.test.tsx test/features/supportCatalog/ui/MdmNavigation.responsive.test.ts
```

Expected: FAIL because the three UI components and stylesheet do not exist.

- [ ] **Step 4: Implement the semantic shell and section navigation**

Create `src/features/supportCatalog/ui/MdmPageShell.tsx`:

```tsx
import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Link } from "react-router-dom";

import {
  type IMdmNavigationItem,
  useMdmNavigationVM,
} from "../viewmodels/useMdmNavigationVM";
import styles from "./MdmNavigation.module.scss";

export interface IMdmSectionNavProps {
  readonly items: readonly IMdmNavigationItem[];
}

export const MdmSectionNav: React.FC<IMdmSectionNavProps> = ({ items }) => {
  const listRef = React.useRef<HTMLDivElement | null>(null);
  const activeRef = React.useRef<HTMLAnchorElement | null>(null);

  React.useEffect(() => {
    const list = listRef.current;
    const active = activeRef.current;
    if (!list || !active) return;

    const listRect = list.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    if (activeRect.left < listRect.left || activeRect.right > listRect.right) {
      active.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [items]);

  return (
    <nav
      className={styles.sectionNav}
      aria-label="Điều hướng Quản lý dữ liệu nền"
    >
      <div ref={listRef} className={styles.navList}>
        {items.map((item) => (
          <Link
            key={item.key}
            ref={item.isActive ? activeRef : undefined}
            to={item.path}
            aria-current={item.isActive ? "page" : undefined}
            className={`${styles.navLink} ${
              item.isActive ? styles.navLinkActive : ""
            }`}
          >
            <Icon aria-hidden="true" iconName={item.icon} />
            <span>{item.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
};

export const MdmPageShell: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const items = useMdmNavigationVM();

  return (
    <div className={styles.shell}>
      {items.length > 0 && <MdmSectionNav items={items} />}
      <div className={styles.content}>{children}</div>
    </div>
  );
};
```

- [ ] **Step 5: Implement context feedback**

Create `src/features/supportCatalog/ui/MdmContextFilter.tsx`:

```tsx
import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import styles from "./MdmNavigation.module.scss";

export interface IMdmContextFilterProps {
  readonly message: string;
  readonly invalid?: boolean;
  readonly hasMatches: boolean;
  readonly onClear: () => void;
}

export const MdmContextFilter: React.FC<IMdmContextFilterProps> = ({
  message,
  invalid = false,
  hasMatches,
  onClear,
}) => (
  <div
    className={`${styles.contextFilter} ${
      invalid ? styles.contextFilterInvalid : ""
    }`}
    role={invalid ? "alert" : "status"}
    aria-live="polite"
  >
    <span className={styles.contextMessage}>
      <Icon
        aria-hidden="true"
        iconName={invalid ? "Warning" : "FilterSolid"}
      />
      <span>{invalid ? "Liên kết bộ lọc không hợp lệ." : message}</span>
    </span>
    <button type="button" className={styles.clearButton} onClick={onClear}>
      {invalid || !hasMatches ? "Xem tất cả" : "Xóa bộ lọc"}
    </button>
  </div>
);
```

- [ ] **Step 6: Implement the accessible record-link primitive**

Create `src/features/supportCatalog/ui/MdmRecordLink.tsx`:

```tsx
import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Link } from "react-router-dom";

import styles from "./MdmNavigation.module.scss";

export interface IMdmRecordLinkProps {
  readonly to?: string;
  readonly ariaLabel: string;
  readonly children: React.ReactNode;
}

export const MdmRecordLink: React.FC<IMdmRecordLinkProps> = ({
  to,
  ariaLabel,
  children,
}) => {
  if (!to) return <span className={styles.recordText}>{children}</span>;

  return (
    <Link
      to={to}
      aria-label={ariaLabel}
      className={styles.recordLink}
      onClick={(event) => event.stopPropagation()}
    >
      <span>{children}</span>
      <Icon aria-hidden="true" iconName="ChevronRightSmall" />
    </Link>
  );
};
```

- [ ] **Step 7: Implement the responsive visual contract**

Create `src/features/supportCatalog/ui/MdmNavigation.module.scss`:

```scss
.shell {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  width: 100%;
}

.content {
  min-width: 0;
  width: 100%;
}

.sectionNav {
  background: var(--color-surface-base, #ffffff);
  border: 1px solid var(--color-neutral-200, #edebe9);
  border-radius: 8px;
  box-sizing: border-box;
  min-width: 0;
  overflow: hidden;
  width: 100%;
}

.navList {
  align-items: stretch;
  display: flex;
  gap: 8px;
  min-width: 0;
  overflow-x: auto;
  padding: 0 8px;
  scrollbar-width: thin;
  -webkit-overflow-scrolling: touch;
}

.navLink {
  align-items: center;
  border-bottom: 3px solid transparent;
  color: var(--color-neutral-600, #605e5c);
  display: inline-flex;
  flex: 0 0 auto;
  gap: 8px;
  justify-content: center;
  min-height: 44px;
  padding: 0 14px;
  position: relative;
  text-decoration: none;
  transition: background-color 150ms ease, border-color 150ms ease,
    color 150ms ease;
  white-space: nowrap;

  &:hover {
    background: var(--color-primary-50, #f3f8fc);
    color: var(--color-primary-700, #005a9e);
  }

  &:focus-visible {
    border-radius: 6px;
    outline: 3px solid rgba(var(--color-primary-600-rgb), 0.28);
    outline-offset: -3px;
  }
}

.navLinkActive {
  background: var(--color-primary-50, #f3f8fc);
  border-bottom-color: var(--color-primary-600, #0078d4);
  color: var(--color-primary-700, #005a9e);
  font-weight: 700;
}

.contextFilter {
  align-items: center;
  background: var(--color-primary-50, #f3f8fc);
  border: 1px solid var(--color-primary-200, #c7e0f4);
  border-radius: 8px;
  color: var(--color-neutral-800, #323130);
  display: flex;
  gap: 12px;
  justify-content: space-between;
  margin-bottom: 16px;
  min-width: 0;
  padding: 8px 12px;
}

.contextFilterInvalid {
  background: #fff4ce;
  border-color: #ffb900;
}

.contextMessage {
  align-items: center;
  display: inline-flex;
  gap: 8px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.clearButton {
  align-items: center;
  background: transparent;
  border: 1px solid currentColor;
  border-radius: 6px;
  color: var(--color-primary-700, #005a9e);
  cursor: pointer;
  display: inline-flex;
  flex: 0 0 auto;
  font: inherit;
  font-weight: 600;
  justify-content: center;
  min-height: 44px;
  padding: 0 12px;

  &:focus-visible {
    outline: 3px solid rgba(var(--color-primary-600-rgb), 0.28);
    outline-offset: 2px;
  }
}

.recordLink,
.recordText {
  align-items: center;
  display: inline-flex;
  font-weight: 600;
  gap: 4px;
}

.recordLink {
  color: var(--color-primary-600, #0078d4);
  min-height: 44px;
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;

  &:hover {
    color: var(--color-primary-700, #005a9e);
  }

  &:focus-visible {
    border-radius: 4px;
    outline: 3px solid rgba(var(--color-primary-600-rgb), 0.28);
    outline-offset: 2px;
  }
}

.recordText {
  color: var(--color-neutral-800, #323130);
}

@media (max-width: 768px) {
  .shell {
    gap: 12px;
  }

  .navList {
    gap: 8px;
  }

  .navLink {
    min-height: 44px;
    padding: 0 12px;
  }

  .contextFilter {
    align-items: stretch;
    flex-direction: column;
  }

  .clearButton {
    width: 100%;
  }
}

@media (min-width: 769px) and (max-width: 1024px) {
  .navList {
    overflow-x: auto;
  }
}

@media (min-width: 1025px) {
  .navList {
    overflow-x: visible;
  }
}

@media (prefers-reduced-motion: reduce) {
  .navLink {
    transition: none;
  }
}
```

- [ ] **Step 8: Re-run semantic and responsive tests**

Run:

```powershell
npm test -- --runInBand test/features/supportCatalog/ui/MdmNavigationUi.test.tsx test/features/supportCatalog/ui/MdmNavigation.responsive.test.ts
```

Expected: PASS with 5 tests.

- [ ] **Step 9: Verify Task 3**

Check that the UI uses semantic navigation and links, keeps a 44 px target, shows focus, uses a non-color active border/font-weight treatment, and contains all three required breakpoint contracts. Leave changes unstaged and do not commit.

### Task 4: Compose the Shared Shell Around Every Protected MDM Page

**Files:**
- Modify: `src/features/supportCatalog/index.ts:1-39`
- Modify: `src/webparts/tss/composition/modules/mdmModule.tsx:8-136`
- Modify: `test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx:8-95`

- [ ] **Step 1: Extend the existing composition test so it expects the shell inside every exact route gate**

In the existing `jest.mock("@features/supportCatalog", ...)`, add:

```tsx
MdmPageShell: ({ children }: { children: React.ReactNode }) => (
  <section data-mdm-shell="true">{children}</section>
),
```

Import the mocked shell and append this assertion to the existing route-mapping test:

```tsx
import { MdmPageShell } from "@features/supportCatalog";

const gates = [
  pages.supportCategories,
  pages.supportProjects,
  pages.assets,
  pages.importReconciliation,
] as React.ReactElement[];

gates.forEach((gate) => {
  expect((gate.props.children as React.ReactElement).type).toBe(MdmPageShell);
});
```

- [ ] **Step 2: Run the route-mapping test and observe the missing shell**

Run:

```powershell
npm test -- --runInBand test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx
```

Expected: FAIL because each gate currently contains the page directly.

- [ ] **Step 3: Export the shell for the composition layer**

Add to `src/features/supportCatalog/index.ts`:

```ts
export { MdmPageShell } from "./ui/MdmPageShell";
```

- [ ] **Step 4: Wrap all four current pages without changing the route gates**

Add `MdmPageShell` to the existing `@features/supportCatalog` import, then make the `pages` entries in `src/webparts/tss/composition/modules/mdmModule.tsx` use this exact nesting:

```tsx
supportProjects: (
  <MdmRouteGate
    action={MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW}
    resourceCode="MDM_PROJECT"
    message="Bạn không có quyền xem danh mục Dự án hỗ trợ."
  >
    <MdmPageShell>
      <SupportProjectsPage catalog={catalog} access={runtime.adm.access} />
    </MdmPageShell>
  </MdmRouteGate>
),
assets: (
  <MdmRouteGate
    action={MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW}
    resourceCode="MDM_DEVICE"
    message="Bạn không có quyền xem danh mục Thiết bị."
  >
    <MdmPageShell>
      <AssetsPage
        catalog={catalog}
        access={runtime.adm.access}
        rmaCases={runtime.platform.operationsRuntime.rmaCases}
        rmaEventsByCaseId={
          runtime.platform.operationsRuntime.rmaEventsByCaseId
        }
        onTransitionRma={runtime.platform.operationsRuntime.transitionRma}
      />
    </MdmPageShell>
  </MdmRouteGate>
),
supportCategories: (
  <MdmRouteGate
    action={MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW}
    resourceCode="MDM_CUSTOMER"
    message="Bạn không có quyền xem danh mục Khách hàng."
  >
    <MdmPageShell>
      <SupportCategoriesPage catalog={catalog} access={runtime.adm.access} />
    </MdmPageShell>
  </MdmRouteGate>
),
importReconciliation: (
  <MdmRouteGate
    action={MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE}
    resourceCode="MDM_IMPORT"
    message="Bạn không có quyền nhập và đối soát dữ liệu."
  >
    <MdmPageShell>
      <SupportImportPage
        schemas={runtime.mdm.importSchemas}
        sources={runtime.mdm.importSources}
        dataSource={runtime.mdm.supportImportDataSource}
      />
    </MdmPageShell>
  </MdmRouteGate>
),
```

- [ ] **Step 5: Re-run the route guard and mapping tests**

Run:

```powershell
npm test -- --runInBand test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx
```

Expected: PASS. The outer element for each route remains `MdmRouteGate`, so loading/error/denied behavior is unchanged.

- [ ] **Step 6: Verify Task 4**

Confirm `src/core/config/tssRoutes/modules/mdmRoutes.ts` and the root registry are untouched. Leave changes unstaged and do not commit.

### Task 5: Implement Customer → Project Drill-Down and Customer Context

**Files:**
- Modify: `src/features/supportCatalog/viewmodels/useCategoryList.ts:1-43`
- Modify: `src/features/supportCatalog/components/CategoryManager/CategoryTable.tsx:7-72`
- Modify: `src/features/supportCatalog/pages/SupportCategoriesPage.tsx:23-205`
- Create/extend: `test/features/supportCatalog/viewmodels/MdmContextFilters.test.ts`
- Create/extend: `test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx`

- [ ] **Step 1: Write the failing Customer context-filter hook test**

Start `test/features/supportCatalog/viewmodels/MdmContextFilters.test.ts` with:

```ts
import { renderHook } from "../../../helpers/renderHook";
import { useCategoryList } from "../../../../src/features/supportCatalog/viewmodels/useCategoryList";

describe("MDM contextual list filters", () => {
  it("filters Customers by exact normalized Customer code and rejects invalid context", async () => {
    const records = [
      { id: 1, code: "KH-001", name: "Khách hàng Một", isActive: true },
      { id: 2, code: "KH-002", name: "Khách hàng Hai", isActive: true },
    ];

    const filtered = await renderHook(
      (props: { invalid: boolean }) =>
        useCategoryList(
          { records },
          { customerCode: " kh-002 ", invalid: props.invalid },
        ),
      { invalid: false },
    );
    expect(filtered.getResult().filteredCategories.map((item) => item.code)).toEqual([
      "KH-002",
    ]);
    expect(filtered.getResult().contextMatchCount).toBe(1);

    await filtered.rerender({ invalid: true });
    expect(filtered.getResult().filteredCategories).toEqual([]);
    expect(filtered.getResult().contextMatchCount).toBe(0);
    filtered.unmount();
  });
});
```

- [ ] **Step 2: Add failing Customer page/link integration coverage**

Create `test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx` with the shared access harness and first Customer tests:

```tsx
import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Link, MemoryRouter, useLocation } from "react-router-dom";

import { MdmAccessProvider } from "../../../../src/features/supportCatalog/ui/MdmAccessContext";
import { SupportCategoriesPage } from "../../../../src/features/supportCatalog/pages/SupportCategoriesPage";
import { MDM_PERMISSION_ACTION_CODES } from "../../../../src/features/supportCatalog/constants";
import type { MdmPermissionActionCode } from "../../../../src/features/supportCatalog/constants";

const categories = [
  { id: 1, code: "KH-001", name: "Khách hàng Một", isActive: true },
  { id: 2, code: "KH-002", name: "Khách hàng Hai", isActive: true },
];

const LocationProbe: React.FC = () => {
  const location = useLocation();
  return <span data-location-search={location.search}>{location.search}</span>;
};

const renderWithAccess = async (
  child: React.ReactElement,
  allowed: readonly MdmPermissionActionCode[],
  entry: string,
): Promise<ReactTestRenderer> => {
  const service = {
    resolve: jest.fn().mockResolvedValue({
      can: (action: MdmPermissionActionCode) => allowed.indexOf(action) >= 0,
      require: jest.fn(),
      hasAnyAccess: allowed.length > 0,
      context: { userEmail: "tester@ctin.vn", m365GroupIds: [], supportTeamKeys: [] },
      evaluations: {},
    }),
  };
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      <MemoryRouter initialEntries={[entry]}>
        <MdmAccessProvider
          service={service as never}
          userEmail="tester@ctin.vn"
        >
          {child}
          <LocationProbe />
        </MdmAccessProvider>
      </MemoryRouter>,
    );
    await Promise.resolve();
    await Promise.resolve();
  });
  return renderer;
};

describe("MDM Customer contextual navigation", () => {
  it("links a Customer code to Projects only with Project view permission", async () => {
    const allowed = await renderWithAccess(
      <SupportCategoriesPage categories={categories} />,
      [MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW],
      "/support-categories",
    );
    expect(
      allowed.root.findAllByType(Link).some(
        (link) => link.props.to === "/support-projects?customerCode=KH-001",
      ),
    ).toBe(true);

    const denied = await renderWithAccess(
      <SupportCategoriesPage categories={categories} />,
      [MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW],
      "/support-categories",
    );
    expect(
      denied.root.findAllByType(Link).some(
        (link) => String(link.props.to).indexOf("/support-projects") === 0,
      ),
    ).toBe(false);
  });

  it("filters from customerCode and clears only that URL parameter", async () => {
    const renderer = await renderWithAccess(
      <SupportCategoriesPage categories={categories} />,
      [MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW],
      "/support-categories?customerCode=KH-002&view=compact",
    );

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("KH-002");
    expect(output).not.toContain("KH-001");

    const clearButton = renderer.root
      .findAllByType("button")
      .find((button) => button.children.indexOf("Xóa bộ lọc") >= 0);
    expect(clearButton).toBeDefined();
    act(() => clearButton!.props.onClick());

    expect(
      renderer.root.findByProps({ "data-location-search": "?view=compact" }),
    ).toBeDefined();
  });
});
```

- [ ] **Step 3: Run the new Customer tests and observe the missing context/link behavior**

Run:

```powershell
npm test -- --runInBand test/features/supportCatalog/viewmodels/MdmContextFilters.test.ts test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx
```

Expected: FAIL because `useCategoryList` has no context argument and Customer codes are spans.

- [ ] **Step 4: Add exact Customer context to `useCategoryList`**

Change the hook signature and predicate in `src/features/supportCatalog/viewmodels/useCategoryList.ts`:

```ts
import type { IMdmListContextFilter } from "../navigation/mdmNavigation";

export const useCategoryList = (
  vm: any,
  context: IMdmListContextFilter = {},
) => {
  const normalizedContextCode = (context.customerCode || "").trim().toLowerCase();

  const contextCategories = React.useMemo(
    () =>
      vm.records.filter(
        (category: ISupportCategory) =>
          !context.invalid &&
          (!normalizedContextCode ||
            category.code.trim().toLowerCase() === normalizedContextCode),
      ),
    [vm.records, context.invalid, normalizedContextCode],
  );

  const filteredCategories = React.useMemo(() => {
    return contextCategories.filter((category: ISupportCategory) => {
      const matchSearch =
        !debouncedSearchTerm.trim() ||
        category.name.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        category.code.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        (!!category.phone &&
          category.phone.toLowerCase().includes(debouncedSearchTerm.toLowerCase())) ||
        (!!category.email &&
          category.email.toLowerCase().includes(debouncedSearchTerm.toLowerCase()));

      const matchRegion = isRegionMatch(category.region, selectedRegion);
      const matchServiceGroup =
        !selectedServiceGroup ||
        (!!category.serviceGroup &&
          category.serviceGroup.toLowerCase() === selectedServiceGroup.toLowerCase());
      const matchStatus =
        selectedStatus === "all"
          ? true
          : selectedStatus === "active"
          ? category.isActive
          : !category.isActive;

      return (
        matchSearch &&
        matchRegion &&
        matchServiceGroup &&
        matchStatus
      );
    });
  }, [
    contextCategories,
    debouncedSearchTerm,
    selectedRegion,
    selectedServiceGroup,
    selectedStatus,
  ]);
```

Keep the hook's existing state and return fields, and append `contextMatchCount: contextCategories.length`. This count is deliberately calculated before free-text/region/service/status filters so the page does not mislabel a local-filter miss as an invalid contextual link.

- [ ] **Step 5: Make the Customer code column link-aware and context-empty-copy aware**

Update `ICategoryTableProps`:

```ts
export interface ICategoryTableProps {
  categories: readonly ISupportCategory[];
  hasManageRole: boolean;
  onEdit: (category: ISupportCategory) => void;
  getProjectsHref?: (category: ISupportCategory) => string | undefined;
  emptyTitle?: string;
  emptyDescription?: string;
}
```

Import `MdmRecordLink`, accept the new props, replace the `code` renderer, and pass empty copy through:

```tsx
render: (item) => (
  <MdmRecordLink
    to={getProjectsHref?.(item)}
    ariaLabel={`Xem dự án của Khách hàng ${item.code}`}
  >
    {item.code}
  </MdmRecordLink>
),
```

```tsx
<DataTable
  items={categories as ISupportCategory[]}
  columns={columns}
  emptyTitle={emptyTitle || "Không tìm thấy khách hàng nào"}
  emptyDescription={
    emptyDescription ||
    "Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc khu vực/trạng thái."
  }
/>
```

- [ ] **Step 6: Wire Customer URL context and permission-gated destination callbacks into both page modes**

Add imports in `SupportCategoriesPage.tsx` for `buildProjectsByCustomerPath`, `IMdmListContextFilter`, `useMdmContextQuery`, `useMdmDestinationAccessVM`, and `MdmContextFilter`.

Define one internal contract:

```ts
interface ICategoryNavigationProps {
  readonly contextFilter: IMdmListContextFilter;
  readonly hasContext: boolean;
  readonly onClearContext: () => void;
  readonly getProjectsHref?: (
    category: ISupportCategory,
  ) => string | undefined;
}
```

Add these props to `ReadOnlyCategories` and `ManagedCategories`. In both modes:

```tsx
const listVM = useCategoryList(vm, contextFilter);
const pagination = usePagination<ISupportCategory>(
  listVM.filteredCategories,
  10,
  [contextFilter.customerCode, contextFilter.invalid],
);
```

Immediately before `CategoryFilterBar`, render:

```tsx
{hasContext && (
  <MdmContextFilter
    message={`Đang xem Khách hàng ${contextFilter.customerCode || ""}`}
    invalid={contextFilter.invalid}
    hasMatches={listVM.contextMatchCount > 0}
    onClear={onClearContext}
  />
)}
```

Pass these table props:

```tsx
getProjectsHref={getProjectsHref}
emptyTitle={
  hasContext && listVM.contextMatchCount === 0
    ? "Không tìm thấy khách hàng theo liên kết"
    : undefined
}
emptyDescription={
  hasContext && listVM.contextMatchCount === 0
    ? "Khách hàng không tồn tại trong phạm vi dữ liệu của bạn."
    : undefined
}
```

Replace the exported page function with:

```tsx
export const SupportCategoriesPage: React.FC<ISupportCategoriesPageProps> = ({
  categories,
  catalog,
  access,
}) => {
  const query = useMdmContextQuery();
  const { canViewProjects } = useMdmDestinationAccessVM();
  const navigationProps: ICategoryNavigationProps = {
    contextFilter: {
      customerCode: query.customerCode,
      invalid: query.invalidCustomerCode,
    },
    hasContext: Boolean(query.customerCode) || query.invalidCustomerCode,
    onClearContext: () => query.clear("customerCode"),
    getProjectsHref: canViewProjects
      ? (category) => buildProjectsByCustomerPath(category.code)
      : undefined,
  };

  if (catalog) {
    return (
      <ManagedCategories
        catalog={catalog}
        access={access}
        {...navigationProps}
      />
    );
  }
  return (
    <ReadOnlyCategories
      categories={categories || []}
      {...navigationProps}
    />
  );
};
```

- [ ] **Step 7: Re-run Customer context/link tests**

Run:

```powershell
npm test -- --runInBand test/features/supportCatalog/viewmodels/MdmContextFilters.test.ts test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx test/features/supportCatalog/pages/SupportCategoriesPage.test.ts
```

Expected: PASS for the Customer context, outbound permission, clear behavior, and existing Customer CRUD test.

- [ ] **Step 8: Verify Task 5**

Confirm only the Customer code is interactive, the whole row is not clickable, and target permission denial produces plain text. Leave changes unstaged and do not commit.

### Task 6: Implement Project Context, Project → Device, and Project → Customer

**Files:**
- Create: `src/features/supportCatalog/helpers/projectCustomerResolver.ts`
- Modify: `src/features/supportCatalog/viewmodels/useProjectList.ts:1-78`
- Modify: `src/features/supportCatalog/components/ProjectManager/ProjectTable.tsx:7-88`
- Modify: `src/features/supportCatalog/pages/SupportProjectsPage.tsx:25-225`
- Extend: `test/features/supportCatalog/viewmodels/MdmContextFilters.test.ts`
- Extend: `test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx`

- [ ] **Step 1: Add failing resolver and Project context tests**

Append to `MdmContextFilters.test.ts`:

```ts
import { resolveProjectCustomer } from "../../../../src/features/supportCatalog/helpers/projectCustomerResolver";
import { useProjectList } from "../../../../src/features/supportCatalog/viewmodels/useProjectList";

it("resolves one Customer by ID, code, or name and applies Customer plus Project context", async () => {
  const customers = [
    { id: 10, code: "KH-010", name: "Khách hàng Mười", isActive: true },
    { id: 20, code: "KH-020", name: "Khách hàng Hai Mươi", isActive: true },
  ];
  const projects = [
    {
      id: 101,
      code: "PRJ-101",
      customerName: "10",
      owningRegion: "North" as const,
      customerServiceStartAt: new Date("2026-01-01"),
      customerServiceEndAt: new Date("2026-12-31"),
      isActive: true,
    },
    {
      id: 202,
      code: "PRJ-202",
      customerName: "Khách hàng Hai Mươi",
      owningRegion: "South" as const,
      customerServiceStartAt: new Date("2026-01-01"),
      customerServiceEndAt: new Date("2026-12-31"),
      isActive: true,
    },
  ];

  expect(resolveProjectCustomer(projects[0], customers)?.code).toBe("KH-010");
  expect(resolveProjectCustomer(projects[1], customers)?.code).toBe("KH-020");

  const hook = await renderHook(
    () =>
      useProjectList(
        { records: projects },
        customers,
        { customerCode: "kh-020", projectId: 202 },
      ),
    {},
  );
  expect(hook.getResult().filteredProjects.map((item) => item.code)).toEqual([
    "PRJ-202",
  ]);
  expect(hook.getResult().contextMatchCount).toBe(1);
  expect(hook.getResult().contextProjectCode).toBe("PRJ-202");
  hook.unmount();
});
```

- [ ] **Step 2: Add failing Project page/link integration tests**

Extend `MdmCrossScreenNavigation.test.tsx` with a managed catalog fixture and:

```tsx
import { SupportProjectsPage } from "../../../../src/features/supportCatalog/pages/SupportProjectsPage";

it("links Project code to Devices and resolved Customer to Customers with exact permissions", async () => {
  const catalog = {
    listProjects: jest.fn().mockResolvedValue([
      {
        id: 101,
        code: "PRJ-101",
        projectName: "Dự án Một",
        customerName: "KH-001",
        owningRegion: "North",
        customerServiceStartAt: new Date("2026-01-01"),
        customerServiceEndAt: new Date("2026-12-31"),
        isActive: true,
      },
    ]),
    listCategories: jest.fn().mockResolvedValue(categories),
    listAssets: jest.fn().mockResolvedValue([]),
    saveProject: jest.fn(),
    saveCategory: jest.fn(),
    saveAsset: jest.fn(),
  };
  const renderer = await renderWithAccess(
    <SupportProjectsPage catalog={catalog as never} />,
    [
      MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
      MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW,
      MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW,
    ],
    "/support-projects?customerCode=KH-001",
  );

  const destinations = renderer.root.findAllByType(Link).map(
    (link) => link.props.to,
  );
  expect(destinations).toContain("/assets?projectId=101");
  expect(destinations).toContain("/support-categories?customerCode=KH-001");

  const denied = await renderWithAccess(
    <SupportProjectsPage catalog={catalog as never} />,
    [MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW],
    "/support-projects?customerCode=KH-001",
  );
  const deniedDestinations = denied.root.findAllByType(Link).map(
    (link) => String(link.props.to),
  );
  expect(deniedDestinations.some((to) => to.indexOf("/assets") === 0)).toBe(
    false,
  );
  expect(
    deniedDestinations.some(
      (to) => to.indexOf("/support-categories") === 0,
    ),
  ).toBe(false);
  expect(JSON.stringify(denied.toJSON())).toContain("PRJ-101");
});
```

- [ ] **Step 3: Run the Project tests and observe missing resolver/filter/link behavior**

Run:

```powershell
npm test -- --runInBand test/features/supportCatalog/viewmodels/MdmContextFilters.test.ts test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx
```

Expected: FAIL because the resolver and Project context/link props do not exist.

- [ ] **Step 4: Implement the canonical Project Customer resolver**

Create `src/features/supportCatalog/helpers/projectCustomerResolver.ts`:

```ts
import type { ISupportCategory } from "../models/ISupportCategory";
import type { ISupportProject } from "../models/ISupportProject";

const normalizeIdentity = (value: unknown): string =>
  String(value === undefined || value === null ? "" : value)
    .trim()
    .toLowerCase();

export const resolveProjectCustomer = (
  project: ISupportProject,
  categories: readonly ISupportCategory[],
): ISupportCategory | undefined => {
  const identity = normalizeIdentity(project.customerName);
  if (!identity) return undefined;

  const matches = categories.filter((category) =>
    [
      normalizeIdentity(category.id),
      normalizeIdentity(category.code),
      normalizeIdentity(category.name),
    ].some((candidate) => candidate === identity),
  );

  return matches.length === 1 ? matches[0] : undefined;
};
```

- [ ] **Step 5: Apply Customer and Project context in `useProjectList`**

Add imports for `ISupportCategory`, `IMdmListContextFilter`, and `resolveProjectCustomer`, then replace the hook with this complete implementation so none of the existing local filters are lost:

```ts
import type { IMdmListContextFilter } from "../navigation/mdmNavigation";
import type { ISupportCategory } from "../models/ISupportCategory";
import { resolveProjectCustomer } from "../helpers/projectCustomerResolver";

interface IProjectListSource {
  readonly records: readonly ISupportProject[];
}

export const useProjectList = (
  vm: IProjectListSource,
  dynamicCategories: readonly ISupportCategory[],
  context: IMdmListContextFilter = {},
) => {
  const [searchTerm, setSearchTerm] = React.useState("");
  const [selectedRegion, setSelectedRegion] = React.useState("");
  const [selectedSla, setSelectedSla] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const normalizedCustomerCode = (context.customerCode || "")
    .trim()
    .toLowerCase();

  const contextProjects = React.useMemo(
    () =>
      vm.records.filter((project: ISupportProject) => {
        const resolvedCustomer = resolveProjectCustomer(
          project,
          dynamicCategories,
        );
        const customerCode = resolvedCustomer ? resolvedCustomer.code : "";

        return (
          !context.invalid &&
          (!context.projectId || project.id === context.projectId) &&
          (!normalizedCustomerCode ||
            customerCode.trim().toLowerCase() === normalizedCustomerCode)
        );
      }),
    [
      vm.records,
      dynamicCategories,
      context.invalid,
      context.projectId,
      normalizedCustomerCode,
    ],
  );

  const filteredProjects = React.useMemo(() => {
    return contextProjects.filter((project: ISupportProject) => {
      const term = debouncedSearchTerm.trim();
      const resolvedCustomer = resolveProjectCustomer(
        project,
        dynamicCategories,
      );
      const customerName = resolvedCustomer
        ? resolvedCustomer.name
        : project.customerName;
      const customerCode = resolvedCustomer ? resolvedCustomer.code : "";

      const matchSearch =
        !term ||
        matchesSearch(project.code, term) ||
        matchesSearch(project.projectName, term) ||
        matchesSearch(project.customerName, term) ||
        matchesSearch(customerName, term) ||
        matchesSearch(customerCode, term) ||
        matchesSearch(project.owningRegion, term) ||
        matchesSearch(project.slaPolicy, term) ||
        matchesSearch(project.supportTeam, term);

      const matchRegion = isRegionMatch(project.owningRegion, selectedRegion);
      const matchSla =
        !selectedSla ||
        (!!project.slaPolicy &&
          project.slaPolicy.toLowerCase().includes(selectedSla.toLowerCase())) ||
        (!project.slaPolicy &&
          "sla standard 24/7"
            .toLowerCase()
            .includes(selectedSla.toLowerCase()));

      let computedStatus = "active";
      const now = new Date();
      const today = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
      );
      const isExpiredByDate =
        !!project.customerServiceEndAt &&
        new Date(project.customerServiceEndAt) < today;

      if (isExpiredByDate) {
        computedStatus = "expired";
      } else if (!project.isActive) {
        computedStatus = "inactive";
      } else if (project.status?.toLowerCase() === "draft") {
        computedStatus = "draft";
      }

      const matchStatus =
        selectedStatus === "all" || selectedStatus === computedStatus;
      const filterStart = parseDateFilter(startDate);
      const filterEnd = parseDateFilter(endDate);
      const filterEndDay = filterEnd
        ? new Date(
            filterEnd.getFullYear(),
            filterEnd.getMonth(),
            filterEnd.getDate(),
            23,
            59,
            59,
          )
        : null;
      const projectStart = project.customerServiceStartAt
        ? new Date(project.customerServiceStartAt)
        : null;
      const projectEnd = project.customerServiceEndAt
        ? new Date(project.customerServiceEndAt)
        : null;
      const projectDate = projectStart || projectEnd;
      const matchStartDate =
        !filterStart || (projectDate ? projectDate >= filterStart : true);
      const matchEndDate =
        !filterEndDay || (projectDate ? projectDate <= filterEndDay : true);

      return (
        matchSearch &&
        matchRegion &&
        matchSla &&
        matchStatus &&
        matchStartDate &&
        matchEndDate
      );
    });
  }, [
    contextProjects,
    dynamicCategories,
    debouncedSearchTerm,
    selectedRegion,
    selectedSla,
    selectedStatus,
    startDate,
    endDate,
  ]);

  return {
    searchTerm,
    setSearchTerm,
    selectedRegion,
    setSelectedRegion,
    selectedSla,
    setSelectedSla,
    selectedStatus,
    setSelectedStatus,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    filteredProjects,
    contextMatchCount: contextProjects.length,
    contextProjectCode:
      context.projectId && contextProjects.length === 1
        ? contextProjects[0].code
        : undefined,
  };
};
```

- [ ] **Step 6: Make Project and Customer columns link-aware**

Extend `IProjectTableProps`:

```ts
getAssetsHref?: (project: ISupportProject) => string | undefined;
getCustomerHref?: (project: ISupportProject) => string | undefined;
emptyTitle?: string;
emptyDescription?: string;
```

Use `MdmRecordLink` in the two columns:

```tsx
render: (item) => (
  <MdmRecordLink
    to={getAssetsHref?.(item)}
    ariaLabel={`Xem thiết bị của Dự án ${item.code}`}
  >
    {item.code}
  </MdmRecordLink>
),
```

```tsx
render: (item) => (
  <MdmRecordLink
    to={getCustomerHref?.(item)}
    ariaLabel={`Xem Khách hàng của Dự án ${item.code}`}
  >
    {item.customerName}
  </MdmRecordLink>
),
```

Pass optional contextual empty copy to `DataTable` using the same defaulting pattern as `CategoryTable`.

- [ ] **Step 7: Wire Project context, permission flags, callbacks, feedback, and pagination**

Import `buildAssetsByProjectPath`, `buildCustomerPath`, `IMdmListContextFilter`, `useMdmContextQuery`, `useMdmDestinationAccessVM`, `resolveProjectCustomer`, and `MdmContextFilter`. At the exported page boundary, read the two hooks and build:

```ts
const contextFilter: IMdmListContextFilter = {
  customerCode: query.customerCode,
  projectId: query.projectId,
  invalid: query.invalidCustomerCode || query.invalidProjectId,
};
const hasContext =
  Boolean(query.customerCode) ||
  Boolean(query.projectId) ||
  contextFilter.invalid === true;
const { canViewCustomers, canViewDevices } = useMdmDestinationAccessVM();
```

Pass those values and a clear callback into both internal modes. One click removes both Project-page context parameters while preserving unrelated query keys:

```ts
const clearContext = (): void => {
  query.clear("customerCode", "projectId");
};
```

In `ManagedProjects`, call:

```ts
const listVM = useProjectList(vm, dynamicCategories, contextFilter);
const pagination = usePagination<ISupportProject>(
  listVM.filteredProjects,
  10,
  [contextFilter.customerCode, contextFilter.projectId, contextFilter.invalid],
);

const getAssetsHref = canViewDevices
  ? (project: ISupportProject) => buildAssetsByProjectPath(project.id)
  : undefined;
const getCustomerHref = canViewCustomers
  ? (project: ISupportProject) => {
      const customer = resolveProjectCustomer(project, dynamicCategories);
      return customer ? buildCustomerPath(customer.code) : undefined;
    }
  : undefined;
```

Before rendering feedback, set:

```ts
const contextProjectLabel =
  listVM.contextProjectCode || `#${contextFilter.projectId || ""}`;
```

Render `MdmContextFilter` before `ProjectFilterBar` with `hasMatches={listVM.contextMatchCount > 0}` and this deterministic message:

```tsx
message={
  contextFilter.customerCode && contextFilter.projectId
    ? `Đang xem Dự án ${contextProjectLabel} của Khách hàng ${contextFilter.customerCode}`
    : contextFilter.customerCode
    ? `Đang xem Dự án của Khách hàng ${contextFilter.customerCode}`
    : `Đang xem Dự án ${contextProjectLabel}`
}
```

Pass both callbacks to `ProjectTable`. Supply `emptyTitle="Không tìm thấy dự án theo liên kết"` and `emptyDescription="Không có Dự án phù hợp trong phạm vi dữ liệu của bạn."` only when `hasContext && listVM.contextMatchCount === 0`; if the context matched before local filters, retain the table's normal local-filter empty copy. `ReadOnlyProjects` applies the same filter and Device callback; its Customer callback remains undefined because it has no loaded Customer catalog to resolve uniquely.

- [ ] **Step 8: Re-run Project and regression tests**

Run:

```powershell
npm test -- --runInBand test/features/supportCatalog/viewmodels/MdmContextFilters.test.ts test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx test/features/supportCatalog/pages/SupportProjectsPage.test.ts
```

Expected: PASS for Project filtering and both approved outbound links while the existing save test remains green.

- [ ] **Step 9: Verify Task 6**

Confirm a Customer reverse link is omitted when resolution returns zero or multiple matches, and that both context parameters combine with AND semantics. Leave changes unstaged and do not commit.

### Task 7: Implement Device Context and Device → Project

**Files:**
- Modify: `src/features/supportCatalog/viewmodels/useAssetList.ts:1-105`
- Modify: `src/features/supportCatalog/components/AssetManager/AssetTable.tsx:26-134`
- Modify: `src/features/supportCatalog/components/AssetCatalogManager.tsx:29-248`
- Modify: `src/features/supportCatalog/pages/AssetsPage.tsx:18-475`
- Extend: `test/features/supportCatalog/viewmodels/MdmContextFilters.test.ts`
- Extend: `test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx`

- [ ] **Step 1: Add the failing Device Project-context hook test**

Append:

```ts
import { useAssetList } from "../../../../src/features/supportCatalog/viewmodels/useAssetList";

it("filters Devices by numeric Project context and rejects invalid Project context", async () => {
  const assets = [
    {
      id: 1,
      assetCode: "DEV-001",
      assetName: "Router Một",
      assetType: "Router",
      supportProjectId: 101,
      serialNumber: "SN-001",
      vendorName: "Cisco",
      partNumber: "P-1",
      status: "Operating" as const,
    },
    {
      id: 2,
      assetCode: "DEV-002",
      assetName: "Router Hai",
      assetType: "Router",
      supportProjectId: 202,
      serialNumber: "SN-002",
      vendorName: "Cisco",
      partNumber: "P-2",
      status: "Operating" as const,
    },
  ];

  const hook = await renderHook(
    (props: { invalid: boolean }) =>
      useAssetList(
        {},
        { records: assets },
        [],
        [],
        { projectId: 202, invalid: props.invalid },
      ),
    { invalid: false },
  );
  expect(hook.getResult().filteredAssets.map((item) => item.assetCode)).toEqual([
    "DEV-002",
  ]);
  expect(hook.getResult().contextMatchCount).toBe(1);

  await hook.rerender({ invalid: true });
  expect(hook.getResult().filteredAssets).toEqual([]);
  expect(hook.getResult().contextMatchCount).toBe(0);
  hook.unmount();
});
```

- [ ] **Step 2: Add failing Device page and reverse-link integration**

Extend `MdmCrossScreenNavigation.test.tsx`:

```tsx
import { AssetsPage } from "../../../../src/features/supportCatalog/pages/AssetsPage";

it("filters Devices by projectId and links the Project code back to the exact Project", async () => {
  const assets = [
    {
      id: 1,
      assetCode: "DEV-001",
      assetName: "Router Một",
      assetType: "Router",
      supportProjectId: 101,
      projectCode: "PRJ-101",
      serialNumber: "SN-001",
      vendorName: "Cisco",
      partNumber: "P-1",
      status: "Operating" as const,
    },
    {
      id: 2,
      assetCode: "DEV-002",
      assetName: "Router Hai",
      assetType: "Router",
      supportProjectId: 202,
      projectCode: "PRJ-202",
      serialNumber: "SN-002",
      vendorName: "Cisco",
      partNumber: "P-2",
      status: "Operating" as const,
    },
  ];
  const renderer = await renderWithAccess(
    <AssetsPage assets={assets} />,
    [
      MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW,
      MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
    ],
    "/assets?projectId=202",
  );

  const output = JSON.stringify(renderer.toJSON());
  expect(output).toContain("DEV-002");
  expect(output).not.toContain("DEV-001");
  expect(
    renderer.root.findAllByType(Link).some(
      (link) => link.props.to === "/support-projects?projectId=202",
    ),
  ).toBe(true);

  const denied = await renderWithAccess(
    <AssetsPage assets={assets} />,
    [MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW],
    "/assets?projectId=202",
  );
  expect(
    denied.root.findAllByType(Link).some(
      (link) => String(link.props.to).indexOf("/support-projects") === 0,
    ),
  ).toBe(false);
  expect(JSON.stringify(denied.toJSON())).toContain("PRJ-202");
});
```

- [ ] **Step 3: Run Device tests and observe the currently unused Project state**

Run:

```powershell
npm test -- --runInBand test/features/supportCatalog/viewmodels/MdmContextFilters.test.ts test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx
```

Expected: FAIL because `useAssetList` has no fifth argument and the Project column is not a link.

- [ ] **Step 4: Replace the unused `selectedProject` state with explicit context filtering**

Import `IMdmListContextFilter` and change `useAssetList` to accept:

```ts
import type { IMdmListContextFilter } from "../navigation/mdmNavigation";

context: IMdmListContextFilter = {},
```

Remove:

```ts
const [selectedProject, setSelectedProject] = React.useState("");
```

Before `filteredAssets`, create the context-only list:

```ts
const contextAssets = React.useMemo(
  () =>
    vm.records.filter(
      (asset: IAsset) =>
        !context.invalid &&
        (!context.projectId ||
          Number(asset.supportProjectId) === context.projectId),
    ),
  [vm.records, context.invalid, context.projectId],
);
```

Change the existing `filteredAssets` memo to filter `contextAssets` instead of `vm.records`, replace `vm.records` with `contextAssets` in its dependency list, and leave all free-text/type/technology/vendor/status/date predicates intact. Remove `selectedProject` and `setSelectedProject` from the hook return object, then append:

```ts
contextMatchCount: contextAssets.length,
contextProjectCode: context.projectId
  ? contextAssets[0]?.projectCode || projectMap.get(context.projectId)
  : undefined,
```

- [ ] **Step 5: Make the managed Device table Project code link-aware**

Extend `IAssetTableProps`:

```ts
getProjectHref?: (asset: IAsset) => string | undefined;
emptyTitle?: string;
emptyDescription?: string;
```

Replace the Project-code cell content with:

```tsx
return code ? (
  <MdmRecordLink
    to={getProjectHref?.(item)}
    ariaLabel={`Xem Dự án ${code}`}
  >
    {code}
  </MdmRecordLink>
) : (
  <span style={{ color: "#a19f9d" }}>-</span>
);
```

Pass optional contextual empty copy to `DataTable`.

- [ ] **Step 6: Wire context into `AssetCatalogManager`**

Define:

```ts
export interface IAssetCatalogManagerProps {
  readonly catalog: ISupportCatalogManagement;
  readonly access?: any;
  readonly contextFilter?: IMdmListContextFilter;
  readonly hasContext?: boolean;
  readonly onClearContext?: () => void;
  readonly canViewProjects?: boolean;
}
```

Use defaults in the component parameters:

```ts
contextFilter = {},
hasContext = false,
onClearContext = () => undefined,
canViewProjects = false,
```

Pass `contextFilter` to `useAssetList`, reset pagination with `[contextFilter.projectId, contextFilter.invalid]`, and define:

```ts
const contextProjectLabel =
  listVM.contextProjectCode || `#${contextFilter.projectId || ""}`;
```

Render `MdmContextFilter` before `AssetFilterBar` with:

```tsx
message={`Đang xem Thiết bị của Dự án ${contextProjectLabel}`}
hasMatches={listVM.contextMatchCount > 0}
```

Pass:

```ts
getProjectHref={
  canViewProjects
    ? (asset) => buildProjectPath(asset.supportProjectId)
    : undefined
}
emptyTitle={
  hasContext && listVM.contextMatchCount === 0
    ? "Không tìm thấy thiết bị theo Dự án"
    : undefined
}
emptyDescription={
  hasContext && listVM.contextMatchCount === 0
    ? "Dự án không có thiết bị trong phạm vi dữ liệu của bạn."
    : undefined
}
```

- [ ] **Step 7: Apply the same context and reverse link in read-only Device mode**

Extend `ReadOnlyAssets` props with `contextFilter`, `hasContext`, `onClearContext`, and `getProjectHref`. Create a memoized `contextAssets` using the same exact Project predicate as `useAssetList`, filter local search/status/dates from `contextAssets`, and paginate that result. Derive the feedback label from `contextAssets[0]?.projectCode`, falling back to `#${contextFilter.projectId}`. Render `MdmContextFilter` before the main filter controls with the same Device message and `hasMatches={contextAssets.length > 0}`, use contextual empty copy only when `hasContext && contextAssets.length === 0`, and use `MdmRecordLink` in the `supportProjectId` column.

After moving Project context into `contextAssets`, the read-only local predicate must still return:

```ts
return (
  matchSearch &&
  matchStatus &&
  matchStartDate &&
  matchEndDate
);
```

- [ ] **Step 8: Convert `AssetsPage` to a hook-using block component and pass one normalized context to both modes**

Import `useMdmContextQuery`, `useMdmDestinationAccessVM`, `IMdmListContextFilter`, and `buildProjectPath`, then replace the expression-bodied export with:

```tsx
export const AssetsPage: React.FC<IAssetsPageProps> = ({
  assets = [],
  rmaCases = [],
  rmaEventsByCaseId = {},
  onTransitionRma,
  catalog,
  access,
}) => {
  const query = useMdmContextQuery();
  const { canViewProjects } = useMdmDestinationAccessVM();
  const contextFilter: IMdmListContextFilter = {
    projectId: query.projectId,
    invalid: query.invalidProjectId,
  };
  const hasContext = Boolean(query.projectId) || query.invalidProjectId;
  const clearContext = () => query.clear("projectId");
  const getProjectHref = canViewProjects
    ? (asset: IAsset) => buildProjectPath(asset.supportProjectId)
    : undefined;

  return (
    <PageLayout
      title="Thiết bị & Tài sản"
      description="Danh mục thiết bị và tài sản"
    >
      {catalog ? (
        <AssetCatalogManager
          catalog={catalog}
          access={access}
          contextFilter={contextFilter}
          hasContext={hasContext}
          onClearContext={clearContext}
          canViewProjects={canViewProjects}
        />
      ) : (
        <ReadOnlyAssets
          assets={assets}
          rmaCases={rmaCases}
          rmaEventsByCaseId={rmaEventsByCaseId}
          onTransitionRma={onTransitionRma}
          contextFilter={contextFilter}
          hasContext={hasContext}
          onClearContext={clearContext}
          getProjectHref={getProjectHref}
        />
      )}
    </PageLayout>
  );
};
```

- [ ] **Step 9: Re-run Device and regression tests**

Run:

```powershell
npm test -- --runInBand test/features/supportCatalog/viewmodels/MdmContextFilters.test.ts test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx test/features/supportCatalog/pages/AssetsPage.test.ts test/features/supportCatalog/services/AssetService.test.ts
```

Expected: PASS for Device filtering, reverse Project link, existing save validation, and Asset service rules.

- [ ] **Step 10: Verify Task 7**

Search for `selectedProject` in `useAssetList.ts`; it should no longer exist. Confirm Device summary/RMA data still uses the original unfiltered records and only the list/pagination is context-filtered. Leave changes unstaged and do not commit.

### Task 8: Complete Empty-State, Permission, Responsive, and Build Verification

**Files:**
- Extend: `test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx`
- Modify only if a failing regression requires it: files already listed in Tasks 1-7
- Generated: `src/features/supportCatalog/ui/MdmNavigation.module.scss.ts`

- [ ] **Step 1: Add final invalid, unmatched, and no-leak integration cases**

Append:

```tsx
it("renders the same non-fatal view-all recovery for malformed and unmatched context", async () => {
  const accessibleAssets = [
    {
      id: 1,
      assetCode: "DEV-001",
      assetName: "Router Một",
      assetType: "Router",
      supportProjectId: 101,
      projectCode: "PRJ-101",
      serialNumber: "SN-001",
      vendorName: "Cisco",
      partNumber: "P-1",
      status: "Operating" as const,
    },
  ];
  const malformed = await renderWithAccess(
    <AssetsPage assets={accessibleAssets} />,
    [MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW],
    "/assets?projectId=abc",
  );
  expect(JSON.stringify(malformed.toJSON())).toContain(
    "Liên kết bộ lọc không hợp lệ",
  );
  expect(JSON.stringify(malformed.toJSON())).not.toContain("DEV-001");
  expect(
    malformed.root.findAllByType("button").some(
      (button) => button.children.indexOf("Xem tất cả") >= 0,
    ),
  ).toBe(true);

  const unmatched = await renderWithAccess(
    <AssetsPage assets={accessibleAssets} />,
    [MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW],
    "/assets?projectId=999",
  );
  expect(JSON.stringify(unmatched.toJSON())).toContain(
    "Không tìm thấy thiết bị theo Dự án",
  );
  expect(JSON.stringify(unmatched.toJSON())).not.toContain("DEV-001");
  expect(
    unmatched.root.findAllByType("button").some(
      (button) => button.children.indexOf("Xem tất cả") >= 0,
    ),
  ).toBe(true);
});
```

- [ ] **Step 2: Run the complete focused MDM navigation suite**

Run:

```powershell
npm test -- --runInBand test/features/supportCatalog/navigation/mdmNavigation.test.tsx test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts test/features/supportCatalog/viewmodels/MdmContextFilters.test.ts test/features/supportCatalog/ui/MdmNavigationUi.test.tsx test/features/supportCatalog/ui/MdmNavigation.responsive.test.ts test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx
```

Expected: PASS with no unhandled React warnings.

- [ ] **Step 3: Run all supportCatalog tests**

Run:

```powershell
npm test -- --runInBand test/features/supportCatalog
```

Expected: PASS for all Customer, Project, Device, Import, access, and service tests.

- [ ] **Step 4: Run the production SPFx build**

Run:

```powershell
npm run build
```

Expected: exit code 0; bundle and solution packaging succeed; `MdmNavigation.module.scss.ts` is generated or updated by the Sass pipeline. Compare `git status --short` with the captured baseline and stop if the build modifies an unrelated pre-existing path.

- [ ] **Step 5: Inspect the generated SCSS typing instead of hand-editing it**

Run:

```powershell
Get-Content -Raw -LiteralPath 'src\features\supportCatalog\ui\MdmNavigation.module.scss.ts'
```

Expected: the generated style object includes every class imported by `MdmPageShell`, `MdmContextFilter`, and `MdmRecordLink`.

- [ ] **Step 6: Check responsive and accessibility acceptance at the three required checkpoints**

Use the configured local workbench/browser session to inspect:

```text
375 px  — active tab remains visible, nav alone scrolls horizontally, clear button is full-width and at least 44 px high.
834 px  — all permitted tabs remain usable without page-level horizontal overflow.
1440 px — the compact horizontal bar stays above PageLayout and does not alter existing table/card widths.
```

At each width, keyboard-tab through the section links, one contextual record link, and the clear action. Confirm visible focus, correct `aria-current`, browser Back behavior, and no hover-only control. If the SharePoint workbench is unavailable, record that visual QA remains unverified; do not claim it passed based only on source inspection.

- [ ] **Step 7: Run repository hygiene checks**

Run:

```powershell
git diff --check
git status --short
```

Expected: no whitespace errors in the task-owned diff. Compared with the captured baseline, this task introduces no new changes to `src/core`, `.env`, `.env.staging`, `package.json`, lockfiles, SharePoint schema files, or any unrelated generated Sass typing.

- [ ] **Step 8: Review the final impact and hand off unstaged changes**

Review only the changes added after the captured baseline. Confirm that task-owned changes contain the approved design/plan, new MDM navigation units/tests, the three MDM page flows, the feature barrel export, one generated MDM SCSS typing, and `mdmModule.tsx`. Verify all baseline paths still have their original status. Leave everything unstaged for user review. Do not run `git add`, `git commit`, `git push`, or create a pull request.
