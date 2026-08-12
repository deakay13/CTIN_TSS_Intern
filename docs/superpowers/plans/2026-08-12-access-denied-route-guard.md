# Access-Denied Route Guard Synchronization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render the shared `AccessDenied` view only for confirmed permission denials and enforce the existing MDM page-entry action codes before protected pages mount.

**Architecture:** Each feature retains its existing access resolver/context. Route-level gates map the four access states—loading, resolver error, denied, granted—to `PageState`, `PageState`, `AccessDenied`, and the protected child respectively. ADM receives a focused route-guard component, while MDM receives a composition-local gate that maps route keys to existing action codes.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, React Router 6, Jest 29, ts-jest, react-test-renderer.

## Global Constraints

- `src/core` is read-only; reuse `@core/ui/AccessDenied` and `@core/ui/page/PageState` without editing them.
- Preserve the `Page/Component -> ViewModel -> Service -> Repository` boundary.
- Permission resolver failure is a technical error, never an access denial.
- A protected child must not mount while access is loading, failed, or denied.
- Route keys, paths, service/repository authorization, SharePoint queries, and payloads remain unchanged.
- Keep React 17, TypeScript 4.7, Fluent UI v8, and the existing light responsive visual language.
- Do not change dependencies, lockfiles, `.gitignore`, environment files, build tools, or generated SCSS mappings.
- Do not stage, commit, push, merge, rebase, tag, or create a pull request; use review checkpoints in place of the commit steps normally prescribed by the planning skill.

---

## File map

- Create `src/webparts/tss/routing/AdmRouteGuard.tsx`: focused ADM page-entry state mapping.
- Create `test/webparts/tss/routing/AdmRouteGuard.test.tsx`: ADM loading/error/denied/granted characterization.
- Modify `src/webparts/tss/Tss.tsx`: consume the extracted ADM guard.
- Modify `src/features/supportOrganization/pages/AdmHubPage.tsx`: make its direct-render fallback distinguish resolver failure from denial.
- Modify `test/features/supportOrganization/pages/AdmHubPage.test.ts`: cover the page-level denial fallback.
- Modify `src/features/intakeRequest/components/IntakeAccessContext/IntakeAccessContext.tsx`: replace inline status elements with `PageState`/`AccessDenied`.
- Create `test/features/intakeRequest/components/IntakeRouteGuard.test.tsx`: cover Intake states and retry.
- Modify `src/webparts/tss/composition/modules/platformModule.tsx`: split Reporting resolver error from denial.
- Create `test/webparts/tss/composition/modules/ReportDashboardRoute.test.tsx`: cover Reporting states and service construction.
- Modify `src/webparts/tss/composition/modules/mdmModule.tsx`: add `MdmRouteGate` and wrap four MDM routes.
- Create `test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx`: cover MDM states and route/action mapping.

---

### Task 1: ADM route and page fallback

**Files:**

- Create: `src/webparts/tss/routing/AdmRouteGuard.tsx`
- Create: `test/webparts/tss/routing/AdmRouteGuard.test.tsx`
- Modify: `src/webparts/tss/Tss.tsx:17-25,145-157,272-276`
- Modify: `src/features/supportOrganization/pages/AdmHubPage.tsx:3-7,314-334`
- Modify: `test/features/supportOrganization/pages/AdmHubPage.test.ts`

**Interfaces:**

- Consumes: `useAdmAccess(): IAdmAccessContextValue`, `AccessDenied`, and `PageState`.
- Produces: `AdmRouteGuard: React.FC<{ readonly children: React.ReactNode }>`.

- [ ] **Step 1: Write failing route-guard tests**

Create a test that mocks `useAdmAccess` and renders the guard inside `MemoryRouter`:

```tsx
const useAdmAccess = jest.fn();
jest.mock("@features/supportAccess/ui", () => ({
  useAdmAccess: () => useAdmAccess(),
}));

it("does not report an ADM resolver failure as access denied", () => {
  useAdmAccess.mockReturnValue({
    isLoading: false,
    error: "Không thể tải quyền ADM.",
    access: { hasAnyAccess: false },
    reload: jest.fn(),
  });
  const output = JSON.stringify(create(
    <MemoryRouter><AdmRouteGuard><div>Nội dung ADM</div></AdmRouteGuard></MemoryRouter>,
  ).toJSON());
  expect(output).toContain("Không thể tải quyền ADM.");
  expect(output).not.toContain("Về trang chủ");
  expect(output).not.toContain("Nội dung ADM");
});
```

Add parallel assertions for loading, confirmed denial (`hasAnyAccess: false` without `error`), and granted access.

- [ ] **Step 2: Run the ADM guard test and verify the expected failure**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/webparts/tss/routing/AdmRouteGuard.test.tsx
```

Expected: FAIL because `src/webparts/tss/routing/AdmRouteGuard.tsx` does not exist.

- [ ] **Step 3: Implement the focused ADM guard**

Create the component with ordered state branches:

```tsx
export const AdmRouteGuard: React.FC<IAdmRouteGuardProps> = ({ children }) => {
  const { isLoading, error, access, reload } = useAdmAccess();
  if (isLoading) return <PageState kind="loading" message="Đang kiểm tra quyền truy cập ADM..." />;
  if (error) {
    return <PageState kind="error" message={error} action={{ label: "Thử lại", onClick: reload }} />;
  }
  if (!access.hasAnyAccess) {
    return <AccessDenied resourceCode="ADM" message="Bạn không có quyền truy cập chức năng Quản trị hệ thống." />;
  }
  return <>{children}</>;
};
```

Update `Tss.tsx` to import this component, remove the inline guard and no-longer-used `useAdmAccess`/`PageState` imports, and preserve the existing route wrapping expression.

- [ ] **Step 4: Characterize and update the `AdmHubPage` fallback**

Extend the existing page test with an unknown principal whose access service resolves a denied snapshot. Assert that output contains `Không có quyền truy cập` and excludes ADM content. Then import `AccessDenied` in `AdmHubPage.tsx` and split the existing combined branch:

```tsx
if (accessError) {
  return (
    <PageLayout
      title="Quản trị hệ thống"
      description="Quản lý nhân sự, nhóm HTKT, cấu hình định tuyến ticket, tập quyền RBAC và phễu lọc phạm vi dữ liệu."
    >
      <PageState kind="error" message={accessError} />
    </PageLayout>
  );
}
if (!access.hasAnyAccess) {
  return (
    <PageLayout
      title="Quản trị hệ thống"
      description="Quản lý nhân sự, nhóm HTKT, cấu hình định tuyến ticket, tập quyền RBAC và phễu lọc phạm vi dữ liệu."
    >
      <AccessDenied resourceCode="ADM" message="Bạn không có quyền truy cập chức năng Quản trị hệ thống." />
    </PageLayout>
  );
}
```

Keep the existing loading skeleton and page layout copy unchanged; do not refactor unrelated inline styles or ViewModel construction.

- [ ] **Step 5: Run focused ADM tests**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/webparts/tss/routing/AdmRouteGuard.test.tsx test/features/supportOrganization/pages/AdmHubPage.test.ts
```

Expected: both suites PASS; technical errors do not contain the `AccessDenied` home action; denial does not render protected content.

- [ ] **Step 6: Review checkpoint**

Run `git diff -- src/webparts/tss/Tss.tsx src/webparts/tss/routing/AdmRouteGuard.tsx src/features/supportOrganization/pages/AdmHubPage.tsx test/webparts/tss/routing/AdmRouteGuard.test.tsx test/features/supportOrganization/pages/AdmHubPage.test.ts` and confirm only ADM state presentation changed.

---

### Task 2: Intake route guard synchronization

**Files:**

