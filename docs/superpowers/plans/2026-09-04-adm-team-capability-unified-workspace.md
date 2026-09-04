# ADM Team and Capability Unified Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (- [ ]) syntax for tracking.

**Goal:** Replace the separate ADM team and capability tabs with one Nhóm và năng lực workspace, let coordinators filter team candidates by Lĩnh vực and Chuyên môn, and provide an explicit capability-creation flow before membership is saved.

**Architecture:** AdmHubPage remains the composition root and owns URL state. A thin TeamCapabilityWorkspace switches between the existing team and global-capability experiences. TeamMemberCapabilitySection owns the team-member filtering UI and membership draft controls, while SupportTeamViewModel and EmployeeCapabilityViewModel continue to own their separate aggregates. Capability creation and membership saving remain two explicit mutations with no cross-list transaction.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, react-router-dom search params, Jest, React Test Renderer.

**Spec:** [2026-09-04-adm-team-capability-unified-workspace-design.md](../specs/2026-09-04-adm-team-capability-unified-workspace-design.md)

## Global Constraints

- Keep src/core read-only and reuse its UI primitives and hooks.
- Do not add dependencies or change SharePoint list schemas, internal field names, environment variables, Ticket routing, or production assignment behavior.
- Keep SupportTeam, TeamMember, and EmployeeCapability as separate domain models and persistence flows.
- Selecting Lĩnh vực or Chuyên môn filters eligible employees only; never persist either value to TSS_TeamMembers.
- Do not auto-create, update, deactivate, or delete capability data from a membership mutation.
- Preserve React 17 compatibility; do not use React 18 APIs such as useDeferredValue.
- All new user-facing labels are Vietnamese-only. Use visible text with status colors and accessible names for icon-only controls.
- Meet the required checkpoints: 375px, 768px, 900px, 1024px, and 1440px.
- Do not modify .gitignore, stage files, commit, push, provision SharePoint, or create a pull request unless the user explicitly requests that action.
- Preserve unrelated worktree changes. The current GitNexus index was reported 36 commits behind HEAD and the one allowed analysis attempt failed under Node 18, so verify every touched source file directly and treat AdmHubPage composition risk as unknown until the implementation regression tests pass.

---

## Task 1: Add the canonical navigation contract and shared workspace shell

**Files:**

- Create: src/features/supportOrganization/navigation/teamCapabilityNavigation.ts
- Create: test/features/supportOrganization/navigation/teamCapabilityNavigation.test.ts
- Create: src/features/supportOrganization/ui/components/TeamCapabilityWorkspace.tsx
- Create: test/features/supportOrganization/ui/TeamCapabilityWorkspace.test.tsx
- Modify: src/features/supportOrganization/pages/AdmHubPage.tsx
- Modify: test/features/supportOrganization/pages/AdmHubPage.test.ts

- [ ] **Step 1: Write the failing navigation tests**

Create test/features/supportOrganization/navigation/teamCapabilityNavigation.test.ts with the complete routing contract:

~~~ts
import {
  buildTeamCapabilitySearchParams,
  resolveTeamCapabilityLocation,
} from '@features/supportOrganization/navigation/teamCapabilityNavigation';

describe('teamCapabilityNavigation', () => {
  it('defaults the shared workspace to the team view', () => {
    expect(resolveTeamCapabilityLocation(new URLSearchParams('tab=teams'))).toMatchObject({
      selectedTab: 'teams',
      selectedView: 'teams',
      normalizedSearchParams: undefined,
    });
  });

  it('resolves the canonical capability view', () => {
    expect(resolveTeamCapabilityLocation(
      new URLSearchParams('tab=teams&view=capabilities'),
    )).toMatchObject({
      selectedTab: 'teams',
      selectedView: 'capabilities',
      normalizedSearchParams: undefined,
    });
  });

  it('normalizes the legacy capability tab and preserves unrelated params', () => {
    const location = resolveTeamCapabilityLocation(
      new URLSearchParams('tab=capabilities&ticketId=42'),
    );

    expect(location.selectedTab).toBe('teams');
    expect(location.selectedView).toBe('capabilities');
    expect(location.normalizedSearchParams?.toString()).toBe(
      'tab=teams&ticketId=42&view=capabilities',
    );
  });

  it('builds a shared-workspace link without dropping unrelated params', () => {
    const next = buildTeamCapabilitySearchParams(
      new URLSearchParams('tab=employees&ticketId=42'),
      'capabilities',
    );

    expect(next.toString()).toBe('tab=teams&ticketId=42&view=capabilities');
  });
});
~~~

- [ ] **Step 2: Run the navigation test and confirm it fails because the module does not exist**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/navigation/teamCapabilityNavigation.test.ts --runInBand
~~~

Expected: FAIL with a module-resolution error for teamCapabilityNavigation.

- [ ] **Step 3: Implement the pure navigation helper**

Create src/features/supportOrganization/navigation/teamCapabilityNavigation.ts:

~~~ts
export type TeamCapabilityView = 'teams' | 'capabilities';

export interface IResolvedTeamCapabilityLocation {
  readonly selectedTab: string;
  readonly selectedView: TeamCapabilityView;
  readonly normalizedSearchParams?: URLSearchParams;
}

const isTeamCapabilityView = (value: string | null): value is TeamCapabilityView =>
  value === 'teams' || value === 'capabilities';

export const resolveTeamCapabilityLocation = (
  searchParams: URLSearchParams,
): IResolvedTeamCapabilityLocation => {
  const requestedTab = searchParams.get('tab') || 'employees';
  if (requestedTab === 'capabilities') {
    const normalizedSearchParams = new URLSearchParams(searchParams);
    normalizedSearchParams.set('tab', 'teams');
    normalizedSearchParams.set('view', 'capabilities');
    return {
      selectedTab: 'teams',
      selectedView: 'capabilities',
      normalizedSearchParams,
    };
  }

  const requestedView = searchParams.get('view');
  return {
    selectedTab: requestedTab,
    selectedView: requestedTab === 'teams' && isTeamCapabilityView(requestedView)
      ? requestedView
      : 'teams',
  };
};

export const buildTeamCapabilitySearchParams = (
  current: URLSearchParams,
  view: TeamCapabilityView,
): URLSearchParams => {
  const next = new URLSearchParams(current);
  next.set('tab', 'teams');
  next.set('view', view);
  return next;
};
~~~

