# ADM Domain/Specialization/Technology — Phase 1D Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Do not run `git add`, `git commit`, `git push`, merge, rebase, or create a PR unless the user gives a separate explicit Git instruction.

**Goal:** Cho phép Điều phối viên ADM tạo, sửa, kiểm chứng và giải thích Team Scope `Specialization`/`Technology` từ danh mục SharePoint active thật, đồng thời giữ Ticket production và các luồng TKT/Intake/Reporting chưa kích hoạt hai tiêu chí mới.

**Architecture:** Giữ luồng `Page composition root → Component/Hook/ViewModel → TeamScopeReferenceService/RoutingService → Repository`. `AdmHubPage` tạo và inject nguồn tham chiếu; `TeamScopeFormDialog` và `RoutingSimulatorPanel` không tạo Repository và không đọc SharePoint trực tiếp. Domain chỉ là bộ lọc cha trong selector; `TSS_TeamScopes` tiếp tục lưu contract tổng quát `ScopeType + ScopeValueKey` và không thêm lookup Domain/Chuyên môn/Công nghệ.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, SharePoint REST, Jest 29, `ts-jest`, `react-test-renderer`.

**Spec:** `docs/superpowers/specs/2026-08-24-adm-domain-specialization-gate-0-design.md`

**Requirement overlay:** `.docs/documents/2026-08-24-adm-domain-specialization-srs-change-addendum.md` (`ADM-FR-05`, `ADM-FR-06`, `ADM-FR-10`, `ADM-FL-03`)

## Global Constraints

- Phase 1D chỉ cấu hình và mô phỏng trong ADM; không sửa `TSS_Tickets`, Ticket form, triage, assign/reassign, Intake hoặc Reporting.
- Không đọc `TechnologyKey` từ Ticket production để kích hoạt hai scope mới; activation thực tế thuộc Phase 2.
- `ScopeType = Specialization` lưu canonical active `SpecializationCode`; `ScopeType = Technology` lưu canonical active `TechnologyCode`.
- Domain không phải `ScopeType`; Domain chỉ lọc Chuyên môn, còn Chuyên môn lọc Công nghệ.
- Selector mới chỉ hiển thị record active có toàn bộ chuỗi cha active; không cho nhập code tự do.
- Không thêm lookup field vào `TSS_TeamScopes`.
- `Priority ASC` đứng trước precedence; khi cùng Priority dùng `Project > Customer > Technology > Specialization > Region > SLA/Severity > Default`, sau đó `TeamCode ASC` để thứ tự ổn định.
- Giữ React 17, TypeScript 4.7 và Fluent UI v8; không thêm dependency, UI library hoặc state library.
- Không sửa `src/core`; tái sử dụng `Modal`, trạng thái loading/error/empty và accessibility contract hiện có.
- Nhãn UI phải là tiếng Việt; `SLA`, `ADM`, `ScopeType` và `ScopeValueKey` là ngoại lệ kỹ thuật đã dùng trong dự án.
- Dialog phải có checkpoint mobile `<=768px`, tablet `769–1024px`, desktop `>=1025px`.
- Trước mọi truy vấn SharePoint, đối chiếu internal field name với `.docs/knowledge/sharepoint/ho-tro-ky-thuat-sharepoint-schema-full.json`; lookup phải `$select` thuộc tính con và `$expand` trường lookup.
- Không dùng `$top >= 5000`; repository đi tiếp bằng `nextLink` qua `ListRepository.getAllItems`.
- Không ghi đè các thay đổi đang có trong worktree, đặc biệt các file Phase 1A/schema test và cấu hình đóng gói không thuộc Phase 1D.
- `TSS_TeamScopes` hiện không có `EffectiveFrom`/`EffectiveTo` trong Gate 0 design và derived list contract. Phase 1D này chỉ dùng `IsActive`; nếu effective dates được yêu cầu lại, dừng execution và tạo contract/schema delta riêng trước khi sửa runtime.

## Execution Gates

Không bắt đầu Task 1 cho đến khi thỏa một trong hai điều kiện:

1. Phase 1B đạt checkpoint repository/service + CRUD ADM + RBAC + audit + dependent dropdown; hoặc
2. Người dùng phê duyệt waiver rõ ràng cho phép Phase 1D tạo read-only Team Scope taxonomy adapter trước khi Phase 1B CRUD hoàn tất.

Trước khi sửa runtime:

- Chạy các test Phase 1A/seed/hardening liên quan và xác nhận 6 Domain, 43 Chuyên môn, 216 Công nghệ đã được seed.
- Re-export hoặc live read-back `TSS_TeamScopes.ScopeType`; snapshot hiện tại vẫn chỉ có `Project/Customer/Technology/Region/SLA/Severity/Default`, nên không được suy ra rằng `Specialization` đã có chỉ từ xác nhận hardening taxonomy.
- Xác nhận version history của `TSS_TeamScopes` đang bật vì màn hình audit hiện đọc SharePoint versions.
- Nếu live `ScopeType` đã có `Specialization`, migration Task 1 phải trả no-op; không ghi lại field.

## File Map

### New files

