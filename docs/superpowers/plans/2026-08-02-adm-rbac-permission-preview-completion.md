# ADM RBAC Permission Preview Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

**Goal:** Hoàn thiện “Xem trước Phân quyền RBAC” để một người có `adm.permission.view` tra cứu quyền hiệu lực của một tài khoản từ User trực tiếp và Support Team; hiển thị nguồn gán thực tế, trạng thái giới hạn M365 Group rõ ràng, và không tạo phụ thuộc vào Ticket/Project/Customer.

**Architecture:** Đặt use case đọc trong `PermissionPreviewService` thuộc `supportAccess`. Service dùng evaluator thuần chung với `AuthorizationService`, nhận các provider công khai cho thư mục người dùng, thành viên Support Team, M365 Group, và provider thực thể tùy chọn. `AdmHubPage` là composition root duy nhất nối implementation SharePoint. Các feature Ticket/Project/Customer chỉ cần implement public contract sau này; production registry hiện rỗng.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, SharePoint REST qua `ListRepository`, Jest, Gulp.

## Global constraints

- Không sửa mã trong feature Ticket, Project hoặc Customer. Không thêm adapter hoặc import nội bộ từ các feature đó.
- Không gọi Microsoft Graph, không thêm quyền tenant/app catalog, không tạo mock M365 Group trong production. M365 luôn trả trạng thái `unavailable` có lý do cấu hình tenant.
- Mọi read SharePoint cho Lookup/Person phải dùng `$select` thuộc tính con và `$expand`; không dùng `ensureUser` khi đọc. Phân trang bằng `nextLink`, `$top < 5000`, escape dấu nháy đơn trong OData, không dùng `ne`.
- Cổng `adm.permission.view` phải được kiểm tra ở service trước khi tải dữ liệu đích; UI không là lớp bảo mật duy nhất.
- Tên hiển thị người dùng lấy từ snapshot `TSS_Employees.FullName` (nguồn đồng bộ HRM `LST_Employees.Title`), không ưu tiên `Account.Title`.
- Giao diện bắt buộc kiểm tra mobile `375px`, tablet `900px`, desktop `1440px`; không dùng scroll ngang thay cho giao diện mobile.
- Theo quy tắc repository, không chạy `git add`, `git commit`, `git push`, merge hoặc tạo PR trong quá trình thực hiện kế hoạch này.

---

## Task 1: Chốt model công khai, action viewer và evaluator dùng chung

**Files:**

- Modify: `src/features/supportAccess/constants/index.ts`
- Create: `src/features/supportAccess/domain/models/PermissionPreview.ts`
- Modify: `src/features/supportAccess/domain/models/index.ts`
- Create: `src/features/supportAccess/domain/evaluators/EffectivePermissionEvaluator.ts`
- Modify: `src/features/supportAccess/domain/evaluators/index.ts`
- Modify: `src/features/supportAccess/services/AuthorizationService.ts`
- Create: `test/features/supportAccess/domain/evaluators/EffectivePermissionEvaluator.test.ts`

**Step 1: Write the failing evaluator tests.**

Cover these deterministic cases using only in-memory `PermissionSet` and `PermissionAssignment` fixtures:

1. active User or SupportTeam assignment to a set containing an action grants and preserves assignment source;
2. inactive assignment, unknown permission set, and a set without the action do not grant;
3. `ADM_SYS_ADMIN` active assignment returns system-admin/all scope;
4. no active `ADM_SYS_ADMIN` plus `isSiteAdminFallback` returns bootstrap all scope;
5. an M365 assignment that can affect the action changes an otherwise denied row to `indeterminate`, but never becomes a source grant;
6. invalid `DataScopeJson` remains an issue on its source rather than throwing.

Use a test shape that makes the contract explicit:

```ts
expect(result).toMatchObject({
  decision: 'granted',
  effectiveScope: { all: true },
  sources: [{ principalType: 'User', principalKey: 'minhnv@ctin.vn' }],
});
```

**Step 2: Run the test to confirm it fails.**

Run: `npx jest test/features/supportAccess/domain/evaluators/EffectivePermissionEvaluator.test.ts --runInBand`

Expected: failure because the evaluator and preview result types do not exist.

**Step 3: Add stable public domain contracts.**

Add `ADM_PERMISSION_VIEW: 'adm.permission.view'` to `PERMISSION_ACTION_CODES`. Define exported types for:

- `IPermissionPreviewPrincipal` (`type`, `key`, `displayName`, `status`);
- `IPermissionPreviewSource` (assignment identity, principal type/key, set code, granted scope, issues);
- `PermissionPreviewDecision` = `'granted' | 'denied' | 'indeterminate'`;
- `IPermissionPreviewRow` (action, decision, effective scope, sources, issues, entity decision);
- `IPermissionPreviewResult` (target snapshot, resolved principals, rows, coverage warnings);
- public provider contracts: `ITssUserDirectoryProvider`, `ISupportTeamMembershipProvider`, `IM365GroupMembershipProvider`, `IPermissionPreviewEntityProvider`;
- `IM365GroupMembershipResult` with `status: 'available' | 'unavailable'` and `reason: 'tenant-permission-not-configured'` when unavailable.

Keep contracts free of React, SharePoint and Ticket/Project/Customer imports.

**Step 4: Implement `EffectivePermissionEvaluator` as a pure service.**

Its input is preloaded permission sets, active assignments, action code, target principal keys and optional M365-impact metadata. It must:

- apply SystemAdmin and bootstrap semantics first;
- match active assignments only when the mapped permission set contains the action;
- delegate scope construction to the existing `DataScopeEvaluator` so scope parsing has one behavior;
- return `granted` if known User/SupportTeam/SystemAdmin grants exist;
- return `indeterminate` only if no known grant exists and an active M365 assignment for a set containing the action could change the outcome;
- otherwise return `denied`.

Refactor `AuthorizationService.getEffectiveDataScope` to call this evaluator for known principals. Preserve its existing public return type and `isResourceAllowed` behavior; do not introduce preview-only state into its API.

**Step 5: Re-run focused tests.**

Run: `npx jest test/features/supportAccess/domain/evaluators/EffectivePermissionEvaluator.test.ts test/features/supportAccess/services/AuthorizationService.test.ts --runInBand`

Expected: passing; existing AuthorizationService assertions remain unchanged.

## Task 2: Add narrowly scoped SharePoint read adapters for user and Support Team resolution

**Files:**

- Modify: `src/features/supportOrganization/repositories/ITssEmployeeRepository.ts`
- Modify: `src/features/supportOrganization/repositories/SharePointTssEmployeeRepository.ts`
- Modify: `src/features/supportOrganization/repositories/ISupportTeamRepository.ts`
- Modify: `src/features/supportOrganization/repositories/SharePointSupportTeamRepository.ts`
- Create: `src/features/supportOrganization/services/PermissionPreviewPrincipalProviders.ts`
- Modify: `src/features/supportOrganization/services/index.ts`
- Create: `test/features/supportOrganization/services/PermissionPreviewPrincipalProviders.test.ts`
- Modify: `test/features/supportOrganization/repositories/SharePointTssEmployeeRepository.test.ts`
- Modify: `test/features/supportOrganization/repositories/SharePointSupportTeamRepository.test.ts`

**Step 1: Write failing tests for exact reads and mappings.**

Test a lookup by normalized UPN/email that:

- escapes `o'hara@ctin.vn` to `o''hara@ctin.vn` in the server filter;
- selects only fields needed to build `ITssEmployee` including `FullName`, `Email`, active state and identity;
- produces no `ensureUser` call;
- maps `FullName` to preview `displayName`.

Test Support Team resolution with repository fixtures where a person belongs to two active teams and one inactive team. Assert the provider returns only the active team keys and display names; verify `TeamId`/`EmployeeId` lookup fields are selected and expanded.

**Step 2: Run these tests to confirm failure.**

Run: `npx jest test/features/supportOrganization/services/PermissionPreviewPrincipalProviders.test.ts test/features/supportOrganization/repositories/SharePointTssEmployeeRepository.test.ts test/features/supportOrganization/repositories/SharePointSupportTeamRepository.test.ts --runInBand`

Expected: failure because narrow preview read methods/providers do not exist.

**Step 3: Add narrow repository methods, not full-list client filtering.**

Add a named email/UPN lookup to `ITssEmployeeRepository` and implement it with server-side `eq` filter, projected fields, `top: 1`, and normal mapping. Keep `getAll()` unchanged for callers that already rely on it.

Add a repository method that resolves active team membership by the target employee’s stable identifier in the TeamMembers list. It must use the schema select/expand definitions and a targeted filter; it must not call `getAllMembers()` then filter in JavaScript.

If SharePoint lookup filtering differs between the employee list item ID and the Site User ID in deployment, expose that distinction in the provider’s error result; do not silently fall back to enumerating all team members.

**Step 4: Implement provider adapters in the owning feature.**

`PermissionPreviewPrincipalProviders.ts` adapts the support-organization repository interfaces to the public contracts from Task 1:

```ts
export class SupportOrganizationUserDirectoryProvider implements ITssUserDirectoryProvider {
  public async findByUpn(upn: string): Promise<IPermissionPreviewUser | null> { /* ... */ }
}

export class SupportOrganizationTeamMembershipProvider implements ISupportTeamMembershipProvider {
  public async getActiveTeamsForUser(user: IPermissionPreviewUser): Promise<IPermissionPreviewPrincipal[]> { /* ... */ }
}
```

Do not put a `supportAccess` import into support-organization implementation code except for the public type-only contract. This keeps the feature boundary one-way.

**Step 5: Re-run the focused tests.**

Run the command from Step 2. Expected: passing and tests prove the targeted SharePoint query shape.

## Task 3: Make permission-assignment reads batched and expose M365 impact metadata

**Files:**

- Modify: `src/features/supportAccess/repositories/interfaces/IPermissionAssignmentRepository.ts`
- Modify: `src/features/supportAccess/repositories/SharePointPermissionAssignmentRepository.ts`
- Modify: `src/features/supportAccess/repositories/mock/MockPermissionAssignmentRepository.ts`
- Create: `test/features/supportAccess/repositories/SharePointPermissionAssignmentRepository.test.ts`
- Modify: `test/features/supportAccess/services/AuthorizationService.test.ts`

**Step 1: Write failing repository tests.**

Exercise a batched call that requests known User/SupportTeam keys and M365 impact assignments. Assert:

- the OData filter contains `IsActive eq 1` and only escaped requested principal keys/types;
- Lookup `PermissionSetId/Id`, `PermissionSetId/Title`, and `PermissionSetId/PermissionSetCode` are selected and `PermissionSetId` is expanded;
- next pages are collected through `nextLink`;
- a request with no keys returns an empty result without network access;
- no test expects a whole-list `getAllAssignments()` read for a preview request.

**Step 2: Run it to confirm failure.**

Run: `npx jest test/features/supportAccess/repositories/SharePointPermissionAssignmentRepository.test.ts --runInBand`

Expected: failure because `getAssignmentsByPrincipals` currently loads the full list and filters in memory.

**Step 3: Extend the repository contract deliberately.**

Retain `getAssignmentsByPrincipals` for existing callers, but implement it using server filtering. Add either a single `getPreviewAssignments(knownPrincipalKeys)` result or equivalent narrow methods whose return shape separates:

```ts
interface IPermissionPreviewAssignmentLoad {
  knownPrincipalAssignments: PermissionAssignment[];
  activeM365Assignments: PermissionAssignment[];
}
```

The M365 list is impact metadata only. It may be loaded once per preview wave and must not be presented as a resolved target membership.

**Step 4: Implement query construction and mock parity.**

Build filters from bounded, normalized inputs with a helper that escapes single quotes. Use pages below the project’s limit. Preserve `getAllAssignments()` for anti-lockout administration, but make the preview and `AuthorizationService` call the narrow reads whenever they know the requested principals.

Update the mock so tests can model User, SupportTeam and M365 assignments consistently.

**Step 5: Re-run repository and authorization tests.**

Run: `npx jest test/features/supportAccess/repositories/SharePointPermissionAssignmentRepository.test.ts test/features/supportAccess/services/AuthorizationService.test.ts --runInBand`

Expected: passing with no regression to administrative assignment behavior.

## Task 4: Implement the permission-preview use case and viewer authorization gate

**Files:**

- Create: `src/features/supportAccess/services/PermissionPreviewService.ts`
- Modify: `src/features/supportAccess/services/index.ts`
- Create: `src/features/supportAccess/services/M365GroupMembershipUnavailableProvider.ts`
- Create: `src/features/supportAccess/services/PermissionPreviewEntityProviderRegistry.ts`
- Modify: `src/features/supportAccess/ui/viewmodels/PermissionPreviewViewModel.ts`
- Create: `test/features/supportAccess/services/PermissionPreviewService.test.ts`
- Modify: `test/features/supportAccess/ui/PermissionPreviewViewModel.test.ts`

**Step 1: Write failing service tests before implementation.**

Use fakes for every provider/repository and cover:

1. viewer without `adm.permission.view` receives an authorization error and target directory/provider methods are not called;
2. viewer with direct action-set assignment may preview;
3. viewer with `ADM_SYS_ADMIN` may preview; site-admin bootstrap applies only when no active system-admin assignment exists;
4. nonexistent target email returns a typed “không tìm thấy tài khoản” error;
5. inactive target returns results with an inactive warning;
6. direct User grant and active Support Team grant both yield `granted` and distinct sources;
7. M365 unavailable plus a potentially relevant M365 assignment yields `indeterminate`; absent relevant M365 assignment yields `denied`;
8. a failing optional entity provider makes only that entity evaluation `indeterminate` and keeps the base action row available;
9. empty entity-provider registry never renders or evaluates an entity selector.