- [ ] **Step 4: Run the navigation test and confirm it passes**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/navigation/teamCapabilityNavigation.test.ts --runInBand
~~~

Expected: PASS with four tests.

- [ ] **Step 5: Write the failing workspace component tests**

Create test/features/supportOrganization/ui/TeamCapabilityWorkspace.test.tsx. Mock Fluent UI Pivot and PivotItem as host components, then cover both content isolation and mode changes:

~~~tsx
import * as React from 'react';
import { act, create } from 'react-test-renderer';
import { TeamCapabilityWorkspace } from '@features/supportOrganization/ui/components/TeamCapabilityWorkspace';

jest.mock('@fluentui/react', () => {
  const React = require('react');
  return {
    Pivot: (props: any) => React.createElement('pivot', props, props.children),
    PivotItem: (props: any) => React.createElement('pivot-item', props, props.children),
  };
});

describe('TeamCapabilityWorkspace', () => {
  it('renders only the selected team experience', () => {
    const renderer = create(
      <TeamCapabilityWorkspace
        selectedView='teams'
        onViewChange={jest.fn()}
        teams={<span>Danh sách nhóm</span>}
        capabilities={<span>Danh sách năng lực</span>}
      />,
    );

    expect(renderer.root.findAllByProps({ children: 'Danh sách nhóm' })).toHaveLength(1);
    expect(renderer.root.findAllByProps({ children: 'Danh sách năng lực' })).toHaveLength(0);
  });

  it('announces a capability-mode request from the internal switch', () => {
    const onViewChange = jest.fn();
    const renderer = create(
      <TeamCapabilityWorkspace
        selectedView='teams'
        onViewChange={onViewChange}
        teams={<span>Danh sách nhóm</span>}
        capabilities={<span>Danh sách năng lực</span>}
      />,
    );

    act(() => renderer.root.findByType('pivot' as any).props.onLinkClick({
      props: { itemKey: 'capabilities' },
    }));

    expect(onViewChange).toHaveBeenCalledWith('capabilities');
  });
});
~~~

- [ ] **Step 6: Run the workspace test and confirm it fails because the component does not exist**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/TeamCapabilityWorkspace.test.tsx --runInBand
~~~

Expected: FAIL with a module-resolution error for TeamCapabilityWorkspace.

- [ ] **Step 7: Implement the thin workspace component**

Create src/features/supportOrganization/ui/components/TeamCapabilityWorkspace.tsx:

~~~tsx
import * as React from 'react';
import { Pivot, PivotItem } from '@fluentui/react';
import type { TeamCapabilityView } from '../../navigation/teamCapabilityNavigation';

export interface ITeamCapabilityWorkspaceProps {
  readonly selectedView: TeamCapabilityView;
  readonly teams: React.ReactNode;
  readonly capabilities: React.ReactNode;
  onViewChange(view: TeamCapabilityView): void;
}

export const TeamCapabilityWorkspace: React.FC<ITeamCapabilityWorkspaceProps> = ({
  selectedView,
  teams,
  capabilities,
  onViewChange,
}) => (
  <div data-testid='team-capability-workspace'>
    <Pivot
      aria-label='Chế độ quản lý nhóm và năng lực'
      selectedKey={selectedView}
      onLinkClick={(item) => {
        const key = item?.props.itemKey;
        if (key === 'teams' || key === 'capabilities') onViewChange(key);
      }}
    >
      <PivotItem itemKey='teams' headerText='Theo nhóm'>
        {selectedView === 'teams' ? teams : null}
      </PivotItem>
      <PivotItem itemKey='capabilities' headerText='Toàn bộ năng lực'>
        {selectedView === 'capabilities' ? capabilities : null}
      </PivotItem>
    </Pivot>
  </div>
);
~~~

Fluent UI Pivot supplies keyboard navigation and selected semantics. Rendering only the selected subtree prevents both feature panels from registering mobile actions or loading data at the same time.

- [ ] **Step 8: Run the workspace test and confirm it passes**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/TeamCapabilityWorkspace.test.tsx --runInBand
~~~

Expected: PASS with two tests.

- [ ] **Step 9: Write the page-level failing tests**

Update test/features/supportOrganization/pages/AdmHubPage.test.ts so the react-router-dom mock exposes mutable initial search params and records replace navigation. Replace the fixed mock with:

~~~ts
let initialSearchParams = 'tab=employees';
const searchParamsUpdates: Array<{ value: string; replace: boolean }> = [];

jest.mock('react-router-dom', () => {
  const React = require('react');
  return {
    useSearchParams: () => {
      const [params, setParams] = React.useState(
        new URLSearchParams(initialSearchParams),
      );
      return [params, (next: URLSearchParams | Record<string, string>, options?: { replace?: boolean }) => {
        const value = next instanceof URLSearchParams
          ? next
          : new URLSearchParams(next);
        searchParamsUpdates.push({
          value: value.toString(),
          replace: options?.replace === true,
        });
        setParams(value);
      }];
    },
  };
});
~~~

Reset both variables in beforeEach. Mock TeamCapabilityWorkspace as a host component with two buttons that call onViewChange. Replace the old top-level capability test with assertions that:

- ADM tabs contain Nhóm và năng lực.
- ADM tabs do not contain Ma trận năng lực or Nhóm Hỗ trợ.
- Clicking Mở Nhóm và năng lực renders the shared workspace with selectedView equal to teams.
- Switching the mocked workspace to capabilities passes employeeCapabilityService to EmployeeCapabilityManagementPanel.
- Starting at tab=capabilities records a replace update to tab=teams&view=capabilities.

- [ ] **Step 10: Run the page test and confirm the new assertions fail**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/pages/AdmHubPage.test.ts --runInBand
~~~

Expected: FAIL because the page still publishes separate teams and capabilities tabs.

- [ ] **Step 11: Integrate the canonical route and workspace in AdmHubPage**

Modify src/features/supportOrganization/pages/AdmHubPage.tsx:

1. Replace the two top-level items with:

~~~ts
{ key: 'teams', headerText: 'Nhóm và năng lực', itemIcon: 'Group' },
~~~

2. Import TeamCapabilityWorkspace plus the two navigation helpers. Resolve state immediately after useSearchParams:

~~~ts
const [searchParams, setSearchParams] = useSearchParams();
const teamCapabilityLocation = resolveTeamCapabilityLocation(searchParams);
const selectedTab = teamCapabilityLocation.selectedTab;
const selectedTeamCapabilityView = teamCapabilityLocation.selectedView;

