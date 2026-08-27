# ADM Employee Capability Matrix — Phase 1C Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Do not run `git add`, `git commit`, `git push`, merge, rebase, or create a PR unless the user gives a separate explicit Git instruction.

**Goal:** Thêm tab ADM `Ma trận năng lực` quản lý capability có cấu trúc từ `TSS_EmployeeCapabilities`, dùng SharePoint source chính thức, RBAC `adm.team.manage`, audit version history và không thay đổi Ticket runtime.

**Architecture:** `AdmHubPage` là composition root cho `EmployeeCapabilityManagementPanel / EmployeeCapabilityViewModel → EmployeeCapabilityService → IEmployeeCapabilityRepository`. Repository là nơi duy nhất biết SharePoint list/internal field; Service điều phối RBAC, validation, `CapabilityKey` và business rule thuần. Migration schema Phase 1C là helper độc lập, additive/idempotent, dry-run mặc định.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, SharePoint REST, Jest 29, `ts-jest`, `react-test-renderer`.

**Spec:** `docs/superpowers/specs/2026-08-25-adm-employee-capability-phase-1c-design.md`

## Global Constraints

- Chỉ có `adm.team.manage`; không tạo Permission Action/Set mới. System Admin đi qua Permission Set `ADM_SYS_ADMIN` hiện hữu.
- Không sửa `TSS_Tickets`, Ticket form, triage, routing, assign/reassign, Intake hoặc Reporting.
- Không sửa `src/core`; tái sử dụng `ListRepository`, `Modal`, `ConfirmDialog`, `PageState`, `AuditHistoryPanel` và Fluent UI v8.
- SharePoint lookup read phải `$select` child property kèm `$expand`; lookup write dùng numeric `EmployeeIdId`, `SpecializationIdId`, `ProjectIdId`.
- Tên nhân sự hiển thị ưu tiên `TSS_Employees.Title`.
- `CapabilityKey` là `EMP:{EmployeeId}|SP:{SpecializationCode}|RG:{Region}|ROLE:{CapabilityRole}|PRJ:{ProjectCode-or-ALL}`; không dùng `Title` làm khóa quan hệ.
- Region: `Miền Bắc`, `Miền Trung`, `Miền Nam`, `Toàn quốc`; level: `L1`, `L2`, `L3`; role: `Engineer`, `SeniorEngineer`, `Support`, `DomainLead`.
- Identity (Employee, Specialization, Region, CapabilityRole, Project) chỉ nhập khi create. Update chỉ đổi level, dates, status; đổi identity là tạo record mới.
- UI dùng nhãn tiếng Việt, status có text, action button đậm rõ, loading/error-retry/empty/validation summary; breakpoint mobile `<=768px`, tablet `769–1024px`, desktop `>=1025px`.
- Không dùng `$top >= 5000`; dùng `ListRepository.getAllItems` để đi tiếp `nextLink`.
- Không import `staffSkills` mock lên SharePoint, không xóa legacy files không liên quan.
- Không ghi đè thay đổi Phase 1A/1B đang có trong worktree, đặc biệt `AdmHubPage.tsx`, package config và taxonomy files.

---

## File Map

### Create