- `.docs/knowledge/sharepoint/ADM/taxonomy/migrate-adm-team-scope-specialization-choice.js` — dry-run/apply helper additive cho Choice và versioning readiness.
- `test/docs/sharepoint/adm/AdmTeamScopeSpecializationMigration.test.ts` — contract/idempotency/safety test cho helper.
- `src/features/supportOrganization/domain/models/TeamScopeReference.ts` — model option và taxonomy snapshot dùng riêng cho Team Scope.
- `src/features/supportOrganization/domain/policies/TeamScopePrecedencePolicy.ts` — xác định scope hiệu lực và precedence rank.
- `src/features/supportOrganization/repositories/ITeamScopeReferenceRepository.ts` — cổng đọc reference data và canonical taxonomy code.
- `src/features/supportOrganization/repositories/SharePointTeamScopeReferenceRepository.ts` — đọc danh mục active thật và delegate reference data cũ.
- `src/features/supportOrganization/repositories/MockTeamScopeReferenceRepository.ts` — fixture deterministic cho ADM mock/tests.
- `src/features/supportOrganization/services/TeamScopeReferenceService.ts` — selector data và validation/canonicalization dùng chung cho UI/RoutingService.
- `test/features/supportOrganization/repositories/SharePointTeamScopeReferenceRepository.test.ts` — OData, mapping, active-lineage và pagination tests.
- `test/features/supportOrganization/services/TeamScopeReferenceService.test.ts` — validation/canonicalization tests.
- `test/features/supportOrganization/domain/routing/TeamScopePrecedencePolicy.test.ts` — precedence contract tests.
- `test/features/supportOrganization/ui/useTeamScopeReferenceData.test.ts` — hook loading/error/empty/cascade/hydration tests.

### Existing files to modify

- `src/features/supportOrganization/domain/models/TeamScope.ts`
- `src/features/supportOrganization/domain/models/RoutingContext.ts`
- `src/features/supportOrganization/domain/models/index.ts`
- `src/features/supportOrganization/domain/policies/index.ts`
- `src/features/supportOrganization/constants/index.ts`
- `src/features/supportOrganization/repositories/ITeamScopeRepository.ts`
- `src/features/supportOrganization/repositories/SharePointTeamScopeRepository.ts`
- `src/features/supportOrganization/repositories/MockTeamScopeRepository.ts`
- `src/features/supportOrganization/services/RoutingService.ts`
- `src/features/supportOrganization/domain/policies/TeamScopeMatcher.ts`
- `src/features/supportOrganization/domain/policies/RoutingConflictDetector.ts`
- `src/features/supportOrganization/ui/hooks/useTeamScopeReferenceData.ts`
- `src/features/supportOrganization/ui/components/TeamScopeFormDialog.tsx`
- `src/features/supportOrganization/ui/components/TeamScopeListPanel.tsx`
- `src/features/supportOrganization/ui/viewModels/RoutingSimulatorViewModel.ts`
- `src/features/supportOrganization/ui/components/RoutingSimulatorPanel.tsx`
- `src/features/supportOrganization/ui/components/SupportTeamMasterDetailPanel.tsx`
- `src/features/supportOrganization/pages/AdmHubPage.tsx`
- `test/features/supportOrganization/domain/routing/RoutingPriorityPolicy.test.ts`
- `test/features/supportOrganization/domain/routing/TeamScopeMatcher.test.ts`
- `test/features/supportOrganization/domain/routing/RoutingConflictDetector.test.ts`
- `test/features/supportOrganization/repositories/MockTeamScopeRepository.test.ts`
- `test/features/supportOrganization/services/RoutingService.test.ts`
- `test/features/supportOrganization/ui/TeamScopeFormDialog.test.ts`
- `test/features/supportOrganization/ui/TeamScopeListPanel.test.ts`
- `test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts`
- `test/features/supportOrganization/pages/AdmHubPage.test.ts`
- `.docs/knowledge/sharepoint/ADM/taxonomy/README.md`
- `.docs/knowledge/chat/adm-domain-specialization/summary.md`

---

### Task 1: Guard and verify the additive `Specialization` Choice migration

**Files:**

- Create: `.docs/knowledge/sharepoint/ADM/taxonomy/migrate-adm-team-scope-specialization-choice.js`
- Create: `test/docs/sharepoint/adm/AdmTeamScopeSpecializationMigration.test.ts`
- Modify: `.docs/knowledge/sharepoint/ADM/taxonomy/README.md`

**Interfaces:**

- Consumes: live metadata of list `TSS_TeamScopes`, field `ScopeType`, and `EnableVersioning`.
- Produces: `TEAM_SCOPE_SPECIALIZATION_MIGRATION_ID`, `buildTeamScopeMigrationPlan(state)`, `inspectTeamScopeReadiness(options)`, and `migrateTeamScopeSpecializationChoice(options)`.

- [ ] **Step 1: Write the failing contract tests**