React.useEffect(() => {
  if (teamCapabilityLocation.normalizedSearchParams) {
    setSearchParams(teamCapabilityLocation.normalizedSearchParams, { replace: true });
  }
}, [setSearchParams, teamCapabilityLocation.normalizedSearchParams]);
~~~

3. Remove the capabilities case from the ADM access filter. The teams item remains guarded by access.canManageTeams.

4. Preserve unrelated query parameters when changing top-level tabs and remove view outside the shared workspace:

~~~ts
const selectAdmTab = React.useCallback((tab: string): void => {
  const next = new URLSearchParams(searchParams);
  next.set('tab', tab);
  if (tab !== 'teams') next.delete('view');
  setSearchParams(next);
}, [searchParams, setSearchParams]);
~~~

Pass selectAdmTab to ResponsivePivotHeader.

5. Replace the two conditional panel blocks with:

~~~tsx
{selectedTab === 'teams' && (
  <TeamCapabilityWorkspace
    selectedView={selectedTeamCapabilityView}
    onViewChange={(view) => {
      setSearchParams(buildTeamCapabilitySearchParams(searchParams, view));
    }}
    teams={(
      <SupportTeamMasterDetailPanel
        context={context}
        scopeReferenceService={scopeReferenceService}
        canManageRouting={access.canManageRouting}
        viewModel={teamVM}
        employeeViewModel={employeeVM}
        employeeCapabilityService={employeeCapabilityService}
        permissionSets={assignmentVM.permissionSets}
      />
    )}
    capabilities={(
      <EmployeeCapabilityManagementPanel
        context={context}
        service={employeeCapabilityService}
        mobileActionOwnerKey='adm:teams:capabilities'
      />
    )}
  />
)}
~~~

The employeeCapabilityService and mobileActionOwnerKey props are completed in later tasks; use narrow temporary test mocks until those type changes land in the same working session.

6. Register the page-owned team mobile action only in the teams inner view. Exclude the capability inner view because EmployeeCapabilityManagementPanel owns its mobile action:

~~~ts
if (selectedTab === 'teams' && selectedTeamCapabilityView === 'teams') {
  return [{
    id: 'adm:teams:create',
    label: 'Thêm đội HTKT mới',
    iconName: 'Add',
    intent: 'primary',
    visible: access.canManageTeams,
    onInvoke: () => teamVM.createNewTeam(),
    ariaLabel: 'Thêm đội hỗ trợ kỹ thuật mới',
  }];
}
~~~

Add selectedTeamCapabilityView to the mobileActions dependency list and replace the registration condition with:

~~~tsx
{selectedTab !== 'taxonomy'
  && !(selectedTab === 'teams' && selectedTeamCapabilityView === 'capabilities')
  && (
    <AdmHubMobileActionRegistration
      ownerKey={'adm:' + selectedTab}
      actions={mobileActions}
    />
  )}
~~~

- [ ] **Step 12: Run the three Task 1 tests**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/navigation/teamCapabilityNavigation.test.ts test/features/supportOrganization/ui/TeamCapabilityWorkspace.test.tsx test/features/supportOrganization/pages/AdmHubPage.test.ts --runInBand
~~~

Expected: PASS. The legacy route is normalized with replace semantics, and only one shared top-level tab remains.

**Commit suggestion (do not execute unless the user explicitly requests):** feat(adm): unify team and capability navigation

---

## Task 2: Support safe context-prefill in the capability form

**Files:**

- Modify: src/features/supportOrganization/ui/components/EmployeeCapabilityFormDialog.tsx
- Modify: test/features/supportOrganization/ui/EmployeeCapabilityFormDialog.test.ts

- [ ] **Step 1: Write failing prefill tests**

Add tests to test/features/supportOrganization/ui/EmployeeCapabilityFormDialog.test.ts that verify:

1. A create dialog receiving employeeId 12, specializationIds [22], and region Miền Bắc selects that employee, creates one row for specialization 22, and selects Miền Bắc.
2. The created row starts at L1 for SharePoint compatibility but has no Vai trò năng lực, so save remains blocked until the user explicitly selects a capability role and effective-from date.
3. When item is also present, edit-item values take precedence over initialValues.
4. An unknown or inactive specialization from initialValues is ignored rather than creating an invalid row.

Use this prop shape in the tests:

~~~tsx
initialValues={{
  employeeId: 12,
  specializationIds: [22],
  region: 'Miền Bắc',
}}
~~~

- [ ] **Step 2: Run the focused form test and confirm it fails on the missing prop**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/EmployeeCapabilityFormDialog.test.ts --runInBand
~~~

Expected: FAIL because initialValues is not part of the form contract and create state starts empty.

- [ ] **Step 3: Add the initial-values contract and deterministic row builder**

In src/features/supportOrganization/ui/components/EmployeeCapabilityFormDialog.tsx, export:

~~~ts
export interface IEmployeeCapabilityFormInitialValues {
  readonly employeeId?: number;
  readonly specializationIds?: readonly number[];
  readonly region?: EmployeeCapabilityRegion;
}
~~~

Add initialValues to IEmployeeCapabilityFormDialogProps and component destructuring. Build prefilled rows only from active specializations whose parent domains are active:

~~~ts
const initialRows = React.useMemo<readonly ICapabilityFormRow[]>(() => {
  if (item) return [];
  const activeDomainIds = new Set(
    snapshot.domains.filter((domain) => domain.isActive).map((domain) => domain.id),
  );
  const requestedIds = new Set(initialValues?.specializationIds || []);
  return snapshot.specializations
    .filter((specialization) =>
      requestedIds.has(specialization.id)
      && specialization.isActive
      && activeDomainIds.has(specialization.domainId))
    .map((specialization) => ({
      id: specialization.id,
      domainId: specialization.domainId,
      specializationId: specialization.id,
      maxSupportLevel: UI_COMPATIBILITY_SUPPORT_LEVEL,
    }));
}, [initialValues?.specializationIds, item, snapshot.domains, snapshot.specializations]);
~~~

Update the open-state initialization so edit data wins:

~~~ts
React.useEffect(() => {
  if (!isOpen) return;
  setEmployeeId(item?.employeeId ?? initialValues?.employeeId);
  setRows(item
    ? [{
      id: item.specializationId,
      domainId: item.domainId,
      specializationId: item.specializationId,
      maxSupportLevel: item.maxSupportLevel,
      capabilityRole: item.capabilityRole,
    }]
    : initialRows);
  setRegion(item?.region ?? initialValues?.region);
  setProjectId(item?.projectId);
  setEffectiveFrom(dateInputValue(item?.effectiveFrom));
  setEffectiveTo(dateInputValue(item?.effectiveTo));
  setIsActive(item?.isActive !== false);
  setErrors(emptyErrors());
}, [
  initialRows,
  initialValues?.employeeId,
  initialValues?.region,
  isOpen,
  item,
]);
~~~

Do not prefill capabilityRole or effectiveFrom. Those fields require explicit user input in the quick-create flow.

- [ ] **Step 4: Run the form tests**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/EmployeeCapabilityFormDialog.test.ts --runInBand
~~~

Expected: PASS, including the existing edit, batch, validation, and responsive tests.

**Commit suggestion (do not execute unless the user explicitly requests):** feat(adm): prefill capability form from team context

---

## Task 3: Separate mutation failure from post-save refresh failure

**Files:**

- Modify: src/features/supportOrganization/ui/viewModels/EmployeeCapabilityViewModel.ts
- Modify: src/features/supportOrganization/ui/components/EmployeeCapabilityManagementPanel.tsx
- Modify: test/features/supportOrganization/ui/EmployeeCapabilityViewModel.test.ts
- Modify: test/features/supportOrganization/ui/EmployeeCapabilityManagementPanel.test.tsx

- [ ] **Step 1: Write failing ViewModel tests for partial success**

Add three tests to test/features/supportOrganization/ui/EmployeeCapabilityViewModel.test.ts:

~~~ts
test('returns success when create succeeds but the refresh fails', async () => {
  const service = {
    create: jest.fn().mockResolvedValue({ id: 1 }),
    getSnapshot: jest.fn().mockRejectedValue(new Error('Mất kết nối')),
  } as any;
  const viewModel = new EmployeeCapabilityViewModel(service);

  await expect(viewModel.save(draft)).resolves.toBe(true);

  expect(viewModel.errorMessage).toBeUndefined();
  expect(viewModel.refreshErrorMessage).toContain('Đã lưu năng lực');
});

test('keeps mutation errors in errorMessage and does not attempt refresh', async () => {
  const service = {
    create: jest.fn().mockRejectedValue(new Error('Trùng năng lực')),
    getSnapshot: jest.fn(),
  } as any;
  const viewModel = new EmployeeCapabilityViewModel(service);

  await expect(viewModel.save(draft)).resolves.toBe(false);

  expect(viewModel.errorMessage).toBe('Trùng năng lực');
  expect(viewModel.refreshErrorMessage).toBeUndefined();
  expect(service.getSnapshot).not.toHaveBeenCalled();
});

test('retries only the failed refresh', async () => {
  const service = {
    create: jest.fn().mockResolvedValue({ id: 1 }),
    getSnapshot: jest.fn()
      .mockRejectedValueOnce(new Error('Mất kết nối'))
      .mockResolvedValueOnce(snapshot),
  } as any;
  const viewModel = new EmployeeCapabilityViewModel(service);

  await viewModel.save(draft);
  await expect(viewModel.retryRefresh()).resolves.toBe(true);

  expect(service.create).toHaveBeenCalledTimes(1);
  expect(viewModel.refreshErrorMessage).toBeUndefined();
  expect(viewModel.isRefreshing).toBe(false);
});
~~~

Apply the same success-with-warning assertion to saveBatch and setActive so every mutation has one consistent contract.

- [ ] **Step 2: Run the ViewModel test and confirm the new tests fail**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/EmployeeCapabilityViewModel.test.ts --runInBand
~~~

Expected: FAIL because refreshErrorMessage, isRefreshing, and retryRefresh do not exist and save currently returns false after a refresh failure.

- [ ] **Step 3: Implement the partial-success contract**

In EmployeeCapabilityViewModel:

~~~ts
public refreshErrorMessage?: string;
public isRefreshing = false;
~~~

Clear refreshErrorMessage when a new load or mutation begins. Change save, saveBatch, and setActive to return true once the mutation succeeds, even if reloadAfterMutation records a warning:

~~~ts
public async save(draft: IEmployeeCapabilityDraft, id?: number): Promise<boolean> {
  this.isSaving = true;
  this.errorMessage = undefined;
  this.refreshErrorMessage = undefined;
  try {
    if (id !== undefined) await this.service.update(id, draft);
    else await this.service.create(draft);
    await this.reloadAfterMutation();
    return true;
  } catch (error) {
    this.errorMessage = this.messageOf(error, 'Không thể lưu năng lực.');
    return false;
  } finally {
    this.isSaving = false;
  }
}
~~~

Use the same control flow for saveBatch and setActive. Implement refresh methods as:

~~~ts
public async retryRefresh(): Promise<boolean> {
  this.isRefreshing = true;
  this.refreshErrorMessage = undefined;
  try {
    this.snapshot = await this.service.getSnapshot();
    return true;
  } catch (error) {
    this.refreshErrorMessage = this.messageOf(
      error,
      'Không thể tải lại ma trận năng lực.',
    );
    return false;
  } finally {
    this.isRefreshing = false;
  }
}

private async reloadAfterMutation(): Promise<void> {
  try {
    this.snapshot = await this.service.getSnapshot();
  } catch (error) {
    const detail = this.messageOf(error, 'Không thể tải lại ma trận năng lực.');
    this.refreshErrorMessage = 'Đã lưu năng lực nhưng chưa thể làm mới dữ liệu. ' + detail;
  }
}
~~~

The create or status mutation is never replayed by retryRefresh.

- [ ] **Step 4: Add a failing management-panel warning test**

In test/features/supportOrganization/ui/EmployeeCapabilityManagementPanel.test.tsx, simulate a successful create followed by getSnapshot rejection. Assert that:

- the capability form closes because the mutation succeeded;
- a warning MessageBar contains Đã lưu năng lực nhưng chưa thể làm mới dữ liệu;
- the Thử tải lại action is disabled while isRefreshing is true;
- invoking it calls getSnapshot again and does not call create again.

- [ ] **Step 5: Render the refresh warning and retry action**

In EmployeeCapabilityManagementPanel, keep errorMessage for blocking or mutation errors and add:

~~~tsx
{viewModel.refreshErrorMessage && (
  <MessageBar
    messageBarType={MessageBarType.warning}
    role='status'
    aria-live='polite'
  >
    <Stack horizontal wrap verticalAlign='center' tokens={{ childrenGap: 8 }}>
      <span>{viewModel.refreshErrorMessage}</span>
      <DefaultButton
        text='Thử tải lại'
        disabled={viewModel.isRefreshing}
        onClick={() => {
          void viewModel.retryRefresh().then(forceRender);
          forceRender();
        }}
        styles={{ root: { minHeight: '44px' } }}
      />
    </Stack>
  </MessageBar>
)}
~~~

Do not reuse the red error styling for this partial-success state.

- [ ] **Step 6: Run the capability ViewModel and management-panel tests**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/EmployeeCapabilityViewModel.test.ts test/features/supportOrganization/ui/EmployeeCapabilityManagementPanel.test.tsx --runInBand
~~~

Expected: PASS. A successful mutation never becomes a false failure solely because its refresh failed.

**Commit suggestion (do not execute unless the user explicitly requests):** fix(adm): distinguish capability save from refresh failure

---

## Task 4: Add quick capability creation and capability-only team refresh

**Files:**

- Create: src/features/supportOrganization/ui/components/EmployeeCapabilityQuickCreateDialog.tsx
- Create: test/features/supportOrganization/ui/EmployeeCapabilityQuickCreateDialog.test.tsx
- Modify: src/features/supportOrganization/ui/viewModels/SupportTeamViewModel.ts
- Modify: test/features/supportOrganization/ui/SupportTeamViewModel.test.ts

- [ ] **Step 1: Write failing SupportTeamViewModel refresh tests**

Add tests using an injected capability service:

~~~ts
it('refreshes only the capability snapshot without reloading team data', async () => {
  const capabilitySnapshot = {
    capabilities: [],
    employees: [],
    domains: [],
    specializations: [],
    projects: [],
  };
  const capabilityService = {
    getSnapshot: jest.fn().mockResolvedValue(capabilitySnapshot),
  } as any;
  const teamLoad = jest.spyOn(service, 'getAllTeams');
  const viewModel = new SupportTeamViewModel(
    service,
    undefined,
    undefined,
    undefined,
    capabilityService,
  );

  await expect(viewModel.refreshCapabilities()).resolves.toBe(true);

  expect(viewModel.capabilitySnapshot).toBe(capabilitySnapshot);
  expect(teamLoad).not.toHaveBeenCalled();
  expect(viewModel.capabilityErrorMessage).toBeUndefined();
});

it('fails closed and preserves membership draft when capability refresh fails', async () => {
  const capabilityService = {
    getSnapshot: jest.fn().mockRejectedValue(new Error('Mất kết nối')),
  } as any;
  const viewModel = new SupportTeamViewModel(
    service,
    undefined,
    undefined,
    undefined,
    capabilityService,
  );
  viewModel.createNewTeam();
  viewModel.setFormData({ memberIds: ['NV001'] });

  await expect(viewModel.refreshCapabilities()).resolves.toBe(false);

  expect(viewModel.formData.memberIds).toEqual(['NV001']);
  expect(viewModel.capabilitySnapshot).toBeUndefined();
  expect(viewModel.capabilityErrorMessage).toBe('Mất kết nối');
});
~~~

Use the actual constructor defaults already supported by SupportTeamViewModel; if a RoutingService fixture is required by the test compiler, reuse the beforeEach fixture and pass it explicitly.

- [ ] **Step 2: Run the SupportTeamViewModel test and confirm it fails on the missing method**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/SupportTeamViewModel.test.ts --runInBand
~~~

Expected: FAIL because refreshCapabilities does not exist.

- [ ] **Step 3: Implement capability-only refresh**

Add to SupportTeamViewModel:

~~~ts
public async refreshCapabilities(): Promise<boolean> {
  if (!this.capabilityService) {
    this.capabilitySnapshot = undefined;
    this.capabilityErrorMessage = undefined;
    return true;
  }

  this.isCapabilityLoading = true;
  this.capabilityErrorMessage = undefined;
  try {
    this.capabilitySnapshot = await this.capabilityService.getSnapshot();
    return true;
  } catch (error) {
    this.capabilitySnapshot = undefined;
    this.capabilityErrorMessage = error instanceof Error
      ? error.message
      : String(error);
    return false;
  } finally {
    this.isCapabilityLoading = false;
  }
}
~~~

Do not call loadData from this method: team selection, formData, and membership draft must remain intact.

- [ ] **Step 4: Write failing quick-create controller tests**

Create test/features/supportOrganization/ui/EmployeeCapabilityQuickCreateDialog.test.tsx. Mock EmployeeCapabilityFormDialog and SidePanel so its callbacks can be invoked directly. Cover:

- opening loads a capability snapshot and forwards initialValues unchanged;
- successful onSave calls service.create, then onCreated exactly once, and returns true to close the form;
- failed create returns false, keeps the form open, preserves the draft in the form component, and does not call onCreated;
- successful create followed by the quick ViewModel refresh failure still calls onCreated, because the team ViewModel performs the authoritative eligibility refresh;
- initial snapshot load failure shows a retry action inside the open side panel.

- [ ] **Step 5: Run the quick-create test and confirm it fails because the component does not exist**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/EmployeeCapabilityQuickCreateDialog.test.tsx --runInBand
~~~

Expected: FAIL with a module-resolution error.

- [ ] **Step 6: Implement the quick-create controller**

Create src/features/supportOrganization/ui/components/EmployeeCapabilityQuickCreateDialog.tsx with this public contract:

~~~ts
export interface IEmployeeCapabilityQuickCreateDialogProps {
  readonly isOpen: boolean;
  readonly service: EmployeeCapabilityService;
  readonly initialValues?: IEmployeeCapabilityFormInitialValues;
  onDismiss(): void;
  onCreated(): Promise<void> | void;
}
~~~

Implementation requirements:

- Create one EmployeeCapabilityViewModel per service with useMemo.
- On each closed-to-open transition, call viewModel.load and rerender after completion.
- While the initial snapshot is loading, render an open SidePanel titled Bổ sung năng lực containing PageState kind loading.
- When the initial load fails with an empty snapshot, render the same SidePanel with PageState kind error and a Thử lại action that calls viewModel.retry.
- Once loaded, render EmployeeCapabilityFormDialog with initialValues, the quick ViewModel snapshot, project paging, save, and saveBatch.
- The save callbacks return false on mutation failure. On true, await onCreated and return true so EmployeeCapabilityFormDialog invokes onDismiss.