- `.docs/knowledge/sharepoint/ADM/capabilities/migrate-adm-employee-capability-schema.js` — migration helper browser-console, dry-run/apply/read-back schema.
- `.docs/knowledge/sharepoint/ADM/capabilities/README.md` — operator runbook migration Phase 1C.
- `src/features/supportOrganization/domain/models/EmployeeCapability.ts` — model, draft, reference snapshot và constants capability.
- `src/features/supportOrganization/domain/policies/EmployeeCapabilityPolicy.ts` — `CapabilityKey`, validation dates/identity/lineage.
- `src/features/supportOrganization/repositories/IEmployeeCapabilityRepository.ts` — contract read/write capability và selector references.
- `src/features/supportOrganization/repositories/SharePointEmployeeCapabilityRepository.ts` — SharePoint mapping/query/payload.
- `src/features/supportOrganization/repositories/mocks/EmployeeCapabilityRepositoryMock.ts` — deterministic mock implementation.
- `src/features/supportOrganization/services/EmployeeCapabilityService.ts` — RBAC, validation, uniqueness, mutation orchestration.
- `src/features/supportOrganization/ui/viewModels/EmployeeCapabilityViewModel.ts` — loading/mutation/filter state.
- `src/features/supportOrganization/ui/components/EmployeeCapabilityManagementPanel.tsx` — table/card/filter/audit orchestration.
- `src/features/supportOrganization/ui/components/EmployeeCapabilityFormDialog.tsx` — dependent selectors and form validation.
- `test/docs/sharepoint/adm/AdmEmployeeCapabilitySchemaMigration.test.ts` — migration contract/idempotency/guard checks.
- `test/features/supportOrganization/domain/EmployeeCapabilityPolicy.test.ts` — pure capability rules.
- `test/features/supportOrganization/repositories/SharePointEmployeeCapabilityRepository.test.ts` — OData/payload/mapping tests.
- `test/features/supportOrganization/services/EmployeeCapabilityService.test.ts` — RBAC/reference/uniqueness tests.
- `test/features/supportOrganization/ui/EmployeeCapabilityViewModel.test.ts` — ViewModel state tests.
- `test/features/supportOrganization/ui/EmployeeCapabilityFormDialog.test.ts` — dependent selector/validation tests.
- `test/features/supportOrganization/ui/EmployeeCapabilityManagementPanel.test.tsx` — responsive state/action/audit tests.

### Modify

- `src/features/supportOrganization/domain/models/index.ts` — export Phase 1C model types/constants.
- `src/features/supportOrganization/domain/policies/index.ts` — export capability policy.
- `src/features/supportOrganization/pages/AdmHubPage.tsx` — compose service, register protected tab and panel.
- `test/features/supportOrganization/pages/AdmHubPage.test.ts` — tab visibility/deep-link/composition coverage.
- `.docs/knowledge/chat/adm-domain-specialization/summary.md` — record implementation and verification result after Phase 1C quality gate.

---

### Task 1: Add the guarded `TSS_EmployeeCapabilities` schema migration

**Files:**

- Create: `.docs/knowledge/sharepoint/ADM/capabilities/migrate-adm-employee-capability-schema.js`
- Create: `.docs/knowledge/sharepoint/ADM/capabilities/README.md`
- Create: `test/docs/sharepoint/adm/AdmEmployeeCapabilitySchemaMigration.test.ts`

**Interfaces:**

- Produces: `MIGRATION_ID`, `APPLY_CONFIRMATION`, `SCHEMA_CONTRACT`, `buildMigrationPlan(currentSchema)`, `inspectSchema(get)`, `applySchemaChanges(client, initialSchema)` and `migrateAdmEmployeeCapabilitySchema(options)`.
- Consumes: metadata of prerequisite lists `TSS_Employees`, `TSS_Specializations`, `TSS_Projects` and existing `TSS_EmployeeCapabilities` metadata.

- [ ] **Step 1: Write the migration contract tests**

Create test fixtures with three prerequisite lists carrying stable GUIDs and assert the exact new migration boundary:

```ts
expect(migration.MIGRATION_ID).toBe("20260825-adm-employee-capability-v1");
expect(migration.SCHEMA_CONTRACT.lists.map((item: any) => item.title))
  .toEqual(["TSS_EmployeeCapabilities"]);
expect(JSON.stringify(migration.SCHEMA_CONTRACT))
  .not.toMatch(/TSS_Tickets|TSS_TeamScopes|TSS_Domains|TSS_Technologies/);
```

Assert field contract includes `CapabilityKey` as Text/required/indexed/unique; `EmployeeId` and `SpecializationId` as required indexed lookups; `ProjectId` as optional indexed lookup; the three exact choice arrays; `IsActive`, `EffectiveFrom` and `EffectiveTo` constraints.

- [ ] **Step 2: Run the migration test and verify red**