**Step 2: Run the service test to confirm failure.**

Run: `npx jest test/features/supportAccess/services/PermissionPreviewService.test.ts --runInBand`

Expected: failure because the use-case service does not exist.

**Step 3: Implement two-wave loading and the service boundary.**

Give `PermissionPreviewService` explicit dependencies: action/set repositories, assignment repository, `EffectivePermissionEvaluator`, and the three principal providers. Its `preview(request)` performs:

1. **Viewer wave:** load sets/action mappings and only the viewer’s active assignments plus SystemAdmin/bootstrap metadata; evaluate `adm.permission.view`.
2. Abort with typed forbidden result if the viewer is not allowed. Do not resolve or query the target user.
3. **Target wave:** find `TSS_Employees` user; resolve active Support Teams; request M365 membership result (the unavailable provider returns locally, with no network); load known and M365-impact assignments once; evaluate every catalog action from preloaded data.
4. Return a single immutable `IPermissionPreviewResult` suitable for rendering. Include coverage warnings, resolved principals, sources and row issues.

The production `M365GroupMembershipUnavailableProvider` must return exactly:

```ts
{ status: 'unavailable', reason: 'tenant-permission-not-configured', groupIds: [] }
```

The `PermissionPreviewEntityProviderRegistry` must default to an empty array. Do not register Ticket, Project or Customer implementations.

**Step 4: Move ViewModel to result-oriented state.**

Replace the hard-coded four-action loop and `actionScopes` as the primary state with `result`, `error`, `isLoading`, and a `loadUserPreview` method that passes the actual current viewer context. Clear stale result only when a new query starts; preserve it if a transient rerun fails and expose a clear retry state.

Do not allow callers to supply arbitrary `m365GroupIds` or `supportTeamKeys` to fabricate target membership.

**Step 5: Re-run service and ViewModel tests.**

Run: `npx jest test/features/supportAccess/services/PermissionPreviewService.test.ts test/features/supportAccess/ui/PermissionPreviewViewModel.test.ts --runInBand`

Expected: passing; test names describe each security and unavailable-M365 outcome.

## Task 5: Compose dependencies in ADM and replace the preview UI with explainable, responsive rendering

**Files:**

- Modify: `src/features/supportAccess/ui/pages/AdmHubPage.tsx`
- Modify: `src/features/supportAccess/ui/components/PermissionPreviewPanel.tsx`
- Modify: `src/features/supportAccess/ui/components/PermissionMatrixTable.tsx`
- Create: `src/features/supportAccess/ui/components/PermissionPreviewSourceDrawer.tsx`
- Modify: `src/features/supportAccess/ui/components/index.ts`
- Create: `test/features/supportAccess/ui/PermissionPreviewPanel.test.tsx`
- Create: `test/features/supportAccess/ui/PermissionMatrixTable.test.tsx`
- Modify: `test/features/supportAccess/ui/pages/AdmHubPage.test.tsx`

**Step 1: Write failing component tests.**

Test the panel/matrix for:

- `TextField` has `type="email"`, Vietnamese label, inline invalid-email feedback, and a 44px-or-larger primary `Kiểm tra` button;
- loading region uses `aria-live`; forbidden, not-found, inactive-target and generic retryable errors render Vietnamese `MessageBar` content;
- known grant renders text and icon status, `indeterminate` renders the M365 coverage limitation, denied is visually and semantically distinct;
- “Xem nguồn gán” opens a source drawer containing actual assignment principal, set, scope and parsing issue; it does not open `AuditHistoryPanel` or instantiate `MockAuditRepository`;
- no entity selector appears when the registry is empty;
- mobile uses stacked result cards and a bottom-sheet source view, tablet uses a condensed table plus 50% drawer, desktop uses full table plus right drawer.

**Step 2: Run to confirm failure.**

Run: `npx jest test/features/supportAccess/ui/PermissionPreviewPanel.test.tsx test/features/supportAccess/ui/PermissionMatrixTable.test.tsx --runInBand`

Expected: failure because current components use hard-coded matrix scopes and the unrelated mock audit history.

**Step 3: Compose only in `AdmHubPage`.**

Where `AdmHubPage` currently creates `AuthorizationService` and `PermissionPreviewPanel`, construct the new service using SharePoint permission repositories and the two support-organization provider adapters. Feed viewer identity/site-admin fallback from the established ADM page context. Do not add this construction to child components.