Use these callback bodies:

~~~ts
const save = React.useCallback(async (
  draft: IEmployeeCapabilityDraft,
): Promise<boolean> => {
  const saved = await viewModel.save(draft);
  forceRender();
  if (!saved) return false;
  await onCreated();
  return true;
}, [forceRender, onCreated, viewModel]);

const saveBatch = React.useCallback(async (
  draft: IEmployeeCapabilityBatchDraft,
): Promise<boolean> => {
  const saved = await viewModel.saveBatch(draft);
  forceRender();
  if (!saved) return false;
  await onCreated();
  return true;
}, [forceRender, onCreated, viewModel]);
~~~

No repository is constructed by this React component; the service comes from AdmHubPage.

- [ ] **Step 7: Run the Task 4 tests**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/SupportTeamViewModel.test.ts test/features/supportOrganization/ui/EmployeeCapabilityQuickCreateDialog.test.tsx --runInBand
~~~

Expected: PASS. Quick capability creation cannot write membership data, and capability refresh cannot reset the team draft.

**Commit suggestion (do not execute unless the user explicitly requests):** feat(adm): add explicit capability quick-create flow

---

## Task 5: Extract and integrate the Thành viên và năng lực section

**Files:**

- Modify: src/features/supportOrganization/domain/policies/TeamMemberEligibilityPolicy.ts
- Modify: test/features/supportOrganization/domain/TeamMemberEligibilityPolicy.test.ts
- Create: src/features/supportOrganization/ui/components/TeamMemberCapabilitySection.tsx
- Create: test/features/supportOrganization/ui/TeamMemberCapabilitySection.test.tsx
- Modify: src/features/supportOrganization/ui/components/SupportTeamMasterDetailPanel.tsx
- Modify: test/features/supportOrganization/ui/SupportTeamMasterDetailPanel.test.ts
- Modify: src/features/supportOrganization/pages/AdmHubPage.tsx

- [ ] **Step 1: Write failing policy tests for reusable matching rows**

Extend TeamMemberEligibilityPolicy.test.ts with assertions that a public matching selector:

- returns only active, currently effective capabilities whose Domain, Specialization, and Region match the filter;
- matches a TSS employee first by numeric list item id, then by employeeCode, then by Vietnamese display title;
- returns an empty array when the snapshot is unavailable;
- keeps filterEmployees fail-closed when requireCapability is true and the snapshot is unavailable.

The public signature is:

~~~ts
TeamMemberEligibilityPolicy.getMatchingCapabilities(
  employee,
  snapshot,
  { region: 'Miền Bắc', domainId: 3, specializationId: 22 },
)
~~~

- [ ] **Step 2: Run the policy test and confirm it fails on the missing selector**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/domain/TeamMemberEligibilityPolicy.test.ts --runInBand
~~~

Expected: FAIL because getMatchingCapabilities is not public.

- [ ] **Step 3: Refactor the policy without changing eligibility behavior**

Add:

~~~ts
public static getMatchingCapabilities(
  employee: ITssEmployee,
  snapshot: IEmployeeCapabilitySnapshot | undefined,
  filter: ITeamMemberEligibilityFilter,
): IEmployeeCapability[] {
  if (employee.status !== 'Active' || !snapshot) return [];
  return this.getEmployeeCapabilities(employee, snapshot)
    .filter((capability) => this.isActiveTaxonomyCapability(capability, snapshot))
    .filter((capability) => this.isCurrentlyEffective(capability))
    .filter((capability) => this.matchesTeamRegion(capability.region, filter.region))
    .filter((capability) =>
      filter.domainId === undefined || capability.domainId === filter.domainId)
    .filter((capability) =>
      filter.specializationId === undefined
      || capability.specializationId === filter.specializationId);
}
~~~

Make isEligible delegate capability matching to this method. Preserve the current fallback to the employee region only when there is no snapshot, capability is not required, and no taxonomy filter is active.

- [ ] **Step 4: Write the failing section tests**

Create test/features/supportOrganization/ui/TeamMemberCapabilitySection.test.tsx with fixtures for one active team, three employees, taxonomy, and capability snapshot. Cover:

1. Region is read-only and Lĩnh vực must be selected before Chuyên môn is enabled.
2. Selecting Lĩnh vực then Chuyên môn narrows PrimaryLeader, Member, and Backup suggestions through viewModel.getEligibleEmployees.
3. Technology is informational only and never appears in SupportTeamViewModel.formData.
4. The three membership labels are Trưởng nhóm chính, Thành viên chính, and Thành viên dự phòng; capability cards separately use Vai trò năng lực.
5. Capability cards show Chuyên môn, Cấp hỗ trợ, Khu vực, Vai trò năng lực, and Dự án when present.
6. Removing a member updates only formData.memberIds or formData.backupIds and never calls EmployeeCapabilityService.update or setActive.
7. When no candidate matches and the actor can manage, Bổ sung năng lực opens quick-create with specializationIds and the team region prefilled.
8. Capability create failure leaves membership draft unchanged.
9. Capability create success calls refreshCapabilities; a successful refresh recalculates candidate suggestions without saving the team.
10. Capability refresh failure renders a warning with Thử lại and leaves the membership draft unchanged.

- [ ] **Step 5: Run the section test and confirm it fails because the component does not exist**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/TeamMemberCapabilitySection.test.tsx --runInBand
~~~

Expected: FAIL with a module-resolution error.

- [ ] **Step 6: Create the focused section contract**

Create src/features/supportOrganization/ui/components/TeamMemberCapabilitySection.tsx:

~~~ts
export interface ITeamMemberCapabilitySectionProps {
  readonly viewModel: SupportTeamViewModel;
  readonly scopeReferenceService?: TeamScopeReferenceService;
  readonly employeeCapabilityService?: EmployeeCapabilityService;
  readonly canManageCapabilities: boolean;
  onChanged(): void;
}

interface ISupportTeamMemberFilter extends ITeamMemberEligibilityFilter {
  readonly technologyKey?: string;
}
~~~

Move these responsibilities out of SupportTeamMasterDetailPanel into the new component:

- EMPTY_TEAM_SCOPE_TAXONOMY, ISupportTeamMemberFilter, getActiveSpecializations, and capability-role labels;
- memberFilter, taxonomy, loading, error, reload version, and quick-create open state;
- taxonomy load and reset effects;
- domain, specialization, and technology options plus dependent-reset logic;
- eligible employees, leader options, member and backup suggestions;
- selected member and backup display values;
- the Primary Leader SearchableDropdown currently under Thông tin chung;
- the current Thành viên nhóm PivotItem content.