Run:

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/adm/AdmEmployeeCapabilitySchemaMigration.test.ts --runInBand
```

Expected: FAIL because the migration helper does not exist.

- [ ] **Step 3: Implement pure schema normalization and planning**

Mirror the safe shape of the completed Phase 1A helper without editing it. Define the only managed list and dependencies:

```js
const MIGRATION_ID = "20260825-adm-employee-capability-v1";
const APPLY_CONFIRMATION = "APPLY_20260825_ADM_EMPLOYEE_CAPABILITY_V1";
const PREREQUISITES = ["TSS_Employees", "TSS_Specializations", "TSS_Projects"];

function buildMigrationPlan(currentSchema) {
  // return { migrationId, listsToCreate, fieldsToCreate, fieldsToUpdate, conflicts }
}
```

The plan must stop with a descriptive conflict when a prerequisite list is missing, a lookup GUID differs, a managed field has incompatible type/choice/required/index/unique, or an additive constraint would alter a populated incompatible list. Matching schema returns no operations.

- [ ] **Step 4: Implement inspection, guarded apply and final verification**

Use the Phase 1A helper request pattern: GET list registry and fields during dry-run; require the exact confirmation token before requesting form digest or issuing POST. Apply order is list shell → scalar fields → refresh list IDs → lookup fields → additive field updates → final read-back.

```js
if (!settings.apply) return { migrationId: MIGRATION_ID, applied: false, plan };
if (settings.confirm !== APPLY_CONFIRMATION) {
  throw createMigrationError("ADM_EMPLOYEE_CAPABILITY_CONFIRMATION_REQUIRED", APPLY_CONFIRMATION);
}
```

Write lookup Schema XML with `ShowField="Title"` and target GUID read from the prerequisite metadata. Do not create items, disable constraints, rename or delete anything.

- [ ] **Step 5: Expand tests for idempotency and safety**

Add tests for missing `TSS_Projects`, wrong `CapabilityKey` type, wrong lookup target, changed choice set, dry-run GET-only behavior, rejected wrong confirmation before any POST, ordered lookup creation, final verification and matching-schema no-op.

Run:

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/adm/AdmEmployeeCapabilitySchemaMigration.test.ts --runInBand
```

Expected: PASS.

- [ ] **Step 6: Document the operator flow**

Create the runbook with exact dry-run and guarded apply commands:

```js
await migrateAdmEmployeeCapabilitySchema();
await migrateAdmEmployeeCapabilitySchema({
  apply: true,
  confirm: "APPLY_20260825_ADM_EMPLOYEE_CAPABILITY_V1",
});
```

State that apply is an explicit SharePoint operation, not part of the local code task; expected postcondition is `verificationPlan` empty. Include list, fields, dependency lists, no-op rerun and stop conditions.

- [ ] **Step 7: Prepare a review boundary**

Inspect the diff for this task only. Do not stage or commit. Suggested commit message only: `feat(adm): add employee capability schema migration`.

---

### Task 2: Define the capability domain contract and pure policy

**Files:**

- Create: `src/features/supportOrganization/domain/models/EmployeeCapability.ts`
- Create: `src/features/supportOrganization/domain/policies/EmployeeCapabilityPolicy.ts`
- Modify: `src/features/supportOrganization/domain/models/index.ts`
- Modify: `src/features/supportOrganization/domain/policies/index.ts`
- Create: `test/features/supportOrganization/domain/EmployeeCapabilityPolicy.test.ts`

**Interfaces:**

- Produces: `EmployeeCapabilityRegion`, `EmployeeCapabilityLevel`, `EmployeeCapabilityRole`, `IEmployeeCapability`, `IEmployeeCapabilityDraft`, `IEmployeeCapabilitySnapshot`, `EmployeeCapabilityPolicy`.
- Consumed by: repository, service, ViewModel and form dialog tasks.

- [ ] **Step 1: Write the pure policy tests**

Cover canonical key generation, supported choices, effective-date ordering, active lineage and immutable identity:

```ts
expect(EmployeeCapabilityPolicy.buildCapabilityKey({
  employeeId: 12,
  specializationCode: "NETWORK-ROUTING",
  region: "Miền Bắc",
  capabilityRole: "Engineer",
  projectCode: undefined,
})).toBe("EMP:12|SP:NETWORK-ROUTING|RG:Miền Bắc|ROLE:Engineer|PRJ:ALL");

expect(() => EmployeeCapabilityPolicy.validateEffectivePeriod(
  "2026-08-25T00:00:00.000Z", "2026-08-24T00:00:00.000Z",
)).toThrow("Ngày kết thúc không được trước ngày bắt đầu.");
```