- Modify: `src/features/intakeRequest/components/IntakeAccessContext/IntakeAccessContext.tsx:1-4,72-84`
- Create: `test/features/intakeRequest/components/IntakeRouteGuard.test.tsx`

**Interfaces:**

- Consumes: `IIntakeAccessContextValue`, `IntakeAccessProvider`, `AccessDenied`, and `PageState`.
- Produces: unchanged `IntakeRouteGuard: React.FC<{ children: React.ReactNode }>` public API.

- [ ] **Step 1: Write failing Intake state tests**

Use `IntakeAccessProvider` with a structurally compatible fake service:

```tsx
const renderGuard = async (resolve: jest.Mock) => {
  let root!: ReactTestRenderer;
  await act(async () => {
    root = create(
      <MemoryRouter>
        <IntakeAccessProvider service={{ resolve } as IntakeAccessService} userEmail="user@ctin.vn">
          <IntakeRouteGuard><div>Nội dung Intake</div></IntakeRouteGuard>
        </IntakeAccessProvider>
      </MemoryRouter>,
    );
    await Promise.resolve();
  });
  return root;
};
```

Cover:

- rejected resolution shows the technical message and a `Thử lại` action, without `Về trang chủ`;
- resolved denied snapshot shows `AccessDenied` and hides `Nội dung Intake`;
- resolved snapshot granting `intake.read` renders `Nội dung Intake`;
- invoking the error action calls `resolve` again.

- [ ] **Step 2: Run the Intake test and verify it fails for the current inline UI**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/intakeRequest/components/IntakeRouteGuard.test.tsx
```

Expected: FAIL because the current error/denial branch is the same inline red `<div>` and exposes no retry.

- [ ] **Step 3: Implement ordered Intake states**

Add core UI imports and replace the guard body with:

```tsx
const { isLoading, error, access, reload } = useIntakeAccess();
if (isLoading) return <PageState kind="loading" message="Đang kiểm tra quyền truy cập Intake..." />;
if (error) {
  return <PageState kind="error" message={error} action={{ label: "Thử lại", onClick: reload }} />;
}
if (!access.hasAnyAccess || !access.can("intake.read")) {
  return <AccessDenied resourceCode="INTAKE" message="Bạn không có quyền truy cập chức năng này." />;
}
return <>{children}</>;
```

- [ ] **Step 4: Run focused Intake tests**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/intakeRequest/components/IntakeRouteGuard.test.tsx test/features/intakeRequest/services/IntakeAccessService.test.ts
```

Expected: both suites PASS.

- [ ] **Step 5: Review checkpoint**

Confirm the diff removes inline presentation only, retains provider cancellation/error logging behavior, and does not move RBAC decisions into a new UI layer.

---

### Task 3: Reporting resolver error versus denial

**Files:**

- Modify: `src/webparts/tss/composition/modules/platformModule.tsx:5-10,24-58`
- Create: `test/webparts/tss/composition/modules/ReportDashboardRoute.test.tsx`

**Interfaces:**

- Consumes: `ReportRuntimeAccessResolver.resolve(userEmail): Promise<IReportRuntimeAccess>` and `REPORT_PERMISSION_ACTION_CODES.view`.
- Produces: unchanged `ReportDashboardRoute: React.FC<IReportDashboardRouteProps>`.

- [ ] **Step 1: Write failing Reporting state tests**

Mock the resolver module with a shared `resolveReportAccess` function and render `ReportDashboardRoute` inside `MemoryRouter`:

```tsx
const resolveReportAccess = jest.fn();
jest.mock("../../../../../src/webparts/tss/composition/reporting/ReportRuntimeAccessResolver", () => ({
  ReportRuntimeAccessResolver: jest.fn().mockImplementation(() => ({ resolve: resolveReportAccess })),
}));
```

Cover:

