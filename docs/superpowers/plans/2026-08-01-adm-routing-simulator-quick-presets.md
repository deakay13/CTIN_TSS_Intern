# ADM Routing Simulator Quick Presets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let ADM administrators load a context from active Routing Scopes or a system preset, so they can test routing without typing business keys repeatedly.

**Architecture:** `RoutingService` gains an ADM-internal read method for active scopes; it is deliberately not added to `IRoutingSuggestionProvider`. `RoutingSimulatorViewModel` maps active scopes and two system actions into UI presets, and `RoutingSimulatorPanel` renders/selects those presets before the existing explicit Run action.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, Jest, react-test-renderer.

## Global Constraints

- Only modify ADM paths under `src/features/supportOrganization/**` and corresponding ADM tests/docs; do not modify `src/features/tickets/**` or `test/features/tickets/**`.
- Keep `IRoutingSuggestionProvider` read-only and limited to `suggestTeamForTicket(context)`.
- Do not add dependencies, change package/build configuration, or make Git state changes automatically; leave changes unstaged for user review.
- Simulator must not read a Ticket, assign a Team, write `AssignedTeamId`, create Ticket Activity/Audit, or send notifications.
- UI must have automated checkpoints for mobile `<=768px`, tablet `769–1024px`, and desktop `>=1025px`.
- Follow `Page/Component → ViewModel → Service → Repository`; the component must not call a repository directly.

---

## File Structure

- Modify: `src/features/supportOrganization/services/RoutingService.ts` — exposes an ADM-internal read method for active team scopes.
- Modify: `src/features/supportOrganization/ui/viewModels/RoutingSimulatorViewModel.ts` — owns preset DTOs, loading/error state, scope-to-context mapping, and application of a selected preset.
- Modify: `src/features/supportOrganization/ui/components/RoutingSimulatorPanel.tsx` — renders the preset dropdown, loading/error state, and delegates selection to the ViewModel.
- Modify: `test/features/supportOrganization/services/RoutingService.test.ts` — proves the service read method delegates to the active-scope repository query.
- Modify: `test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts` — covers ViewModel preset mapping/errors and all three UI breakpoints.

## Preset Contract

Add to `RoutingSimulatorViewModel.ts`:

```typescript
export type RoutingSimulationPresetKind = 'empty' | 'noMatch' | 'scope';

export interface IRoutingSimulationPreset {
  key: string;
  text: string;
  kind: RoutingSimulationPresetKind;
  context: ITicketRoutingContext;
}
```

Add these ViewModel members:

```typescript
public presets: IRoutingSimulationPreset[];
public selectedPresetKey: string | undefined;
public isPresetLoading: boolean;
public presetErrorMessage: string | undefined;

public async loadPresets(): Promise<void>;
public applyPreset(key: string): void;
```

`RoutingService` adds:

```typescript
public async getActiveTeamScopes(): Promise<ITeamScope[]>;
```

This is an ADM-internal capability. Do not add it to `IRoutingSuggestionProvider`.

### Task 1: Expose active scopes through the ADM service

**Files:**
- Modify: `src/features/supportOrganization/services/RoutingService.ts`
- Test: `test/features/supportOrganization/services/RoutingService.test.ts`

**Consumes:** `ITeamScopeRepository.getActiveTeamScopes(): Promise<ITeamScope[]>`.

**Produces:** `RoutingService.getActiveTeamScopes(): Promise<ITeamScope[]>`, without changing `IRoutingSuggestionProvider`.

- [ ] **Step 1: Write the failing delegation test**

Add inside `describe('RoutingService')`:

```typescript
it('returns active scopes for the ADM simulator', async () => {
  const activeScopes = [{
    id: 'scope-project-1',
    teamId: 'team-1',
    teamCode: 'TEAM-NET-HN',
    scopeType: 'Project' as const,
    scopeValueKey: 'PROJ-CRM',
    priority: 1,
    isActive: true,
  }];
  jest.spyOn(scopeRepo, 'getActiveTeamScopes').mockResolvedValueOnce(activeScopes);

  await expect(routingService.getActiveTeamScopes()).resolves.toEqual(activeScopes);
  expect(scopeRepo.getActiveTeamScopes).toHaveBeenCalledTimes(1);
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```powershell
npx jest test/features/supportOrganization/services/RoutingService.test.ts --runInBand --silent
```

Expected: FAIL because `RoutingService.getActiveTeamScopes` does not exist.

- [ ] **Step 3: Add the minimal ADM-internal service method**

Add after `suggestTeamForTicket` in `RoutingService.ts`:

```typescript
public async getActiveTeamScopes(): Promise<ITeamScope[]> {
  return this.scopeRepo.getActiveTeamScopes();
}
```

Do not change routing scoring, conflict detection, or `IRoutingSuggestionProvider.ts`.

- [ ] **Step 4: Run the focused test and verify GREEN**

Run:

```powershell
npx jest test/features/supportOrganization/services/RoutingService.test.ts --runInBand --silent
```

Expected: PASS, including the new active-scope delegation test.

- [ ] **Step 5: Review task boundary**

Run:

```powershell
rg -n "getActiveTeamScopes|IRoutingSuggestionProvider" src/features/supportOrganization/services
```

Expected: `getActiveTeamScopes` exists only on `RoutingService`; `IRoutingSuggestionProvider` still declares only `suggestTeamForTicket`.

### Task 2: Map active scopes and system actions into Simulator presets

**Files:**
- Modify: `src/features/supportOrganization/ui/viewModels/RoutingSimulatorViewModel.ts`
- Test: `test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts`

**Consumes:** `RoutingService.getActiveTeamScopes(): Promise<ITeamScope[]>`; `ITicketRoutingContext`; `ScopeType`; `SCOPE_TYPE_LABELS`.

**Produces:** `loadPresets()` and `applyPreset(key)` with the `IRoutingSimulationPreset` contract above.

- [ ] **Step 1: Write failing ViewModel tests**

Extend the mock `RoutingService` in the test setup with `getActiveTeamScopes: jest.fn()`. Add tests that:

```typescript
it('maps active non-default scopes into editable routing presets', async () => {
  mockRoutingService.getActiveTeamScopes.mockResolvedValue([
    { id: 'project-1', teamId: 'team-1', teamCode: 'TEAM-NET-HN', scopeType: 'Project', scopeValueKey: 'PROJ-CRM', priority: 1, isActive: true },
    { id: 'default-1', teamId: 'team-2', teamCode: 'TEAM-OPS', scopeType: 'Default', priority: 99, isActive: true },
    { id: 'inactive-1', teamId: 'team-3', teamCode: 'TEAM-OLD', scopeType: 'Customer', scopeValueKey: 'CUST-OLD', priority: 1, isActive: false },
  ]);

  await viewModel.loadPresets();

  expect(viewModel.presets.map(preset => preset.key)).toEqual([
    'preset-empty',
    'preset-no-match',
    'scope-project-1',
  ]);
  expect(viewModel.presets[2]).toMatchObject({
    text: 'TEAM-NET-HN · Dự án: PROJ-CRM',
    kind: 'scope',
    context: { projectKey: 'PROJ-CRM' },
  });
});