```ts
expect(migration.TEAM_SCOPE_SPECIALIZATION_MIGRATION_ID)
  .toBe('20260825-adm-team-scope-specialization-v1');
expect(migration.REQUIRED_SCOPE_CHOICES).toEqual([
  'Project', 'Customer', 'Technology', 'Specialization',
  'Region', 'SLA', 'Severity', 'Default',
]);
expect(migration.buildTeamScopeMigrationPlan({
  listExists: true,
  fieldType: 'Choice',
  choices: ['Project', 'Customer', 'Technology', 'Region', 'SLA', 'Severity', 'Default'],
  enableVersioning: true,
})).toMatchObject({
  conflicts: [],
  operations: [{ kind: 'append-choice', value: 'Specialization' }],
});
```

Add cases for wrong field type, missing list/field, preserving unknown compatible legacy choices, versioning disabled, exact apply confirmation, final no-op, and no references to `TSS_Tickets`.

- [ ] **Step 2: Run the focused test and verify red**

Run:

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/adm/AdmTeamScopeSpecializationMigration.test.ts --runInBand
```

Expected: FAIL because the helper does not exist.

- [ ] **Step 3: Implement read-only inspection and deterministic planning**

The default call must issue GET requests only and return the original choice array plus the exact append operation. `Specialization` already present must yield `operations: []` and `alreadyCompliant: true`.

```js
const APPLY_CONFIRMATION = 'APPLY_20260825_ADM_TEAM_SCOPE_SPECIALIZATION_V1';

function nextChoices(currentChoices) {
  return currentChoices.includes('Specialization')
    ? [...currentChoices]
    : [...currentChoices, 'Specialization'];
}
```

- [ ] **Step 4: Implement guarded additive apply and verification**

Apply must require the exact token, preserve every existing choice, update only `ScopeType.Choices`, optionally enable version history only when the readiness plan explicitly contains that operation, then re-read list/field metadata. Wrong type or missing objects is a stop condition, never a create/delete/rename operation.

- [ ] **Step 5: Run the focused test and document the operator flow**

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/adm/AdmTeamScopeSpecializationMigration.test.ts --runInBand
```

Expected: PASS. Document dry-run, guarded apply, expected no-op and read-back evidence. Do not claim live apply until the returned verification is compliant.

- [ ] **Step 6: Prepare a review boundary**

Suggested commit message only: `feat(adm): add guarded specialization scope migration`. Do not run Git mutation commands without explicit user approval.

---

### Task 2: Extend the routing domain contract and make precedence explicit

**Files:**

- Modify: `src/features/supportOrganization/domain/models/TeamScope.ts`
- Modify: `src/features/supportOrganization/domain/models/RoutingContext.ts`
- Modify: `src/features/supportOrganization/domain/models/index.ts`
- Modify: `src/features/supportOrganization/constants/index.ts`
- Create: `src/features/supportOrganization/domain/policies/TeamScopePrecedencePolicy.ts`
- Modify: `src/features/supportOrganization/domain/policies/index.ts`
- Create: `test/features/supportOrganization/domain/routing/TeamScopePrecedencePolicy.test.ts`
- Modify: `test/features/supportOrganization/domain/routing/RoutingPriorityPolicy.test.ts`

**Interfaces:**

- Produces: `ScopeType` including `Specialization`, `ITicketRoutingContext.specializationKey`, `ROUTING_SCOPE_PRECEDENCE`, `TeamScopePrecedencePolicy.getDecisiveScope(scopes)`, and decision fields on `ITeamMatchScore`.
- Consumed by: Tasks 4, 6, and 7.

- [ ] **Step 1: Write failing contract tests**

```ts
expect(SCOPE_TYPE_LABELS.Specialization).toBe('Chuyên môn');
expect(ROUTING_PRIORITY_SUGGESTIONS).toEqual({
  Project: 10,
  Customer: 20,
  Technology: 30,
  Specialization: 40,
  Region: 50,
  SLA: 60,
  Severity: 60,
  Default: 999,
});
expect(ROUTING_SCOPE_PRECEDENCE).toEqual({
  Project: 0,
  Customer: 1,
  Technology: 2,
  Specialization: 3,
  Region: 4,
  SLA: 5,
  Severity: 5,
  Default: 6,
});
```

Test `getDecisiveScope` with: smaller Priority winning first; same Priority Technology winning over Specialization; SLA and Severity sharing a rank; stable type/key fallback inside a single team.

- [ ] **Step 2: Run the domain tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/domain/routing/TeamScopePrecedencePolicy.test.ts test/features/supportOrganization/domain/routing/RoutingPriorityPolicy.test.ts --runInBand
```

Expected: FAIL because `Specialization` and the precedence policy are missing.

- [ ] **Step 3: Extend the exact domain types**

```ts
export type ScopeType =
  | 'Project'
  | 'Customer'
  | 'Technology'
  | 'Specialization'
  | 'Region'
  | 'SLA'
  | 'Severity'
  | 'Default';