Test `L1/L2/L3`, exact four regions and four roles, inactive employee, inactive specialization, specialization whose parent Domain is inactive, and update attempts that change an existing record identity.

- [ ] **Step 2: Run the policy suite and verify red**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/domain/EmployeeCapabilityPolicy.test.ts --runInBand
```

Expected: FAIL because the model/policy files do not exist.

- [ ] **Step 3: Implement model types and constants**

Use explicit unions, immutable records and selector references:

```ts
export const EMPLOYEE_CAPABILITY_REGIONS = ["Miền Bắc", "Miền Trung", "Miền Nam", "Toàn quốc"] as const;
export const EMPLOYEE_CAPABILITY_LEVELS = ["L1", "L2", "L3"] as const;
export const EMPLOYEE_CAPABILITY_ROLES = ["Engineer", "SeniorEngineer", "Support", "DomainLead"] as const;

export interface IEmployeeCapabilityDraft {
  readonly employeeId: number;
  readonly specializationId: number;
  readonly region: EmployeeCapabilityRegion;
  readonly maxSupportLevel: EmployeeCapabilityLevel;
  readonly capabilityRole: EmployeeCapabilityRole;
  readonly projectId?: number;
  readonly effectiveFrom: string;
  readonly effectiveTo?: string;
  readonly isActive: boolean;
}
```

Expose snapshot references with employee `id/title/isActive`, domain `id/title/isActive`, specialization `id/code/title/domainId/isActive`, project `id/code/title` and capability records.

- [ ] **Step 4: Implement the policy minimally**

Implement static helpers `buildCapabilityKey`, `validateChoiceValues`, `validateEffectivePeriod`, `validateReferenceLineage` and `validateUpdateIdentity`. Return Vietnamese error messages from one policy path so service/UI do not duplicate business rule text.

Use a numeric rank map only for interpreting the max level:

```ts
const LEVEL_RANK: Record<EmployeeCapabilityLevel, number> = { L1: 1, L2: 2, L3: 3 };
```

Do not add candidate matching or assignment methods; those are Phase 2D work.

- [ ] **Step 5: Run the policy suite and verify green**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/domain/EmployeeCapabilityPolicy.test.ts --runInBand
```

Expected: PASS.

- [ ] **Step 6: Prepare a review boundary**

Confirm only the four domain/model files and one focused test changed. Do not stage or commit. Suggested commit message only: `feat(adm): define employee capability policy`.

---

### Task 3: Implement live and mock capability repositories

**Files:**

- Create: `src/features/supportOrganization/repositories/IEmployeeCapabilityRepository.ts`
- Create: `src/features/supportOrganization/repositories/SharePointEmployeeCapabilityRepository.ts`
- Create: `src/features/supportOrganization/repositories/mocks/EmployeeCapabilityRepositoryMock.ts`
- Create: `test/features/supportOrganization/repositories/SharePointEmployeeCapabilityRepository.test.ts`

**Interfaces:**

- Consumes: Phase 1C model types and `ListRepository`.
- Produces: `getSnapshot(): Promise<IEmployeeCapabilitySnapshot>`, `create(draft, capabilityKey): Promise<IEmployeeCapability>`, `update(id, updates): Promise<IEmployeeCapability>`, `getByCapabilityKey(capabilityKey): Promise<IEmployeeCapability | undefined>`.

- [ ] **Step 1: Write exact SharePoint repository tests**

Mock `getAllItems`, `addItem` and `updateItem`. Assert the capability query includes all lookup children and expands them:

```ts
expect(getAllItems).toHaveBeenCalledWith("TSS_EmployeeCapabilities", expect.objectContaining({
  select: expect.arrayContaining([
    "Id", "Title", "CapabilityKey", "EmployeeId/Id", "EmployeeId/Title",
    "SpecializationId/Id", "SpecializationId/Title", "ProjectId/Id", "ProjectId/Title",
    "Region", "MaxSupportLevel", "CapabilityRole", "IsActive", "EffectiveFrom", "EffectiveTo",
  ]),
  expand: ["EmployeeId", "SpecializationId", "ProjectId"],
}));
```