Rename the inner PivotItem to Thành viên và năng lực. Keep Primary Leader, Member, and Backup mutually exclusive by preserving the existing callback behavior.

- [ ] **Step 7: Add explicit capability creation and refresh**

The quick-create initial values must come only from the selected context:

~~~ts
const quickCreateInitialValues = React.useMemo(
  () => ({
    specializationIds: memberFilter.specializationId === undefined
      ? []
      : [memberFilter.specializationId],
    region: viewModel.formData.region,
  }),
  [memberFilter.specializationId, viewModel.formData.region],
);
~~~

Show Bổ sung năng lực when a specialization is selected and either no eligible employee exists or the user chooses to update capability data. Disable it while capability or taxonomy data is loading. Render:

~~~tsx
{employeeCapabilityService && canManageCapabilities && (
  <DefaultButton
    text='Bổ sung năng lực'
    iconProps={{ iconName: 'PeopleAdd' }}
    disabled={
      !viewModel.isEditing
      || isTaxonomyLoading
      || viewModel.isCapabilityLoading
      || memberFilter.specializationId === undefined
    }
    onClick={() => setIsQuickCreateOpen(true)}
    styles={{ root: { minHeight: '44px' } }}
  />
)}

{employeeCapabilityService && (
  <EmployeeCapabilityQuickCreateDialog
    isOpen={isQuickCreateOpen}
    service={employeeCapabilityService}
    initialValues={quickCreateInitialValues}
    onDismiss={() => setIsQuickCreateOpen(false)}
    onCreated={async () => {
      await viewModel.refreshCapabilities();
      onChanged();
    }}
  />
)}
~~~

When capabilityErrorMessage is present, the section remains fail-closed and renders:

~~~tsx
<MessageBar messageBarType={MessageBarType.warning} role='status'>
  <Stack horizontal wrap verticalAlign='center' tokens={{ childrenGap: 8 }}>
    <span>
      Chưa tải được ma trận năng lực. Danh sách ứng viên được khóa để tránh phân bổ sai.
    </span>
    <DefaultButton
      text='Thử lại'
      disabled={viewModel.isCapabilityLoading}
      onClick={() => {
        void viewModel.refreshCapabilities().then(onChanged);
        onChanged();
      }}
      styles={{ root: { minHeight: '44px' } }}
    />
  </Stack>
</MessageBar>
~~~

- [ ] **Step 8: Render capability summaries from the same policy**

Build assigned rows from primaryLeaderId, memberIds, and backupIds. For each employee, call TeamMemberEligibilityPolicy.getMatchingCapabilities with the team region and no Domain or Specialization filter so all currently valid capability rows for that team region are visible.

Render separate labels:

~~~tsx
<span>Vai trò trong nhóm: {assigned.teamRoleLabel}</span>
{assigned.capabilities.map((capability) => (
  <div key={capability.id} data-testid='team-member-capability-summary'>
    <span>Chuyên môn: {capability.specializationTitle}</span>
    <span>Cấp hỗ trợ: {capability.maxSupportLevel}</span>
    <span>Khu vực: {capability.region}</span>
    <span>Vai trò năng lực: {CAPABILITY_ROLE_LABELS[capability.capabilityRole]}</span>
    <span>
      Dự án: {capability.projectCode && capability.projectTitle
        ? capability.projectCode + ' — ' + capability.projectTitle
        : 'Áp dụng cho mọi dự án'}
    </span>
  </div>
))}
~~~

If a selected member has no effective matching capability, keep the member in the draft, show Không còn đủ điều kiện, and require the user to resolve it before saveTeam can pass validation. Never silently remove the member.

- [ ] **Step 9: Integrate the extracted section**

Modify ISupportTeamMasterDetailPanelProps:

~~~ts
readonly employeeCapabilityService?: EmployeeCapabilityService;
~~~

Delete the moved member-filter state, helpers, effects, derived values, Primary Leader field, and old Thành viên nhóm PivotItem from SupportTeamMasterDetailPanel. Render:

~~~tsx
<TeamMemberCapabilitySection
  viewModel={viewModel}
  scopeReferenceService={scopeReferenceService}
  employeeCapabilityService={employeeCapabilityService}
  canManageCapabilities={employeeCapabilityService !== undefined}
  onChanged={forceUpdate}
/>
~~~

Pass employeeCapabilityService from AdmHubPage as shown in Task 1. Do not change team save, deactivate, routing scope, simulator, HRM sync, audit, or permission-set behavior.

- [ ] **Step 10: Run policy, section, and parent-panel tests**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/domain/TeamMemberEligibilityPolicy.test.ts test/features/supportOrganization/ui/TeamMemberCapabilitySection.test.tsx test/features/supportOrganization/ui/SupportTeamMasterDetailPanel.test.ts --runInBand
~~~

Expected: PASS. Existing team actions still work, and the new section owns only member filtering, membership draft controls, capability summaries, and explicit quick creation.

**Commit suggestion (do not execute unless the user explicitly requests):** feat(adm): integrate capability-aware team membership

---

## Task 6: Finish mobile action ownership, responsive checkpoints, and accessibility

**Files:**

- Modify: src/features/supportOrganization/ui/components/EmployeeCapabilityManagementPanel.tsx
- Modify: test/features/supportOrganization/ui/EmployeeCapabilityManagementPanel.test.tsx
- Modify: src/features/supportOrganization/ui/components/TeamMemberCapabilitySection.tsx
- Modify: test/features/supportOrganization/ui/TeamMemberCapabilitySection.test.tsx
- Modify: test/features/supportOrganization/pages/AdmHubPage.test.ts

- [ ] **Step 1: Write failing mobile action ownership tests**

Add mobile-action assertions:

- EmployeeCapabilityManagementPanel defaults its owner to adm:capabilities.
- Passing mobileActionOwnerKey equal to adm:teams:capabilities registers that exact owner.
- AdmHubPage does not register adm:teams while the selected inner view is capabilities.
- Switching back to teams unmounts the capability panel and restores the page-owned team action.

- [ ] **Step 2: Add the configurable owner**

Extend the management-panel props and default:

~~~ts
export interface IEmployeeCapabilityManagementPanelProps {
  readonly service: EmployeeCapabilityService;
  readonly context?: WebPartContext;
  readonly mobileActionOwnerKey?: string;
}