- rejected resolver shows `Không thể kiểm tra quyền truy cập báo cáo.` and not `Về trang chủ`;
- resolved access with `can("report.view") === false` shows `AccessDenied` and does not construct report services;
- resolved access granting `report.view` constructs services once and renders the mocked dashboard page.

- [ ] **Step 2: Run the Reporting route test and verify the denial/error conflation**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/webparts/tss/composition/modules/ReportDashboardRoute.test.tsx
```

Expected: FAIL because the current combined branch renders the generic error for both resolver failure and denial.

- [ ] **Step 3: Split Reporting branches**

Import `AccessDenied`, retain the existing loading branch, and replace the combined branch with:

```tsx
if (error) {
  return <PageState kind="error" message="Không thể kiểm tra quyền truy cập báo cáo." />;
}
if (!access?.can(REPORT_PERMISSION_ACTION_CODES.view)) {
  return <AccessDenied resourceCode="REP" message="Bạn không có quyền truy cập chức năng Báo cáo." />;
}
```

Preserve the existing `active` cleanup flag and construct report services only after a granted result.

- [ ] **Step 4: Run Reporting tests**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/webparts/tss/composition/modules/ReportDashboardRoute.test.tsx test/webparts/tss/composition/platformModule.test.ts
```

Expected: both suites PASS.

- [ ] **Step 5: Review checkpoint**

Confirm report service construction remains gated by `report.view`, current user fallback behavior is unchanged, and no report query/filter contract changed.

---

### Task 4: MDM page-entry authorization

**Files:**

- Modify: `src/webparts/tss/composition/modules/mdmModule.tsx:1-66`
- Create: `test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx`

**Interfaces:**

- Consumes: `useMdmAccess(): IMdmAccessContextValue`, `MdmPermissionActionCode`, and `MDM_PERMISSION_ACTION_CODES`.
- Produces: `MdmRouteGate: React.FC<{ readonly action: MdmPermissionActionCode; readonly resourceCode: string; readonly message: string; readonly children: React.ReactNode }>`.

- [ ] **Step 1: Write failing MDM gate and mapping tests**

Mock `useMdmAccess` for direct gate tests and use the existing `renderHook` helper for module mapping. Assert:

```tsx
expect((pages.supportProjects as React.ReactElement).props.action)
  .toBe(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW);
expect((pages.assets as React.ReactElement).props.action)
  .toBe(MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW);
expect((pages.supportCategories as React.ReactElement).props.action)
  .toBe(MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW);
expect((pages.importReconciliation as React.ReactElement).props.action)
  .toBe(MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE);
```

Also render `MdmRouteGate` inside `MemoryRouter` for loading, resolver error with retry, denied, and granted states. In denied/error/loading cases assert the child marker is absent.