export interface ITicketRoutingContext {
  region?: string;
  customerKey?: string;
  projectKey?: string;
  technologyKey?: string;
  specializationKey?: string;
  slaKey?: string;
  severity?: string;
}
```

Extend `ITeamMatchScore` with required `effectiveScopeType: ScopeType` and `precedenceRank: number`. Default fallbacks use `Default` and rank `6`.

- [ ] **Step 4: Implement the pure precedence policy**

`getDecisiveScope` must sort a copy, never mutate input. Sort by `priority ASC`, `ROUTING_SCOPE_PRECEDENCE[scopeType] ASC`, then `scopeType`, `scopeValueKey`, and `id` for a stable result inside one team.

- [ ] **Step 5: Run the focused tests and TypeScript consumers**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/domain/routing/TeamScopePrecedencePolicy.test.ts test/features/supportOrganization/domain/routing/RoutingPriorityPolicy.test.ts --runInBand
```

Expected: PASS; compile errors in downstream fixtures are expected until Tasks 6–7 update their `ITeamMatchScore` objects.

- [ ] **Step 6: Prepare a review boundary**

Suggested commit message only: `feat(adm): define specialization routing precedence`.

---

### Task 3: Add the active taxonomy reference repository

**Files:**

- Create: `src/features/supportOrganization/domain/models/TeamScopeReference.ts`
- Create: `src/features/supportOrganization/repositories/ITeamScopeReferenceRepository.ts`
- Create: `src/features/supportOrganization/repositories/SharePointTeamScopeReferenceRepository.ts`
- Create: `src/features/supportOrganization/repositories/MockTeamScopeReferenceRepository.ts`
- Create: `test/features/supportOrganization/repositories/SharePointTeamScopeReferenceRepository.test.ts`

**Interfaces:**

- Consumes: `CatalogLookupRepository` structurally for existing Project/Customer/Region/SLA/Severity options and SharePoint lists `TSS_Domains`, `TSS_Specializations`, `TSS_Technologies` for taxonomy options.
- Produces: `ITeamScopeTaxonomySnapshot`, `getLegacyOptions(scopeType)`, `getActiveTaxonomy()`, and `resolveActiveTaxonomyValue(scopeType, code)`.

- [ ] **Step 1: Define models and write failing repository tests**

```ts
export interface ITeamScopeReferenceOption {
  key: string;
  text: string;
}

export interface ITeamScopeSpecializationOption extends ITeamScopeReferenceOption {
  id: number;
  domainId: number;
  domainCode: string;
}

export interface ITeamScopeTechnologyOption extends ITeamScopeReferenceOption {
  id: number;
  specializationId: number;
  specializationCode: string;
  domainCode: string;
}

export interface ITeamScopeTaxonomySnapshot {
  domains: ReadonlyArray<ITeamScopeReferenceOption & { id: number }>;
  specializations: ReadonlyArray<ITeamScopeSpecializationOption>;
  technologies: ReadonlyArray<ITeamScopeTechnologyOption>;
}
```

Mock REST results must include inactive records and an active child with inactive/missing parent. Assert the repository returns only active, valid lineages and returns canonical uppercase codes.

- [ ] **Step 2: Pin exact SharePoint queries**

Tests must assert:

```ts
select: ['Id', 'Title', 'DomainCode', 'SortOrder', 'IsActive']
select: ['Id', 'Title', 'SpecializationCode', 'DomainId/Id', 'SortOrder', 'IsActive']
expand: ['DomainId']
select: ['Id', 'Title', 'TechnologyCode', 'SpecializationId/Id', 'SortOrder', 'IsActive']
expand: ['SpecializationId']
```

Do not select a lookup field without a child property. Use `getAllItems` so `nextLink` is honored.

- [ ] **Step 3: Run the repository test and verify red**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/repositories/SharePointTeamScopeReferenceRepository.test.ts --runInBand
```

Expected: FAIL because repository/models do not exist.

- [ ] **Step 4: Implement mapping, lineage validation and stable sorting**

Build `domainById` and `specializationById` maps after filtering active parents. An active child whose parent is absent/inactive must make `getActiveTaxonomy()` reject with a Vietnamese data-integrity error naming the list and item code; do not silently expose orphan data. Sort by `SortOrder ASC`, then Vietnamese title, then code.

- [ ] **Step 5: Implement canonical resolution**

```ts
resolveActiveTaxonomyValue(
  scopeType: 'Specialization' | 'Technology',
  code: string,
): Promise<ITeamScopeSpecializationOption | ITeamScopeTechnologyOption | null>;
```

Compare trimmed codes case-insensitively, but return the stored canonical `key`. Domain is returned only as metadata and is never a saved Team Scope value.

- [ ] **Step 6: Implement deterministic mock data and run tests**

The mock must include at least two Domains, two Chuyên môn, and two Công nghệ so cascade and precedence tests do not rely on production data.

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/repositories/SharePointTeamScopeReferenceRepository.test.ts --runInBand
```

Expected: PASS.

- [ ] **Step 7: Prepare a review boundary**

Suggested commit message only: `feat(adm): read active routing taxonomy`.

---

### Task 4: Centralize selector data and enforce canonical active codes in the service layer

**Files:**