Assert `TSS_Employees` selection includes `Id`, `Title`, `IsTssActive`; specializations select/expand `DomainId/Id` and `DomainId/Title`; projects select `Id`, `ProjectCode`, `ProjectName`, `Title`.

Assert create payload writes only lookup IDs and uses a presentation Title:

```ts
expect(addItem).toHaveBeenCalledWith("TSS_EmployeeCapabilities", expect.objectContaining({
  EmployeeIdId: 12,
  SpecializationIdId: 22,
  ProjectIdId: 35,
  CapabilityKey: "EMP:12|SP:NETWORK-ROUTING|RG:Miền Bắc|ROLE:Engineer|PRJ:PRJ-CRM",
}));
```

- [ ] **Step 2: Run repository tests and verify red**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/repositories/SharePointEmployeeCapabilityRepository.test.ts --runInBand
```

Expected: FAIL because repository files do not exist.

- [ ] **Step 3: Define the repository interface**

Keep all SharePoint names within implementation, not interface:

```ts
export interface IEmployeeCapabilityRepository {
  getSnapshot(): Promise<IEmployeeCapabilitySnapshot>;
  getByCapabilityKey(capabilityKey: string): Promise<IEmployeeCapability | undefined>;
  create(draft: IEmployeeCapabilityDraft, capabilityKey: string): Promise<IEmployeeCapability>;
  update(id: number, updates: Pick<IEmployeeCapabilityDraft,
    "maxSupportLevel" | "effectiveFrom" | "effectiveTo" | "isActive">): Promise<IEmployeeCapability>;
}
```

- [ ] **Step 4: Implement the SharePoint mapper and snapshot**

Extend `ListRepository` using `ENV_TSS_TARGET_SITE_URL`. Map lookup child IDs/titles safely, normalize boolean/date values and build references from three source lists. Filter selector data in memory to active employee and active specialization with active Domain lineage; do not issue `ne` OData filters.

For data writes use a title such as `${employeeTitle} — ${specializationTitle}` and omit `ProjectIdId` when `projectId` is undefined. Do not call `ensureUser`: `EmployeeId` is a SharePoint Lookup, not a Person field.

- [ ] **Step 5: Implement deterministic mock behavior**

Construct references for at least two active employees, two domains, active/inactive specialization lineage and active projects. Return clones, allocate monotonically increasing numeric IDs and throw a Vietnamese duplicate error when `CapabilityKey` exists. Update only the mutable fields specified by the interface.

- [ ] **Step 6: Run repository tests and verify green**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/repositories/SharePointEmployeeCapabilityRepository.test.ts --runInBand
```

Expected: PASS.

- [ ] **Step 7: Prepare a review boundary**

Review query/payload tests and source together. Do not stage or commit. Suggested commit message only: `feat(adm): add employee capability repositories`.

---

### Task 4: Enforce RBAC, references and uniqueness in the capability service

**Files:**

- Create: `src/features/supportOrganization/services/EmployeeCapabilityService.ts`
- Create: `test/features/supportOrganization/services/EmployeeCapabilityService.test.ts`

**Interfaces:**

- Consumes: `IEmployeeCapabilityRepository`, `IAdmActionAuthorizer`, `EmployeeCapabilityPolicy`.
- Produces: `getSnapshot()`, `create(draft)`, `update(id, draft)`, `setActive(id, isActive)`.

- [ ] **Step 1: Write failing service tests**

Use repository/access fakes. Test that every public method invokes `require("adm.team.manage")`; capability create rejects inactive employee, inactive/orphan specialization, unknown project, invalid dates and duplicate key; update rejects changed identity and reloads exactly one snapshot for validation.

```ts
await expect(service.create(validDraft)).rejects.toThrow("Capability đã tồn tại");
expect(repository.getSnapshot).toHaveBeenCalledTimes(1);
expect(repository.create).not.toHaveBeenCalled();
```

Test `setActive` calls `update(id, { isActive })` while preserving current level/effective period, and turns SharePoint unique constraint failures into the same clear duplicate message.