- [ ] **Step 2: Run the MDM test and verify it fails before implementation**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx
```

Expected: FAIL because `MdmRouteGate` and route/action wrappers do not exist.

- [ ] **Step 3: Implement `MdmRouteGate`**

Add a small exported component in `mdmModule.tsx`:

```tsx
export const MdmRouteGate: React.FC<IMdmRouteGateProps> = ({ action, resourceCode, message, children }) => {
  const { isLoading, error, access, reload } = useMdmAccess();
  if (isLoading) return <PageState kind="loading" message="Đang kiểm tra quyền truy cập MDM..." />;
  if (error) {
    return <PageState kind="error" message={error} action={{ label: "Thử lại", onClick: reload }} />;
  }
  if (!access.can(action)) return <AccessDenied resourceCode={resourceCode} message={message} />;
  return <>{children}</>;
};
```

Do not use `hasAnyAccess` as the page decision because a user may hold one MDM action but lack the specific route action.

- [ ] **Step 4: Wrap every MDM route with its exact action**

Use these mappings and keep the existing page props intact:

```tsx
supportProjects: (
  <MdmRouteGate action={MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW} resourceCode="MDM_PROJECT" message="Bạn không có quyền xem danh mục Dự án hỗ trợ.">
    <SupportProjectsPage catalog={catalog} access={runtime.adm.access} />
  </MdmRouteGate>
),
assets: (
  <MdmRouteGate action={MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW} resourceCode="MDM_DEVICE" message="Bạn không có quyền xem danh mục Thiết bị.">
    <AssetsPage
      catalog={catalog}
      access={runtime.adm.access}
      rmaCases={runtime.platform.operationsRuntime.rmaCases}
      rmaEventsByCaseId={runtime.platform.operationsRuntime.rmaEventsByCaseId}
      onTransitionRma={runtime.platform.operationsRuntime.transitionRma}
    />
  </MdmRouteGate>
),
supportCategories: (
  <MdmRouteGate action={MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW} resourceCode="MDM_CUSTOMER" message="Bạn không có quyền xem danh mục Khách hàng.">
    <SupportCategoriesPage catalog={catalog} access={runtime.adm.access} />
  </MdmRouteGate>
),
importReconciliation: (
  <MdmRouteGate action={MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE} resourceCode="MDM_IMPORT" message="Bạn không có quyền nhập và đối soát dữ liệu.">
    <SupportImportPage
      schemas={runtime.mdm.importSchemas}
      sources={runtime.mdm.importSources}
      dataSource={runtime.mdm.supportImportDataSource}
    />
  </MdmRouteGate>
),
```

- [ ] **Step 5: Run focused MDM tests**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx test/features/supportCatalog/services/MdmAccessService.test.ts test/features/supportCatalog/MdmFeatures.test.ts
```

Expected: all suites PASS; denied children never mount; each route has the exact required action.

- [ ] **Step 6: Review checkpoint**

Confirm route keys and child props are unchanged, `mdm.import.execute` protects both preview and confirmation entry, and service/repository authorization has not been weakened.

---

### Task 5: Cross-feature verification and handoff

**Files:**

- Verify all files listed in the file map.
- Do not modify `src/core`, dependency manifests, environment files, generated SCSS mappings, or unrelated worktree content.

**Interfaces:**

- Consumes: all completed route gates.
- Produces: verified application source and an uncommitted handoff.

- [ ] **Step 1: Run all focused access-control suites together**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/webparts/tss/routing/AdmRouteGuard.test.tsx test/features/supportOrganization/pages/AdmHubPage.test.ts test/features/intakeRequest/components/IntakeRouteGuard.test.tsx test/webparts/tss/composition/modules/ReportDashboardRoute.test.tsx test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx test/webparts/tss/composition/modules/moduleAccessControl.test.tsx
```

Expected: all suites PASS.

- [ ] **Step 2: Run the full Jest suite**

Run:

```powershell
npm test -- --runInBand
```

Expected: PASS with no failed suites.

- [ ] **Step 3: Run the production build**

Run:

```powershell
npm run build
```

Expected: exit code 0; TypeScript, Sass, webpack bundle, and SPFx packaging complete successfully.

- [ ] **Step 4: Run guardrail and diff checks**

Run:

```powershell
& .agents/skills/tss-safe-change-guardrails/scripts/inspect-change.ps1
git diff --check
git status --short
```

Expected: no hard guardrail violation, no whitespace error, and only the planned source/test/spec/plan files appear.

- [ ] **Step 5: Manually audit the final state matrix**

For ADM, Intake, Reporting, and each MDM route verify from tests and source:

- loading → `PageState loading`;
- resolver error → `PageState error` and retry where a context supplies `reload`;
- resolved denial → shared `AccessDenied`;
- resolved grant → protected child;
- no protected child mounts before grant.

- [ ] **Step 6: Report handoff**

List changed files, exact verification commands/results, preserved RBAC/data/route contracts, visual QA status, remaining risk, and uncommitted Git status. State `Visual QA not run` if no local Workbench/browser session is available; the remaining visual risk is limited to composition of existing `AccessDenied` and `PageState` views because neither core component nor SCSS changes.