Before editing `AdmHubPage`, inspect its upstream callers/impact as required by repository workflow, and preserve the user’s existing unrelated working-tree changes.

**Step 4: Render the returned preview result.**

In the panel:

- use a controlled email field and prevent a blank/invalid request;
- show target name/email/state and pastel principal badges;
- show one non-dismissive coverage `MessageBar` when M365 is unavailable;
- retain maximization only for desktop/tablet and use full-width mobile panel.

In the matrix:

- render columns `Mã hành động`, `Kết quả`, `Phạm vi hiệu lực`, `Nguồn gán`, `Vấn đề`, `Thao tác` from `IPermissionPreviewRow`;
- use status badges only for passive status; use an outline action button for opening sources;
- replace the mock audit-history dependency entirely with `PermissionPreviewSourceDrawer`;
- restore focus to the row action that opened the drawer after dismissal.

Implement responsive styles without defining a React component inside another component. At <=768px replace the table with accessible cards; at 769–1024px condense columns; at >=1025px retain the table. Do not make the primary workflow depend on horizontal scrolling.

**Step 5: Re-run component and page tests.**

Run: `npx jest test/features/supportAccess/ui/PermissionPreviewPanel.test.tsx test/features/supportAccess/ui/PermissionMatrixTable.test.tsx test/features/supportAccess/ui/pages/AdmHubPage.test.tsx --runInBand`

Expected: passing, including the existing AdmHubPage behavior outside this panel.

## Task 6: Prepare safe rollout data and complete regression verification

**Files:**

- Modify: `docs/superpowers/specs/2026-08-02-adm-rbac-permission-preview-completion-design.md`
- Create: `docs/superpowers/verification/2026-08-02-adm-rbac-permission-preview-rollout-checklist.md`
- Modify: relevant existing test fixtures under `test/features/supportAccess/` only when required by Tasks 1–5

**Step 1: Write the rollout checklist before release validation.**

Document exact SharePoint administrator actions as deployment prerequisites, not automated application writes:

1. create/activate `adm.permission.view` in `TSS_PermissionActions` using verified internal field names;
2. map it in `TSS_PermissionSetActions` to `ADM_SYS_ADMIN` and explicitly approved coordinator/viewer sets;
3. verify at least one active `ADM_SYS_ADMIN` assignment before disabling reliance on Site Collection Admin bootstrap;
4. verify `TSS_Employees.FullName`, `Email`, active field, TeamMember lookup fields, and RBAC list internal field names in the target site;
5. record the accepted M365 limitation and future tenant approval needed to replace the unavailable provider.

Do not include credentials, tokens, tenant IDs, or unverified list payloads.

**Step 2: Update the design spec with implementation-status boundaries.**

Mark direct User/SupportTeam preview as implementation scope and M365 live expansion as explicitly deferred pending tenant approval. Keep no claim that Ticket/Project/Customer adapters have been implemented.

**Step 3: Run all targeted and feature regressions.**

Run:

```powershell
npx jest test/features/supportAccess/services/PermissionPreviewService.test.ts test/features/supportAccess/ui/PermissionPreviewViewModel.test.ts --runInBand
npx jest test/features/supportAccess --runInBand
npx jest test/features/supportOrganization --runInBand
npx tsc --noEmit
npx gulp bundle --ship
```

Expected: each command exits `0`. Resolve failures inside the stated scope only; do not refactor unrelated dirty files.

**Step 4: Perform visual checkpoints manually.**

Using a user allowed to preview and a target with known direct/team assignments, verify at 375px, 900px and 1440px:

- direct User and SupportTeam sources are independently visible;
- M365 warning remains visible and an M365-impacting action is `Không xác định` rather than falsely denied;
- a user without `adm.permission.view` cannot obtain any target result;
- source drawer presents actual sources and returns focus correctly;
- an inactive target is warned but can be audited.

Record pass/fail, screen size, browser and observed result in the verification checklist.

## Final self-review before handoff

1. Compare implementation against every acceptance case in the approved design spec, especially the two-wave authorization gate and `indeterminate` M365 semantics.
2. Search changed production files for `MockAuditRepository`, hard-coded action lists, fabricated membership arguments, `ensureUser` reads, client-side whole-list assignment filtering, and Ticket/Project/Customer imports. Each must be absent or have a documented non-preview reason.
3. Confirm exported provider interfaces are type-only at cross-feature boundaries and no implementation imports another feature’s private module.
4. Run `git diff --check`; preserve unrelated working-tree changes. Do not stage or commit.
5. Hand off the changed-file list, test command output, rollout prerequisites, and the explicit remaining risk: M365 Group membership is unavailable until tenant consent/configuration is supplied.