- [ ] **Step 2: Run service tests and verify red**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/services/EmployeeCapabilityService.test.ts --runInBand
```

Expected: FAIL because the service does not exist.

- [ ] **Step 3: Implement the service with a one-snapshot mutation boundary**

Implement each mutation with this sequence:

```ts
this.authorizer.require("adm.team.manage");
const snapshot = await this.repository.getSnapshot();
EmployeeCapabilityPolicy.validateDraft(draft, snapshot);
const capabilityKey = EmployeeCapabilityPolicy.buildCapabilityKey(resolvedIdentity);
```

For create, reject any existing snapshot record with the same key. For update, load the existing record from snapshot, verify identity equality, validate mutable fields and call repository update. For setActive, construct the mutable update from the existing record instead of accepting caller-provided identity fields.

- [ ] **Step 4: Run service tests and verify green**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/services/EmployeeCapabilityService.test.ts --runInBand
```

Expected: PASS.

- [ ] **Step 5: Prepare a review boundary**

Verify the service contains no React, SharePoint list title or internal field name. Do not stage or commit. Suggested commit message only: `feat(adm): enforce employee capability rules`.

---

### Task 5: Add the capability ViewModel and its state contract

**Files:**

- Create: `src/features/supportOrganization/ui/viewModels/EmployeeCapabilityViewModel.ts`
- Create: `test/features/supportOrganization/ui/EmployeeCapabilityViewModel.test.ts`

**Interfaces:**

- Consumes: `EmployeeCapabilityService` public methods.
- Produces: read-only `snapshot`, `isLoading`, `isSaving`, `changingStatusId`, `errorMessage`, `load()`, `retry()`, `save(draft, id?)`, `setActive(id, isActive)`.

- [ ] **Step 1: Write ViewModel state tests**

Cover initial loading, error/retry, empty snapshot, save success reload, save failure, status mutation loading and error reset:

```ts
const service = { getSnapshot: jest.fn().mockResolvedValue(emptySnapshot) } as any;
const viewModel = new EmployeeCapabilityViewModel(service);
await viewModel.load();
expect(viewModel.isLoading).toBe(false);
expect(viewModel.snapshot.capabilities).toEqual([]);
```

Assert `save(draft)` calls `service.create(draft)` and `save(draft, 10)` calls `service.update(10, draft)`, each followed by a successful reload.

- [ ] **Step 2: Run ViewModel tests and verify red**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/EmployeeCapabilityViewModel.test.ts --runInBand
```

Expected: FAIL because the ViewModel does not exist.

- [ ] **Step 3: Implement simple observable state**

Follow `AdmTaxonomyViewModel` style: public mutable properties read by the panel; no repository construction; use `finally` to reset loading/mutation flags; preserve Vietnamese `Error.message` and a generic `Không thể tải ma trận năng lực.` fallback. `retry()` delegates to `load()`.

- [ ] **Step 4: Run ViewModel tests and verify green**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/EmployeeCapabilityViewModel.test.ts --runInBand
```

Expected: PASS.

- [ ] **Step 5: Prepare a review boundary**

Confirm the ViewModel contains no JSX/SharePoint logic. Do not stage or commit. Suggested commit message only: `feat(adm): add employee capability view model`.

---

### Task 6: Build the responsive management panel and capability form

**Files:**

- Create: `src/features/supportOrganization/ui/components/EmployeeCapabilityManagementPanel.tsx`
- Create: `src/features/supportOrganization/ui/components/EmployeeCapabilityFormDialog.tsx`
- Create: `test/features/supportOrganization/ui/EmployeeCapabilityFormDialog.test.ts`
- Create: `test/features/supportOrganization/ui/EmployeeCapabilityManagementPanel.test.tsx`

**Interfaces:**

- Consumes: `EmployeeCapabilityViewModel`, `IEmployeeCapabilitySnapshot`, `AuditHistoryPanel`, `ConfirmDialog`, `useIsMobile`.
- Produces: create/edit/deactivate UI callbacks with `IEmployeeCapabilityDraft` and no direct repository/SharePoint calls.

- [ ] **Step 1: Write dialog tests before JSX**