- Create: `src/features/supportOrganization/services/TeamScopeReferenceService.ts`
- Create: `test/features/supportOrganization/services/TeamScopeReferenceService.test.ts`
- Modify: `src/features/supportOrganization/repositories/ITeamScopeRepository.ts`
- Modify: `src/features/supportOrganization/repositories/SharePointTeamScopeRepository.ts`
- Modify: `src/features/supportOrganization/repositories/MockTeamScopeRepository.ts`
- Modify: `src/features/supportOrganization/services/RoutingService.ts`
- Modify: `test/features/supportOrganization/services/RoutingService.test.ts`
- Modify: `test/features/supportOrganization/repositories/MockTeamScopeRepository.test.ts`

**Interfaces:**

- Consumes: `ITeamScopeReferenceRepository` from Task 3.
- Produces: `TeamScopeReferenceService.load(scopeType)`, `loadTaxonomy()`, `canonicalizeScopeValue(scopeType, value)`, and public `ITeamScopeRepository.getScopeById(id)`.

- [ ] **Step 1: Write failing reference-service tests**

Cover:

```ts
await expect(service.canonicalizeScopeValue('Specialization', ' sys-srv-os '))
  .resolves.toBe('SYS-SRV-OS');
await expect(service.canonicalizeScopeValue('Technology', 'inactive-code'))
  .rejects.toThrow('Công nghệ không tồn tại hoặc đã ngừng hoạt động.');
await expect(service.canonicalizeScopeValue('Default', undefined))
  .resolves.toBeUndefined();
```

Project/Customer/Region/SLA/Severity remain on their existing option source and normalization rules; only taxonomy types get the active-code hard gate in this task.

- [ ] **Step 2: Write failing RoutingService tests**

Assert create and update both persist canonical codes, inactive values are rejected before `addScope`/`updateScope`, and an update merges the stored scope before validating a partial payload.

```ts
expect(scopeRepo.addScope).toHaveBeenCalledWith(expect.objectContaining({
  scopeType: 'Specialization',
  scopeValueKey: 'SYS-SRV-OS',
}));
```

- [ ] **Step 3: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/services/TeamScopeReferenceService.test.ts test/features/supportOrganization/services/RoutingService.test.ts --runInBand
```

Expected: FAIL because the service and repository method are missing.

- [ ] **Step 4: Implement the service and make `RoutingService` depend on it**

```ts
constructor(
  private readonly scopeRepo: ITeamScopeRepository,
  private readonly teamRepo: ISupportTeamRepository,
  private readonly referenceService: TeamScopeReferenceService,
) {}
```

Replace sync-only `normalizeScope` use in create/update with an async path that trims the value, canonicalizes taxonomy codes, normalizes Region, validates Priority, then checks conflicts. No taxonomy scope can be saved when the reference service is absent.

- [ ] **Step 5: Expose `getScopeById` consistently**

Move the current private SharePoint method to the public repository contract; add the mock implementation. `updateTeamScope` must load the existing scope, merge it with the partial update, validate the merged object, then persist only the normalized changed fields.

- [ ] **Step 6: Run focused service/repository tests**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/services/TeamScopeReferenceService.test.ts test/features/supportOrganization/services/RoutingService.test.ts test/features/supportOrganization/repositories/MockTeamScopeRepository.test.ts --runInBand
```

Expected: PASS.

- [ ] **Step 7: Prepare a review boundary**

Suggested commit message only: `feat(adm): validate active team scope codes`.

---

### Task 5: Add the Domain → Chuyên môn → Công nghệ selector to the Team Scope dialog

**Files:**

- Modify: `src/features/supportOrganization/ui/hooks/useTeamScopeReferenceData.ts`
- Create: `test/features/supportOrganization/ui/useTeamScopeReferenceData.test.ts`
- Modify: `src/features/supportOrganization/ui/components/TeamScopeFormDialog.tsx`
- Modify: `test/features/supportOrganization/ui/TeamScopeFormDialog.test.ts`

**Interfaces:**

- Consumes: injected `TeamScopeReferenceService` and taxonomy models from Tasks 3–4.
- Produces: hook state for loading/error/empty/retry, selected Domain/Chuyên môn parents, filtered value options and edit hydration.

- [ ] **Step 1: Write hook tests for dependent data**

Test these transitions:

- `Specialization`: load Domain, choose Domain, show only its active Chuyên môn.
- `Technology`: choose Domain, then Chuyên môn, show only its active Công nghệ.
- Editing `TechnologyCode`: reverse-resolve and preselect its Chuyên môn and Domain.
- Changing Domain clears Chuyên môn and `scopeValueKey`; changing Chuyên môn clears Công nghệ.
- Load error shows retry; empty active result stays empty and does not enable Save.
- Switching away from taxonomy clears parent selections and ignores stale async results.

- [ ] **Step 2: Run hook tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/useTeamScopeReferenceData.test.ts --runInBand
```

Expected: FAIL because the hook still accepts `CatalogLookupRepository` and has no cascade state.

- [ ] **Step 3: Refactor the hook around an injected service**

```ts
export interface ITeamScopeReferenceDataResult {
  valueOptions: IDropdownOption[];
  domainOptions: IDropdownOption[];
  specializationOptions: IDropdownOption[];
  selectedDomainCode?: string;
  selectedSpecializationCode?: string;
  isLoading: boolean;
  error?: Error;
  isEmpty: boolean;
  selectDomain(code?: string): void;
  selectSpecialization(code?: string): void;
  retry(): void;
}