it('applies a selected preset without starting routing', () => {
  viewModel.presets = [{ key: 'scope-project-1', text: 'TEAM-NET-HN · Dự án: PROJ-CRM', kind: 'scope', context: { projectKey: 'PROJ-CRM' } }];

  viewModel.applyPreset('scope-project-1');

  expect(viewModel.context).toEqual({ projectKey: 'PROJ-CRM' });
  expect(viewModel.result).toBeNull();
  expect(mockRoutingService.suggestTeamForTicket).not.toHaveBeenCalled();
});
```

Also add a rejected `getActiveTeamScopes` test that expects `presetErrorMessage` to contain a user-safe error and preserves the two system presets.

- [ ] **Step 2: Run ViewModel tests and verify RED**

Run:

```powershell
npx jest test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts --runInBand --silent
```

Expected: FAIL because the preset contract, loading method, and selection method do not exist.

- [ ] **Step 3: Implement the preset contract and mapping**

In `RoutingSimulatorViewModel.ts`:

1. Import `ITeamScope`, `ScopeType`, and `SCOPE_TYPE_LABELS`.
2. Declare `NO_MATCH_PROJECT_KEY = 'ADM_SIMULATOR_NO_MATCH'` in this file.
3. Initialize `presets` with these two system values:

```typescript
[
  { key: 'preset-empty', text: 'Không nhập điều kiện', kind: 'empty', context: {} },
  { key: 'preset-no-match', text: 'Không khớp', kind: 'noMatch', context: { projectKey: NO_MATCH_PROJECT_KEY } },
]
```

4. Implement a private `mapScopeToContext(scope: ITeamScope): ITicketRoutingContext | null` with this exact mapping:

```typescript
const contextByScopeType: Record<Exclude<ScopeType, 'Default'>, keyof ITicketRoutingContext> = {
  Project: 'projectKey',
  Customer: 'customerKey',
  Technology: 'technologyKey',
  Region: 'region',
  SLA: 'slaKey',
  Severity: 'severity',
};
```

Return `null` for `Default` or a missing/blank `scopeValueKey`. For any other scope, return `{ [contextKey]: scope.scopeValueKey }` as `ITicketRoutingContext`.

5. `loadPresets()` resets to system presets, sets loading state, calls `routingService.getActiveTeamScopes()`, maps only active scopes with a context, and appends:

```typescript
{
  key: `scope-${scope.id}`,
  text: `${scope.teamCode} · ${SCOPE_TYPE_LABELS[scope.scopeType]}: ${scope.scopeValueKey}`,
  kind: 'scope',
  context,
}
```

On error, retain system presets and set `presetErrorMessage` to `Không thể tải mẫu kiểm thử từ Routing Scope.`; do not expose repository message or stack trace.

6. `applyPreset(key)` finds the preset, sets `selectedPresetKey`, replaces `context` with the preset context, and clears `result` plus `errorMessage`. It must not call `runSimulation()`.

- [ ] **Step 4: Run ViewModel tests and verify GREEN**

Run:

```powershell
npx jest test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts --runInBand --silent
```

Expected: PASS, including mapping, default/inactive exclusion, no-match, selection, and loading-error tests.

- [ ] **Step 5: Review task boundary**

Run:

```powershell
rg -n "getActiveTeamScopes|applyPreset|runSimulation|ADM_SIMULATOR_NO_MATCH" src/features/supportOrganization/ui/viewModels/RoutingSimulatorViewModel.ts
```

Expected: `applyPreset` changes local ViewModel state only; `runSimulation` remains the only call path to `suggestTeamForTicket`.

### Task 3: Render quick presets in the responsive Simulator panel

**Files:**
- Modify: `src/features/supportOrganization/ui/components/RoutingSimulatorPanel.tsx`
- Test: `test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts`

**Consumes:** `RoutingSimulatorViewModel.presets`, `selectedPresetKey`, `isPresetLoading`, `presetErrorMessage`, `loadPresets()`, and `applyPreset(key)`.

**Produces:** An accessible dropdown that fills form context but never starts routing automatically.

- [ ] **Step 1: Write failing responsive component tests**

Add table-driven tests using `setResponsiveMode(ResponsiveMode.small | medium | large)`. At each checkpoint, render an open panel with a ViewModel whose `presets` includes `scope-project-1`; assert:

```typescript
expect(rendered).toContain('Mẫu kiểm thử nhanh');
expect(rendered).toContain('TEAM-NET-HN · Dự án: PROJ-CRM');
```

Add an interaction test that invokes the preset dropdown `onChange` with `{ key: 'scope-project-1' }`, then asserts `viewModel.context` equals `{ projectKey: 'PROJ-CRM' }` and `suggestTeamForTicket` was not called. Add a preset-load-error test that expects `Không thể tải mẫu kiểm thử từ Routing Scope.` in a `MessageBar`.

- [ ] **Step 2: Run component tests and verify RED**

Run:

```powershell
npx jest test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts --runInBand --silent
```

Expected: FAIL because no preset UI is rendered and no scope loading is triggered.

- [ ] **Step 3: Render and load presets without changing the routing action**

In `RoutingSimulatorPanel.tsx`:

1. Add an effect which, when `isOpen` becomes true, calls `viewModel.loadPresets()` and then `forceUpdate()`; use a cancellation flag so an unmounted panel does not force an update.
2. Above the first context `TextField`, render a Fluent UI `Dropdown` with:

```typescript
label="Mẫu kiểm thử nhanh"
placeholder="Chọn một Routing Scope đang active hoặc mẫu hệ thống"
selectedKey={viewModel.selectedPresetKey}
options={viewModel.presets.map(preset => ({ key: preset.key, text: preset.text }))}
```

3. In `onChange`, guard `option?.key`, call `viewModel.applyPreset(String(option.key))`, then `forceUpdate()`.
4. Render a compact `Spinner` while `isPresetLoading` is true and an error `MessageBar` with `viewModel.presetErrorMessage` when defined.
5. Do not call `handleRunSimulation` from the effect or the dropdown handler. Keep existing fields editable and retain the existing Run/Reset buttons.

- [ ] **Step 4: Run component tests and verify GREEN**

Run:

```powershell
npx jest test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts --runInBand --silent
```

Expected: PASS for preset rendering and interaction at mobile, tablet, and desktop checkpoints.

- [ ] **Step 5: Perform the focused final verification**

Run:

```powershell
npx jest test/features/supportOrganization/services/RoutingService.test.ts test/features/supportOrganization/domain/routing/TeamScopeMatcher.test.ts test/features/supportOrganization/domain/routing/RoutingConflictDetector.test.ts test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts --runInBand --forceExit --silent
npx tsc --noEmit
git diff --check -- src/features/supportOrganization test/features/supportOrganization
git status --porcelain --untracked-files=all -- src/features/tickets test/features/tickets
```

Expected: focused routing tests and source typecheck pass; `git diff --check` has no errors; final TKT status output is empty. Do not run Git stage, commit, merge, or push commands.

## Manual Verification

1. Open ADM → Support Team → **Mô phỏng Gợi ý Team** with the SharePoint datasource.
2. Confirm active scopes appear in **Mẫu kiểm thử nhanh**, while inactive and Default scopes do not.
3. Select an active Project preset; confirm Project Key is filled, edit another field, then explicitly click **Chạy mô phỏng Routing**.
4. Select **Không nhập điều kiện**; confirm inputs and prior result clear.
5. Select **Không khớp**; confirm Project Key is `ADM_SIMULATOR_NO_MATCH`, then run and inspect no-match/default/manual-dispatch behavior from current config.
6. Verify the same workflow at widths <=768px, 769–1024px, and >=1025px.
7. Compare a Ticket before and after: no `AssignedTeamId`, Ticket Activity/Audit, or notification may be created.