Test labels are Vietnamese, domain filters specialization without being persisted, inactive/orphan specializations do not appear, project can be omitted, edit mode disables identity fields, invalid date produces local message, and Save is disabled while required selector data is unavailable.

```ts
expect(findLabel(renderer, "Lĩnh vực")).toBeTruthy();
expect(findLabel(renderer, "Chuyên môn")).toBeTruthy();
expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ projectId: undefined }));
```

- [ ] **Step 2: Run dialog tests and verify red**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/EmployeeCapabilityFormDialog.test.ts --runInBand
```

Expected: FAIL because the dialog component does not exist.

- [ ] **Step 3: Implement the form dialog**

Reuse `Modal`, `ModalPrimaryButton`, `ModalSecondaryButton`, `Dropdown`, `TextField` and `Stack`. Render fields in approved order. Employee display text uses reference `title`; Domain changes reset specialization. For edit, render identity fields disabled and allow only level/date/status draft values to change.

Use local `errors` plus a validation summary with `role="alert"`; set `ariaLabel` on icon-only close/action controls. Save validates all fields before invoking `onSave`; do not invoke it when data is unavailable or saving.

- [ ] **Step 4: Write management panel tests**

Test loading/error retry/empty state, filtering by domain/specialization, primary create action, mobile card switch via mocked `useIsMobile`, confirmation before status change, and independent audit panel state:

```ts
expect(findText(renderer, "Chưa có năng lực nào.")).toBeTruthy();
expect(openAudit).toHaveBeenCalledWith("TSS_EmployeeCapabilities", 10, expect.any(Object));
```

- [ ] **Step 5: Implement the management panel**

Reuse the taxonomy panel pattern: `SearchBox`, filter `Dropdown`s, `DetailsList` for tablet/desktop, cards for mobile, `PageState`, `MessageBar`, `ConfirmDialog` and `AuditHistoryPanel`.

Columns display Nhân sự, Lĩnh vực, Chuyên môn, Khu vực, Cấp hỗ trợ, Vai trò, Dự án, Hiệu lực, Trạng thái and Thao tác. Active/inactive status is text plus a passive pill. Buttons `Thêm năng lực`, `Sửa`, `Kích hoạt`, `Ngừng hoạt động`, `Xem lịch sử` remain accessible and visually distinct from badges.

Wire audit with list title `TSS_EmployeeCapabilities` and Vietnamese field labels for `EmployeeId`, `SpecializationId`, `CapabilityKey`, `Region`, `MaxSupportLevel`, `CapabilityRole`, `ProjectId`, `EffectiveFrom`, `EffectiveTo`, `IsActive`.

- [ ] **Step 6: Run UI tests and verify green**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/EmployeeCapabilityFormDialog.test.ts test/features/supportOrganization/ui/EmployeeCapabilityManagementPanel.test.tsx --runInBand
```

Expected: PASS.

- [ ] **Step 7: Prepare a review boundary**

Inspect mobile/table/card conditions, error recovery, focusability and UI labels. Do not stage or commit. Suggested commit message only: `feat(adm): add capability management UI`.

---

### Task 7: Compose the protected ADM tab without disturbing other tabs

**Files:**

- Modify: `src/features/supportOrganization/pages/AdmHubPage.tsx`
- Modify: `test/features/supportOrganization/pages/AdmHubPage.test.ts`

**Interfaces:**

- Consumes: `SharePointEmployeeCapabilityRepository`, `EmployeeCapabilityRepositoryMock`, `EmployeeCapabilityService`, `EmployeeCapabilityManagementPanel`.
- Produces: `/adm?tab=capabilities` rendered only for `access.canManageTeams` in both SharePoint and mock modes.

- [ ] **Step 1: Write ADM hub integration tests**

Add tests for the new item visibility and deep-link handling:

```ts
expect(renderedTabHeaders).toContain("Ma trận năng lực");
expect(renderedWithoutTeamManage).not.toContain("Ma trận năng lực");
expect(renderedWithoutTeamManage).not.toContain("EmployeeCapabilityManagementPanel");
```