export type UseTeamScopeReferenceData = (
  scopeType: ScopeType,
  currentValue: string,
  service: TeamScopeReferenceService,
) => ITeamScopeReferenceDataResult;
```

Export `const useTeamScopeReferenceData: UseTeamScopeReferenceData` and implement exactly the load/cancel, parent hydration, clearing and retry transitions pinned in Step 1; the hook must never construct a Repository.

- [ ] **Step 4: Write dialog tests before changing JSX**

Assert the scope dropdown contains exact labels `Theo công nghệ` and `Theo chuyên môn`, and does not contain `Theo Domain`. For taxonomy types, assert `allowFreeform={false}` and Save payload contains only canonical `ScopeValueKey`, not Domain/lookup IDs.

```ts
expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
  scopeType: 'Technology',
  scopeValueKey: 'SYS-SRV-OS-LINUX',
}));
```

- [ ] **Step 5: Update the dialog UI and validation**

Add `Specialization` and restore `Technology` in `SCOPE_TYPE_OPTIONS`. Render:

- Domain dropdown for `Specialization` and `Technology`.
- Chuyên môn dropdown as the saved value for `Specialization`.
- Chuyên môn parent dropdown plus Công nghệ saved-value dropdown for `Technology`.
- Spinner while loading, visible Vietnamese error plus Retry action, empty state text, and disabled/loading Save.
- No `TextField` or freeform ComboBox for taxonomy codes.

The Domain dropdown is a filter only; never include it in `onSave`.

- [ ] **Step 6: Add three responsive checkpoints**

Use existing Fluent Stack/CSS patterns: mobile fields stack one column; tablet may use a two-column parent/value row when readable; desktop keeps the compact two-column row. Add stable `data-layout="mobile|tablet|desktop"` or equivalent testable class and keep labels/errors in DOM at all breakpoints.

```ts
it.each([
  ['mobile', ResponsiveMode.small],
  ['tablet', ResponsiveMode.medium],
  ['desktop', ResponsiveMode.large],
])('renders taxonomy selectors at %s', (_name, mode) => { /* exact assertions */ });
```

- [ ] **Step 7: Run hook and dialog tests**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/useTeamScopeReferenceData.test.ts test/features/supportOrganization/ui/TeamScopeFormDialog.test.ts --runInBand
```

Expected: PASS.

- [ ] **Step 8: Prepare a review boundary**

Suggested commit message only: `feat(adm): add taxonomy team scope selectors`.

---

### Task 6: Implement Specialization matching and the approved deterministic precedence

**Files:**

- Modify: `src/features/supportOrganization/domain/policies/TeamScopeMatcher.ts`
- Modify: `src/features/supportOrganization/domain/policies/RoutingConflictDetector.ts`
- Modify: `test/features/supportOrganization/domain/routing/TeamScopeMatcher.test.ts`
- Modify: `test/features/supportOrganization/domain/routing/RoutingConflictDetector.test.ts`

**Interfaces:**

- Consumes: `specializationKey`, `TeamScopePrecedencePolicy`, `ROUTING_SCOPE_PRECEDENCE`.
- Produces: ranked teams carrying `effectiveScopeType` and `precedenceRank`, plus conflict reasoning based on Priority/precedence rather than aggregate score alone.

- [ ] **Step 1: Write matcher tests for the new scope**

```ts
expect(TeamScopeMatcher.matchAndRankTeams(teams, scopes, {
  specializationKey: 'SYS-SRV-OS',
})[0]).toMatchObject({
  teamCode: 'TEAM-SPECIALIZATION',
  effectiveScopeType: 'Specialization',
  precedenceRank: 3,
  matchReasons: ['Khớp Chuyên môn: SYS-SRV-OS'],
});
```

Add negative mismatch and inactive scope cases.

- [ ] **Step 2: Write exact precedence tests**

Cover:

- smaller Priority wins even when its type has lower precedence;
- same Priority Technology beats Specialization;
- same Priority Specialization beats Region;
- SLA and Severity share the same precedence rank;
- same Priority/rank is ordered by `TeamCode ASC`;
- multiple matches in one team use the decisive scope at the smallest Priority, not the aggregate score.

- [ ] **Step 3: Update conflict tests before implementation**

Specific top teams with equal Priority and equal precedence remain a semantic conflict requiring manual dispatch, but their returned order is deterministic by TeamCode. A different precedence is not a conflict even when total display scores match. Update test fixtures with `effectiveScopeType` and `precedenceRank`.

- [ ] **Step 4: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/domain/routing/TeamScopeMatcher.test.ts test/features/supportOrganization/domain/routing/RoutingConflictDetector.test.ts --runInBand
```

Expected: FAIL on missing Specialization branch/decision fields and old score-based comparison.

- [ ] **Step 5: Implement matching and comparison**

Add:

```ts
case 'Specialization':
  return context.specializationKey && scope.scopeValueKey === context.specializationKey
    ? `Khớp Chuyên môn: ${scope.scopeValueKey}`
    : undefined;