export const EmployeeCapabilityManagementPanel: React.FC<
  IEmployeeCapabilityManagementPanelProps
> = ({
  service,
  context,
  mobileActionOwnerKey = 'adm:capabilities',
}) => {
  // existing state and behavior
  useRegisterMobileActions(mobileActionOwnerKey, mobileActions);
  // existing render
};
~~~

Do not register two owners from one rendered mode.

- [ ] **Step 3: Write the responsive checkpoint tests**

In TeamMemberCapabilitySection.test.tsx, mock useIsMobile so each width can be driven directly. Verify:

~~~ts
it.each([
  [375, 'minmax(0, 1fr)'],
  [768, 'minmax(0, 1fr)'],
  [900, 'repeat(2, minmax(0, 1fr))'],
  [1024, 'repeat(2, minmax(0, 1fr))'],
  [1440, 'repeat(3, minmax(0, 1fr))'],
])('uses the member-filter grid expected at %ipx', (width, columns) => {
  mockViewportWidth = width;
  const renderer = renderSection();
  expect(renderer.root.findByProps({
    'data-testid': 'team-member-capability-filter-grid',
  }).props.style.gridTemplateColumns).toBe(columns);
});
~~~

Also assert:

- no section root sets overflowX to auto;
- Bổ sung năng lực and Thử lại controls have a minimum 44px hit target;
- dynamic candidate counts and refresh warnings use role status and aria-live polite;
- the capability-role text and membership-role text remain visibly distinct;
- icon-only actions retain title and ariaLabel.

- [ ] **Step 4: Implement the responsive grid and accessible live regions**

In TeamMemberCapabilitySection:

~~~ts
const isMobile = useIsMobile();
const isTabletOrSmaller = useIsMobile(1024);
const filterGridColumns = isMobile
  ? 'minmax(0, 1fr)'
  : isTabletOrSmaller
    ? 'repeat(2, minmax(0, 1fr))'
    : 'repeat(3, minmax(0, 1fr))';
~~~

Apply it to the filter grid:

~~~tsx
<div
  data-testid='team-member-capability-filter-grid'
  style={{
    display: 'grid',
    gridTemplateColumns: filterGridColumns,
    gap: '12px',
    minWidth: 0,
  }}
>
~~~

Keep the root at maxWidth 100%, minWidth 0, and overflowX hidden. On mobile, the existing master-to-detail flow remains the navigation pattern and both form panels remain full-width through the established SidePanel behavior.

- [ ] **Step 5: Run the responsive and mobile-action tests**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/TeamMemberCapabilitySection.test.tsx test/features/supportOrganization/ui/EmployeeCapabilityManagementPanel.test.tsx test/features/supportOrganization/pages/AdmHubPage.test.ts --runInBand
~~~

Expected: PASS at all five width checkpoints and with one active mobile action owner per inner view.

**Commit suggestion (do not execute unless the user explicitly requests):** fix(adm): complete unified workspace responsive behavior

---

## Task 7: Run focused regression, build, and change-impact verification

**Files:**

- Verify all files changed in Tasks 1–6.
- Do not modify unrelated files to make the checks pass.

- [ ] **Step 1: Run the complete focused support-organization suite**

Run:

~~~powershell
.\node_modules\.bin\jest test/features/supportOrganization/navigation/teamCapabilityNavigation.test.ts test/features/supportOrganization/pages/AdmHubPage.test.ts test/features/supportOrganization/ui/TeamCapabilityWorkspace.test.tsx test/features/supportOrganization/ui/EmployeeCapabilityFormDialog.test.ts test/features/supportOrganization/ui/EmployeeCapabilityViewModel.test.ts test/features/supportOrganization/ui/EmployeeCapabilityManagementPanel.test.tsx test/features/supportOrganization/ui/EmployeeCapabilityQuickCreateDialog.test.tsx test/features/supportOrganization/ui/TeamMemberCapabilitySection.test.tsx test/features/supportOrganization/ui/SupportTeamViewModel.test.ts test/features/supportOrganization/ui/SupportTeamMasterDetailPanel.test.ts test/features/supportOrganization/domain/TeamMemberEligibilityPolicy.test.ts --runInBand
~~~

Expected: PASS with no snapshot updates accepted blindly.

- [ ] **Step 2: Run the project build**

Run:

~~~powershell
npm run build
~~~

Expected: PASS under the repository's SPFx/TypeScript pipeline. Fix only errors caused by this feature.

- [ ] **Step 3: Inspect the worktree without mutating Git state**

Run:

~~~powershell
git status --short
git diff -- src/features/supportOrganization test/features/supportOrganization
~~~

Confirm that:

- no environment, SharePoint schema, generated config, lockfile, or src/core file changed;
- no specialization or technology field was added to team or membership persistence;
- quick capability creation does not call team save;
- membership callbacks do not call capability update, setActive, or repository methods;
- legacy tab normalization preserves unrelated query parameters.

- [ ] **Step 4: Run GitNexus change detection before any commit is proposed**

Call GitNexus detect_changes for the current repository with the implementation scope. Because the existing index may still be stale, use its result as an additional signal and reconcile every reported dependency against the source diff and passing tests. Do not claim complete impact coverage if AdmHubPage remains unresolved.

- [ ] **Step 5: Perform the manual acceptance pass**

Verify in the browser or SPFx workbench:

1. ADM shows one Nhóm và năng lực top-level tab.
2. The inner switch works with keyboard input and browser back/forward.
3. A legacy tab=capabilities link becomes tab=teams&view=capabilities.
4. At 375px, 768px, 900px, 1024px, and 1440px there is no unintended horizontal page scroll.
5. Filtering by Lĩnh vực and Chuyên môn changes candidate suggestions but does not alter persisted membership fields.
6. An existing-capability employee can be added and only the team save writes membership.
7. Bổ sung năng lực requires employee, capability role, effective-from date, and all existing validation.
8. Capability failure keeps the dialog input and membership draft.
9. Capability success followed by refresh failure shows a retry warning without replaying create.
10. Removing a member leaves the employee's capability record unchanged.

- [ ] **Step 6: Report the handoff**

List the exact files changed, focused-test result, build result, GitNexus limitation or findings, and any remaining risk. Keep all changes unstaged for user review.

**Commit suggestion (do not execute unless the user explicitly requests):** feat(adm): deliver unified team and capability workspace