Assert live mode constructs `SharePointEmployeeCapabilityRepository(context)` and mock mode constructs `EmployeeCapabilityRepositoryMock`; both pass the service to the panel. Keep existing taxonomy/teams/routing assertions unchanged.

- [ ] **Step 2: Run the hub test and verify red**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/pages/AdmHubPage.test.ts --runInBand
```

Expected: FAIL for the missing `capabilities` tab/component behavior.

- [ ] **Step 3: Make the surgical composition changes**

Add this tab only to the ADM local tab list:

```ts
{ key: "capabilities", headerText: "Ma trận năng lực", itemIcon: "PeopleAdd" },
```

Use the same `access.canManageTeams` visibility rule as taxonomy. Create repository/service in a dedicated `useMemo` that selects SharePoint only when `isSharePointLive && context`; render panel only when `selectedTab === "capabilities"`. Do not alter `staffSkillDataSource`, root runtime composition, sidebar routes or any Ticket module.

- [ ] **Step 4: Run hub test and relevant regression tests**

Run:

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/pages/AdmHubPage.test.ts test/features/supportOrganization/ui/EmployeeCapabilityManagementPanel.test.tsx --runInBand
```

Expected: PASS.

- [ ] **Step 5: Prepare a review boundary**

Inspect `AdmHubPage` diff alongside existing Phase 1B changes; preserve all unrelated lines. Do not stage or commit. Suggested commit message only: `feat(adm): compose capability matrix tab`.

---

### Task 8: Run Phase 1C quality gates and update task memory

**Files:**

- Modify: `.docs/knowledge/chat/adm-domain-specialization/summary.md`

**Interfaces:**

- Consumes: completed migration/domain/repository/service/ViewModel/UI/hub tests.
- Produces: verified local implementation evidence and explicit deferred UAT status.

- [ ] **Step 1: Run the complete focused Phase 1C suite**

Run:

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/adm/AdmEmployeeCapabilitySchemaMigration.test.ts test/features/supportOrganization/domain/EmployeeCapabilityPolicy.test.ts test/features/supportOrganization/repositories/SharePointEmployeeCapabilityRepository.test.ts test/features/supportOrganization/services/EmployeeCapabilityService.test.ts test/features/supportOrganization/ui/EmployeeCapabilityViewModel.test.ts test/features/supportOrganization/ui/EmployeeCapabilityFormDialog.test.ts test/features/supportOrganization/ui/EmployeeCapabilityManagementPanel.test.tsx test/features/supportOrganization/pages/AdmHubPage.test.ts --runInBand
```

Expected: PASS. `TS151001` is a known project warning and not a Phase 1C failure.

- [ ] **Step 2: Run the production build**

Run:

```powershell
npm run build
```

Expected: SPFx bundle and package complete without TypeScript/build errors. Do not alter lockfile, Node version, Gulp config or packaging configuration to make this pass.

- [ ] **Step 3: Run scope and change-impact checks**

Run:

```powershell
git diff --name-only
rg -n -S "EmployeeCapability|TSS_EmployeeCapabilities|CapabilityKey" src/features/tickets src/features/intakeRequest src/features/reporting
```

Call GitNexus `detect_changes` with `repo: "ctin-tss"` and `scope: "unstaged"`; review direct consumers. Expected: no edited Ticket/Intake/Reporting runtime files and no new Ticket activation path.

- [ ] **Step 4: Verify UI checkpoints locally**

At widths 375, 768, 1024 and 1440, check loading/error-retry/empty visibility, card/table switch, form field order, disabled saving, confirmation, keyboard focus, Vietnamese labels, text status and action/button distinction. Record only observed outcomes; UAT on a deployed SharePoint site remains deferred.

- [ ] **Step 5: Update task memory**

Add to the task summary:

- Phase 1C migration helper/test status and that no live apply was executed.
- Local code/test/build results.
- `adm.team.manage` RBAC decision and new `/adm?tab=capabilities` slice.
- Explicit statement that UAT, live schema read-back/apply and all Ticket work remain deferred.

- [ ] **Step 6: Prepare final handoff boundary**

Re-read changed summary and use `git status --short` to list only relevant worktree changes. Do not stage or commit. Suggested commit message only: `feat(adm): add employee capability matrix`.