```

For each team, compute all matched scopes for explanation/score, call `TeamScopePrecedencePolicy.getDecisiveScope(matchedScopes)`, and derive `highestPriority`, `effectiveScopeType`, and `precedenceRank` from that one scope. Sort by those fields then TeamCode; `totalScore` remains display information and must not override the approved precedence.

- [ ] **Step 6: Update conflict detection and messages**

Use equality of `highestPriority` and `precedenceRank` for a semantic tie. The message must include Priority, the Vietnamese scope label and note that TeamCode only stabilized display order; do not describe total score as the primary decision contract.

- [ ] **Step 7: Run routing tests**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/domain/routing --runInBand
```

Expected: PASS.

- [ ] **Step 8: Prepare a review boundary**

Suggested commit message only: `feat(adm): match specialization scopes deterministically`.

---

### Task 7: Extend the ADM routing simulator without activating Ticket production

**Files:**

- Modify: `src/features/supportOrganization/ui/viewModels/RoutingSimulatorViewModel.ts`
- Modify: `src/features/supportOrganization/ui/components/RoutingSimulatorPanel.tsx`
- Modify: `test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts`

**Interfaces:**

- Consumes: `TeamScopeReferenceService`, `specializationKey`, `technologyKey`, matcher decision fields.
- Produces: real master-data presets/selectors and explanation of Priority → precedence → TeamCode.

- [ ] **Step 1: Write failing ViewModel/panel tests**

Assert:

- active `Technology` and `Specialization` Team Scopes are included in presets;
- selecting a specialization preset sets `{ specializationKey: code }`;
- selecting a technology preset sets `{ technologyKey: code }`;
- manual single-scope and full-context modes use dependent dropdowns, not free text, for the two taxonomy types;
- loading/error/empty/retry states are visible;
- result explanation includes effective Priority, Vietnamese scope type, precedence and TeamCode tie-break;
- no Ticket repository or Ticket field is read/written.

- [ ] **Step 2: Run simulator tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts --runInBand
```

Expected: FAIL because Technology presets are currently excluded and `Specialization` does not exist.

- [ ] **Step 3: Extend ViewModel context mapping and reference state**

```ts
export type ManualRoutingScopeType = Exclude<ScopeType, 'Default'>;

const CONTEXT_KEY_BY_SCOPE_TYPE: Record<ManualRoutingScopeType, keyof ITicketRoutingContext> = {
  Project: 'projectKey',
  Customer: 'customerKey',
  Technology: 'technologyKey',
  Specialization: 'specializationKey',
  Region: 'region',
  SLA: 'slaKey',
  Severity: 'severity',
};
```

Inject the same `TeamScopeReferenceService` used by the form. Load taxonomy once per simulator session; expose immutable options and parent selections through ViewModel methods.

- [ ] **Step 4: Include taxonomy presets**

Remove the existing `scope.scopeType === 'Technology'` exclusion. `createScopePreset` must create a context for every non-Default active scope with a value. Preserve Default/no-match/manual system presets.

- [ ] **Step 5: Replace taxonomy free-text inputs**

Render Domain → Chuyên môn for `Specialization`, and Domain → Chuyên môn → Công nghệ for `Technology`. Keep current TextField/Region dropdown behavior for legacy scope types. Domain remains filter-only.

- [ ] **Step 6: Update deterministic explanations**

`formatMatchedScope` and the result header must distinguish display score from decision order. Show: `Độ ưu tiên hiệu lực`, `Loại phạm vi quyết định`, `Thứ tự loại phạm vi`, and TeamCode stable ordering. Do not claim the simulator is production Ticket routing.

- [ ] **Step 7: Run simulator tests**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts --runInBand
```

Expected: PASS.

- [ ] **Step 8: Prepare a review boundary**

Suggested commit message only: `feat(adm): simulate specialization and technology scopes`.

---

### Task 8: Wire dependencies, preserve audit, and complete Phase 1D regression coverage

**Files:**

- Modify: `src/features/supportOrganization/pages/AdmHubPage.tsx`
- Modify: `src/features/supportOrganization/ui/components/SupportTeamMasterDetailPanel.tsx`
- Modify: `src/features/supportOrganization/ui/components/TeamScopeListPanel.tsx`
- Modify: `test/features/supportOrganization/pages/AdmHubPage.test.ts`
- Modify: `test/features/supportOrganization/ui/TeamScopeListPanel.test.ts`
- Modify: `.docs/knowledge/chat/adm-domain-specialization/summary.md`

**Interfaces:**

- Consumes: SharePoint/mock reference repositories and `TeamScopeReferenceService`.
- Produces: one composition root for form/service/simulator, visible labels/filtering/audit for new scope types, and final Phase 1D evidence.

- [ ] **Step 1: Write the composition tests**

In live mode, assert `AdmHubPage` constructs `SharePointTeamScopeReferenceRepository`; in mock mode, assert it constructs `MockTeamScopeReferenceRepository`. Assert the same `TeamScopeReferenceService` instance is passed to `RoutingService`, `RoutingSimulatorViewModel`, and the Team Scope editor path.

- [ ] **Step 2: Move repository construction out of components**

Create dependencies only inside the existing `AdmHubPage` `useMemo` composition blocks. Add a `referenceService` prop through `SupportTeamMasterDetailPanel → TeamScopeListPanel → TeamScopeFormDialog`. Remove `new CatalogLookupRepository(context)` from `TeamScopeFormDialog`.

- [ ] **Step 3: Verify list/filter/audit behavior**

Add tests that `SCOPE_TYPE_LABELS` renders `Chuyên môn`/`Công nghệ`, filter options include both, and `AuditHistoryViewModel.open` receives `TSS_TeamScopes` plus the existing field dictionary. Create/update/deactivate continue to use SharePoint list version history; do not add writes to `src/core` or a duplicate audit list.

- [ ] **Step 4: Run the complete focused Phase 1D suite**

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/adm/AdmTeamScopeSpecializationMigration.test.ts test/features/supportOrganization/domain/routing test/features/supportOrganization/repositories/SharePointTeamScopeReferenceRepository.test.ts test/features/supportOrganization/repositories/MockTeamScopeRepository.test.ts test/features/supportOrganization/services/TeamScopeReferenceService.test.ts test/features/supportOrganization/services/RoutingService.test.ts test/features/supportOrganization/ui/useTeamScopeReferenceData.test.ts test/features/supportOrganization/ui/TeamScopeFormDialog.test.ts test/features/supportOrganization/ui/TeamScopeListPanel.test.ts test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts test/features/supportOrganization/pages/AdmHubPage.test.ts --runInBand
```

Expected: PASS. The project warning `TS151001` may appear and is not a Phase 1D failure.

- [ ] **Step 5: Run the production build**

```powershell
npm run build
```

Expected: SPFx production bundle and package complete without TypeScript/build errors. Do not modify lockfile, Node version, Gulp configuration or package solution settings to make the build pass.

- [ ] **Step 6: Run boundary and change-impact checks**

```powershell
git diff --name-only
rg -n -S "specializationKey|Specialization|Technology" src/features/tickets src/features/intakeRequest src/features/reporting
```

Expected: no changed files under Ticket/Intake/Reporting and no new production activation path. Run GitNexus `detect_changes` with `repo: "ctin-tss"` and `scope: "unstaged"`; review direct supportOrganization consumers and treat unrelated deep graph fan-out as non-evidence until confirmed by source.

- [ ] **Step 7: Perform responsive/accessibility checkpoints**

Verify at representative widths `375`, `900`, and `1440`:

- labels remain visible;
- cascade fields do not overlap or clip;
- keyboard focus is visible;
- loading/error/empty and retry are reachable;
- Save is disabled while taxonomy data is unavailable;
- icon-only controls retain accessible names;
- status is communicated by text, not color alone.

- [ ] **Step 8: Update local task memory after verification**

Record separately:

- implementation/test/build status;
- live SharePoint Choice/versioning read-back status;
- whether Phase 1B checkpoint or waiver was used;
- explicit statement that Ticket production remains inactive until Phase 2.

- [ ] **Step 9: Prepare the final review boundary**

Suggested commit message only: `feat(adm): complete team scope routing foundation`. Do not stage or commit without a new explicit Git instruction.

## Final Acceptance Checklist

- [ ] ADM creates `Specialization` Team Scope from active real master data.
- [ ] ADM creates `Technology` Team Scope from active real master data.
- [ ] Domain is visible only as a selector filter and is never persisted as a Team Scope.
- [ ] `ScopeValueKey` contains the canonical active `SpecializationCode` or `TechnologyCode`.
- [ ] Inactive/orphan taxonomy records cannot be selected or saved.
- [ ] Service rejects forged/free-text inactive taxonomy codes even if UI is bypassed.
- [ ] Priority, precedence, semantic conflict and TeamCode ordering are deterministic and explained.
- [ ] Simulator supports both new types without using Ticket production data.
- [ ] Team Scope audit history still shows create/update/deactivate field changes.
- [ ] Mobile/tablet/desktop checkpoints pass.
- [ ] Focused Jest suite and production build pass.
- [ ] No Ticket, Intake or Reporting runtime files are changed.

## Self-Review Notes

- Spec coverage: `ADM-FR-05`, `ADM-FR-06`, `ADM-FR-10`, `ADM-FL-03`, Gate 0 routing contract and Phase 1D acceptance all map to Tasks 1–8.
- Scope boundary: Domain scope, Ticket activation, Employee Capability matching, Ticket field migration/backfill and Reporting remain excluded.
- Known contract resolution: effective dates are not added because Gate 0 and the derived `TSS_TeamScopes` contract do not define their physical fields; execution must stop for a new contract delta if that requirement is revived.
- Type consistency: `Specialization`, `specializationKey`, `effectiveScopeType`, `precedenceRank`, `TeamScopeReferenceService` and repository method names are defined before downstream tasks consume them.
