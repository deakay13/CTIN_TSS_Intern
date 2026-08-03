# Support Team Principal Live Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chỉ cho phép tạo gán quyền Đội HTKT từ các đội active có thật trong `TSS_SupportTeams`, không fallback mock ở môi trường live và tạm khóa Nhóm M365.

**Architecture:** `AdmHubPage` tiếp tục là composition point nối `supportOrganization` với `supportAccess`. `SupportOrganizationService` xác minh lại `teamCode` qua repository ngay trước khi lưu; `SupportTeamViewModel` cung cấp facade cho trang; dialog chỉ hiển thị state/options được truyền vào và không tự chọn nguồn dữ liệu.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, Jest 29, `react-test-renderer`.

## Global Constraints

- Giữ luồng trách nhiệm `Page/Component → ViewModel → Service → Repository`.
- Không tạo phụ thuộc trực tiếp mới từ `supportAccess` sang `supportOrganization`.
- Môi trường SharePoint chỉ dùng `SharePointSupportTeamRepository`; mock chỉ đi qua `SupportTeamRepositoryMock` khi repository mock được inject.
- `PrincipalKey` của `SupportTeam` tiếp tục lưu canonical `teamCode`; không đổi SharePoint schema.
- Nhóm M365 bị tạm khóa; không tích hợp Microsoft Graph/Entra ID trong plan này.
- Toàn bộ nhãn, placeholder và thông báo UI mới phải là tiếng Việt thuần; `M365`, `HTKT`, `SPFx` là tên/viết tắt được phép.
- Action button dùng solid hoặc crisp outline; status badge `Tạm hoãn` dùng pastel và không có affordance click.
- Responsive bắt buộc: mobile `<= 768px`, tablet `769px–1024px`, desktop `>= 1025px`; checkpoint tại 375px, 900px và 1440px.
- Giữ tương thích React 17 và Fluent UI v8; không khai báo React component bên trong component khác.
- Không thêm dependency, không sửa `.env`, không sửa trực tiếp `src/config/EnvConfig.ts`, không cập nhật lockfile.
- Bảo toàn toàn bộ thay đổi đang có trong dirty worktree; không refactor ngoài phạm vi.
- Không tự động `git add`, commit, push hoặc tạo PR. Các bước commit dưới đây chỉ là cổng tùy chọn và chỉ chạy khi người dùng yêu cầu rõ ràng trong lượt triển khai.
- GitNexus hiện chưa index repository `ctin-tss`; ghi nhận hạn chế này khi triển khai và không tự chạy index/analyze nếu chưa được người dùng cho phép.

---

## File Map

### Files modified

- `src/features/supportOrganization/services/SupportOrganizationService.ts`
  - Định nghĩa kết quả validation và xác minh canonical active `teamCode`.
- `src/features/supportOrganization/ui/viewModels/SupportTeamViewModel.ts`
  - Cung cấp `assignableTeams` và facade `validateAssignableTeam`.
- `src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx`
  - Xóa fallback mock cho team/group, khóa M365, thêm Team ComboBox và state loading/error/empty.
- `src/features/supportOrganization/pages/AdmHubPage.tsx`
  - Điều phối tải/reload team, map active suggestions, revalidate trước khi gọi assignment VM.
- `test/features/supportOrganization/services/SupportOrganizationService.test.ts`
  - Test active, missing, inactive, empty code và lỗi repository.
- `test/features/supportOrganization/ui/SupportTeamViewModel.test.ts`
  - Test lọc assignable teams và ủy quyền validation.
- `test/features/supportAccess/ui/CreateAssignmentDialog.test.ts`
  - Test M365 disabled, không fallback mock, bắt buộc chọn option, state và lỗi save.

### File created

- `test/features/supportOrganization/pages/AdmHubPage.test.ts`
  - Integration-style component test cho source mock theo DI, lọc active và revalidation trước save.

---

## Execution Preflight

- [ ] Run `git status --short` and record the existing dirty-worktree files before editing.
- [ ] Call GitNexus `list_repos`. If `ctin-tss` is indexed, run `query`, `context`
  and upstream `impact` for `SupportOrganizationService`, `SupportTeamViewModel`,
  `CreateAssignmentDialog` and `AdmHubPage` before modifying them.
- [ ] If `ctin-tss` is still absent from GitNexus, record that limitation and
  continue with direct file/test evidence; do not start indexing without explicit
  user authorization.
- [ ] Read the current versions of every target file because the worktree already
  contains user changes that must be preserved.

---

### Task 1: Add canonical Support Team validation to the service

**Files:**
- Modify: `src/features/supportOrganization/services/SupportOrganizationService.ts`
- Test: `test/features/supportOrganization/services/SupportOrganizationService.test.ts`

**Interfaces:**
- Consumes: `ISupportTeamRepository.getTeamByCode(teamCode: string): Promise<ISupportTeam | null>`.
- Produces:

```ts
export type AssignableTeamValidationResult =
  | { isValid: true; teamCode: string }
  | { isValid: false; message: string };

SupportOrganizationService.validateAssignableTeam(
  teamCode: string
): Promise<AssignableTeamValidationResult>;
```

- [ ] **Step 1: Write failing service tests**

Add this block inside `describe('SupportOrganizationService', ...)`:

```ts
describe('validateAssignableTeam', () => {
  it('returns the canonical code for an active team', async () => {
    const result = await service.validateAssignableTeam('  team_net_hn  ');

    expect(result).toEqual({ isValid: true, teamCode: 'TEAM_NET_HN' });
  });

  it('rejects an empty team code', async () => {
    const result = await service.validateAssignableTeam('   ');

    expect(result).toEqual({
      isValid: false,
      message: 'Vui lòng chọn một Đội HTKT trong danh sách.',
    });
  });

  it('rejects a missing or inactive team', async () => {
    await expect(service.validateAssignableTeam('TEAM_DOES_NOT_EXIST')).resolves.toEqual({
      isValid: false,
      message: 'Đội HTKT không còn khả dụng. Vui lòng chọn lại.',
    });
    await expect(service.validateAssignableTeam('TEAM_LEGACY')).resolves.toEqual({
      isValid: false,
      message: 'Đội HTKT không còn khả dụng. Vui lòng chọn lại.',
    });
  });

  it('hides repository details when validation cannot reach the data source', async () => {
    jest.spyOn(teamRepo, 'getTeamByCode').mockRejectedValueOnce(new Error('SharePoint 503'));

    await expect(service.validateAssignableTeam('TEAM_NET_HN')).resolves.toEqual({
      isValid: false,
      message: 'Không thể kiểm tra Đội HTKT lúc này. Vui lòng thử lại.',
    });
  });
});
```

- [ ] **Step 2: Run the focused test and confirm the red state**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/services/SupportOrganizationService.test.ts
```

Expected: FAIL because `validateAssignableTeam` does not exist.

- [ ] **Step 3: Implement the validation result and service method**

Export the result type near the imports in `SupportOrganizationService.ts`, then add the method next to `getAllTeams`:

```ts
export type AssignableTeamValidationResult =
  | { isValid: true; teamCode: string }
  | { isValid: false; message: string };

public async validateAssignableTeam(teamCode: string): Promise<AssignableTeamValidationResult> {
  const normalizedCode = (teamCode || '').trim();
  if (!normalizedCode) {
    return {
      isValid: false,
      message: 'Vui lòng chọn một Đội HTKT trong danh sách.',
    };
  }

  try {
    const team = await this.teamRepo.getTeamByCode(normalizedCode);
    const canonicalCode = team?.teamCode?.trim();
    if (!team || team.status !== 'Active' || !canonicalCode) {
      return {
        isValid: false,
        message: 'Đội HTKT không còn khả dụng. Vui lòng chọn lại.',
      };
    }

    return { isValid: true, teamCode: canonicalCode };
  } catch {
    return {
      isValid: false,
      message: 'Không thể kiểm tra Đội HTKT lúc này. Vui lòng thử lại.',
    };
  }
}
```

- [ ] **Step 4: Run the focused test and confirm green**

Run the command from Step 2.

Expected: PASS; all existing `SupportOrganizationService` tests remain green.

- [ ] **Step 5: Optional commit gate**

Only if the user explicitly requests a commit in the current implementation turn:

```powershell
git add src/features/supportOrganization/services/SupportOrganizationService.ts test/features/supportOrganization/services/SupportOrganizationService.test.ts
git commit -m "feat(adm): validate support team assignment principals"
```

Otherwise leave the changes unstaged in the worktree.

---

### Task 2: Expose assignable teams through SupportTeamViewModel

**Files:**
- Modify: `src/features/supportOrganization/ui/viewModels/SupportTeamViewModel.ts`
- Test: `test/features/supportOrganization/ui/SupportTeamViewModel.test.ts`

**Interfaces:**
- Consumes: `SupportOrganizationService.validateAssignableTeam(teamCode)` from Task 1.
- Produces:

```ts
SupportTeamViewModel.assignableTeams: ISupportTeam[];
SupportTeamViewModel.validateAssignableTeam(
  teamCode: string
): Promise<AssignableTeamValidationResult>;
```

- [ ] **Step 1: Write failing ViewModel tests**

Add these tests to `SupportTeamViewModel.test.ts`:

```ts
it('exposes only active teams with a non-empty team code as assignable', async () => {
  await vm.loadData();

  expect(vm.assignableTeams.length).toBeGreaterThan(0);
  expect(vm.assignableTeams.every((team) => team.status === 'Active')).toBe(true);
  expect(vm.assignableTeams.every((team) => team.teamCode.trim().length > 0)).toBe(true);
  expect(vm.assignableTeams.some((team) => team.teamCode === 'TEAM_LEGACY')).toBe(false);
});

it('delegates assignment validation to SupportOrganizationService', async () => {
  const validate = jest.spyOn(service, 'validateAssignableTeam');

  const result = await vm.validateAssignableTeam(' team_net_hn ');

  expect(validate).toHaveBeenCalledWith(' team_net_hn ');
  expect(result).toEqual({ isValid: true, teamCode: 'TEAM_NET_HN' });
});
```

- [ ] **Step 2: Run the focused test and confirm the red state**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/ui/SupportTeamViewModel.test.ts
```

Expected: FAIL because `assignableTeams` and `validateAssignableTeam` are missing.

- [ ] **Step 3: Add the ViewModel facade**

Update the service import and add the getter/method near `filteredTeams`:

```ts
import {
  AssignableTeamValidationResult,
  SupportOrganizationService,
} from '../../services/SupportOrganizationService';

public get assignableTeams(): ISupportTeam[] {
  return this.teams.filter(
    (team) => team.status === 'Active' && Boolean(team.teamCode && team.teamCode.trim())
  );
}

public validateAssignableTeam(teamCode: string): Promise<AssignableTeamValidationResult> {
  return this.service.validateAssignableTeam(teamCode);
}
```

- [ ] **Step 4: Run Task 1 and Task 2 tests together**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/services/SupportOrganizationService.test.ts test/features/supportOrganization/ui/SupportTeamViewModel.test.ts
```

Expected: PASS.

- [ ] **Step 5: Optional commit gate**

Only with explicit user authorization:

```powershell
git add src/features/supportOrganization/ui/viewModels/SupportTeamViewModel.ts test/features/supportOrganization/ui/SupportTeamViewModel.test.ts
git commit -m "feat(adm): expose assignable support teams"
```

Otherwise leave changes unstaged.

---

### Task 3: Make CreateAssignmentDialog source-safe and selection-only for teams

**Files:**
- Modify: `src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx`
- Test: `test/features/supportAccess/ui/CreateAssignmentDialog.test.ts`

**Interfaces:**
- Consumes: team suggestions and load state supplied by the page.
- Produces:

```ts
export type TeamSuggestionState = 'loading' | 'ready' | 'empty' | 'error';

export type CreateAssignmentResult =
  | { success: true }
  | { success: false; message: string };

export interface IPrincipalSuggestion {
  name: string;
  key: string;
  title: string;
}

export interface CreateAssignmentParams {
  principalKey: string;
  principalType: PrincipalType;
  permissionSetId: number | string;
  permissionSetCode: string;
  dataScopeJson: string;
}
```

`ICreateAssignmentDialogProps` changes:

```ts
userSuggestions?: IPrincipalSuggestion[];
teamSuggestions: IPrincipalSuggestion[];
teamSuggestionState: TeamSuggestionState;
onReloadTeamSuggestions: () => Promise<void> | void;
onSave: (params: CreateAssignmentParams) => Promise<CreateAssignmentResult>;
```

Remove `groupSuggestions`; do not change the `PrincipalType` domain union.

- [ ] **Step 1: Update the Fluent UI test mock and render helper**

Add `ComboBox` to the test import and mock:

```ts
import { ActionButton, ComboBox, TextField } from '@fluentui/react';

ComboBox: component('combo-box'),
```

Change the helper defaults so existing User tests continue through the new contract:

```ts
const renderDialog = (
  onSave = jest.fn().mockResolvedValue({ success: true }),
  overrides: Record<string, unknown> = {}
): ReactTestRenderer => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(CreateAssignmentDialog, {
      isOpen: true,
      permissionSets,
      userSuggestions: [{ name: 'Nguyễn Văn Minh', key: 'minhnv@ctin.vn', title: 'Kỹ sư HTKT' }],
      teamSuggestions: [{ name: 'Đội Hạ tầng Mạng Hà Nội', key: 'TEAM_NET_HN', title: 'Khu vực: Bắc' }],
      teamSuggestionState: 'ready',
      onReloadTeamSuggestions: jest.fn().mockResolvedValue(undefined),
      isLoading: false,
      onDismiss: jest.fn(),
      onSave,
      ...overrides,
    }));
  });
  return renderer;
};
```

- [ ] **Step 2: Add failing behavior tests**

Add focused tests:

```ts
it('disables M365 and labels it as postponed', () => {
  const renderer = renderDialog();
  const m365Button = renderer.root.findByProps({ 'aria-label': 'Nhóm M365' });

  expect(m365Button.props.disabled).toBe(true);
  expect(renderer.root.findByProps({ className: 'adm-principal-status-badge' }).children).toContain('Tạm hoãn');
});

it('does not fall back to hard-coded teams when the live list is empty', () => {
  const renderer = renderDialog(undefined, {
    teamSuggestions: [],
    teamSuggestionState: 'empty',
  });
  act(() => renderer.root.findByProps({ 'aria-label': 'Đội HTKT' }).props.onClick());

  expect(renderer.root.findByType(ComboBox).props.options).toEqual([]);
  expect(JSON.stringify(renderer.toJSON())).not.toContain('TEAM_NORTH_TSS');
  expect(JSON.stringify(renderer.toJSON())).toContain('Chưa có Đội HTKT đang hoạt động.');
});

it('requires selecting a Support Team option before save', async () => {
  const onSave = jest.fn().mockResolvedValue({ success: true });
  const renderer = renderDialog(onSave);
  act(() => renderer.root.findByProps({ 'aria-label': 'Đội HTKT' }).props.onClick());

  await save(renderer);

  expect(onSave).not.toHaveBeenCalled();
  expect(JSON.stringify(renderer.toJSON())).toContain('Vui lòng chọn một Đội HTKT trong danh sách.');
});

it('saves only the selected Support Team option', async () => {
  const onSave = jest.fn().mockResolvedValue({ success: true });
  const renderer = renderDialog(onSave);
  act(() => renderer.root.findByProps({ 'aria-label': 'Đội HTKT' }).props.onClick());
  act(() => renderer.root.findByType(ComboBox).props.onChange(undefined, { key: 'TEAM_NET_HN' }));

  await save(renderer);

  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
    principalType: 'SupportTeam',
    principalKey: 'TEAM_NET_HN',
  }));
});

it('keeps the dialog open and shows the save result message', async () => {
  const onDismiss = jest.fn();
  const onSave = jest.fn().mockResolvedValue({
    success: false,
    message: 'Đội HTKT không còn khả dụng. Vui lòng chọn lại.',
  });
  const renderer = renderDialog(onSave, { onDismiss });
  act(() => renderer.root.findByProps({ 'aria-label': 'Đội HTKT' }).props.onClick());
  act(() => renderer.root.findByType(ComboBox).props.onChange(undefined, { key: 'TEAM_NET_HN' }));

  await save(renderer);

  expect(onDismiss).not.toHaveBeenCalled();
  expect(JSON.stringify(renderer.toJSON())).toContain('Đội HTKT không còn khả dụng. Vui lòng chọn lại.');
});

it('renders reload for a team source error', async () => {
  const reload = jest.fn().mockResolvedValue(undefined);
  const renderer = renderDialog(undefined, {
    teamSuggestions: [],
    teamSuggestionState: 'error',
    onReloadTeamSuggestions: reload,
  });
  act(() => renderer.root.findByProps({ 'aria-label': 'Đội HTKT' }).props.onClick());
  await act(async () => renderer.root.findByProps({ 'aria-label': 'Tải lại danh sách Đội HTKT' }).props.onClick());

  expect(reload).toHaveBeenCalledTimes(1);
});
```

Extend the responsive test with:

```ts
expect(renderer.root.findByProps({ className: 'adm-principal-type-grid' })).toBeDefined();
```

- [ ] **Step 3: Run the dialog test and confirm the red state**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportAccess/ui/CreateAssignmentDialog.test.ts
```

Expected: FAIL because the new props/types, ComboBox behavior and disabled M365 control do not exist.

- [ ] **Step 4: Replace mock fallback and define the new prop contract**

In `CreateAssignmentDialog.tsx`:

1. Import `ComboBox` and `IComboBoxOption` from `@fluentui/react`.
2. Add the exported types above.
3. Remove `groupSuggestions`, `MOCK_GROUP_SUGGESTIONS`, `MOCK_TEAM_SUGGESTIONS`, `effectiveGroupSuggestions` and `effectiveTeamSuggestions`.
4. Keep the existing User fallback unchanged because it is outside this feature.

Build options only from props:

```ts
const teamOptions: IComboBoxOption[] = React.useMemo(
  () => teamSuggestions.map((team) => ({
    key: team.key,
    text: `${team.name} — ${team.key}`,
    data: team,
  })),
  [teamSuggestions]
);
```

- [ ] **Step 5: Implement accessible principal cards and responsive layout**

Render the principal cards as top-level `<button type="button">` elements inside:

```tsx
<div className="adm-principal-type-grid">
```

Use these descriptor values:

```ts
[
  { key: 'User' as PrincipalType, label: 'Cá nhân', icon: 'Contact', disabled: false },
  { key: 'M365Group' as PrincipalType, label: 'Nhóm M365', icon: 'Group', disabled: true },
  { key: 'SupportTeam' as PrincipalType, label: 'Đội HTKT', icon: 'People', disabled: false },
]
```

Render them with the existing principal reset behavior:

```tsx
{principalTypeCards.map((card) => {
  const isSelected = principalType === card.key;
  return (
    <button
      key={card.key}
      type="button"
      aria-label={card.label}
      aria-pressed={isSelected}
      aria-disabled={card.disabled}
      disabled={card.disabled}
      onClick={() => {
        if (card.disabled) return;
        setPrincipalType(card.key);
        setPrincipalKey('');
        setIsSuggestionsOpen(false);
      }}
      style={{
        minWidth: 0,
        minHeight: '72px',
        padding: '12px 8px',
        borderRadius: '8px',
        border: `1px solid ${isSelected ? '#0078d4' : '#cbd5e1'}`,
        backgroundColor: card.disabled ? '#f1f5f9' : isSelected ? '#0078d4' : '#ffffff',
        color: card.disabled ? '#94a3b8' : isSelected ? '#ffffff' : '#1e293b',
        cursor: card.disabled ? 'not-allowed' : 'pointer',
        boxShadow: card.disabled ? 'none' : '0 1px 3px rgba(15, 23, 42, 0.12)',
      }}
    >
      <Icon
        iconName={card.icon}
        style={{ color: 'inherit', display: 'block', fontSize: 22, margin: '0 auto 6px' }}
      />
      <span>{card.label}</span>
      {card.disabled && (
        <span className="adm-principal-status-badge">Tạm hoãn</span>
      )}
    </button>
  );
})}
```

Add CSS:

```css
.adm-principal-type-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 4px;
}
@media (max-width: 1024px) {
  .adm-principal-type-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 768px) {
  .adm-principal-type-grid { grid-template-columns: 1fr; }
}
.adm-principal-status-badge {
  border: 1px solid #cbd5e1;
  border-radius: 999px;
  background: #f8fafc;
  color: #64748b;
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
}
```

Active cards use solid `#0078d4` with white icon/text; inactive enabled cards
use white background, crisp border and shadow. Disabled M365 uses neutral gray
without hover/click affordance.

- [ ] **Step 6: Render a selection-only Team ComboBox and explicit source states**

For `principalType === 'SupportTeam'`, render:

```tsx
<ComboBox
  label="2. Định danh đối tượng"
  ariaLabel="Chọn Đội HTKT"
  selectedKey={principalKey || undefined}
  options={teamOptions}
  allowFreeform={false}
  autoComplete="on"
  disabled={isLoading || teamSuggestionState !== 'ready'}
  placeholder={teamSuggestionState === 'loading'
    ? 'Đang tải danh sách Đội HTKT...'
    : 'Chọn Đội HTKT'}
  onChange={(_, option) => setPrincipalKey(option ? String(option.key) : '')}
/>
```

Under the ComboBox:

- `empty`: warning `MessageBar` with `Chưa có Đội HTKT đang hoạt động.`
- `error`: error `MessageBar` plus crisp-outline `ActionButton` with
  `aria-label="Tải lại danh sách Đội HTKT"` and label `Tải lại`.
- `loading`: rely on the disabled placeholder; do not render mock options.

Use this exact state block:

```tsx
{teamSuggestionState === 'empty' && (
  <MessageBar messageBarType={MessageBarType.warning}>
    Chưa có Đội HTKT đang hoạt động.
  </MessageBar>
)}
{teamSuggestionState === 'error' && (
  <Stack tokens={{ childrenGap: 8 }}>
    <MessageBar messageBarType={MessageBarType.error}>
      Không thể tải danh sách Đội HTKT. Vui lòng thử lại.
    </MessageBar>
    <ActionButton
      aria-label="Tải lại danh sách Đội HTKT"
      onClick={onReloadTeamSuggestions}
      styles={{
        root: {
          alignSelf: 'flex-start',
          background: '#ffffff',
          border: '1px solid #0078d4',
          borderRadius: '6px',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.16)',
          color: '#0078d4',
          fontWeight: 600,
        },
      }}
    >
      Tải lại
    </ActionButton>
  </Stack>
)}
```

The existing custom TextField/suggestion list remains only for `User`.

- [ ] **Step 7: Enforce result handling and save disabled state**

At the start of `handleSave`, before generic `trimmedKey` validation:

```ts
if (principalType === 'M365Group') {
  setValidationError('Nhóm M365 đang tạm hoãn triển khai.');
  return;
}
if (principalType === 'SupportTeam' && !principalKey) {
  setValidationError('Vui lòng chọn một Đội HTKT trong danh sách.');
  return;
}
```

Replace boolean handling with:

```ts
const result = await onSave({
  principalKey: trimmedKey,
  principalType,
  permissionSetId: setId,
  permissionSetCode: setCode,
  dataScopeJson: formattedScopeJson,
});

if (result.success) {
  onDismiss();
} else {
  setValidationError(result.message);
}
```

Disable `ModalPrimaryButton` when:

```ts
const isTeamSelectionBlocked =
  principalType === 'SupportTeam' &&
  (teamSuggestionState !== 'ready' || !principalKey);
```

Pass `disabled={isLoading || isTeamSelectionBlocked}` while preserving the
existing `loading={isLoading}`.

- [ ] **Step 8: Run the dialog tests and confirm green**

Run the command from Step 3.

Expected: PASS, including the existing Data Scope tests.

- [ ] **Step 9: Optional commit gate**

Only with explicit user authorization:

```powershell
git add src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx test/features/supportAccess/ui/CreateAssignmentDialog.test.ts
git commit -m "feat(adm): require support team selection for assignments"
```

Otherwise leave changes unstaged.

---

### Task 4: Wire live team state and pre-save validation in AdmHubPage

**Files:**
- Modify: `src/features/supportOrganization/pages/AdmHubPage.tsx`
- Create: `test/features/supportOrganization/pages/AdmHubPage.test.ts`

**Interfaces:**
- Consumes:
  - `SupportTeamViewModel.assignableTeams` from Task 2.
  - `SupportTeamViewModel.validateAssignableTeam(teamCode)` from Task 2.
  - `TeamSuggestionState` and `CreateAssignmentResult` from Task 3.
- Produces: populated `CreateAssignmentDialog` props and canonical SupportTeam
  assignment requests.

- [ ] **Step 1: Write the page integration-style test shell**

Create `AdmHubPage.test.ts`. Mock layout/components so the test exercises page
orchestration without rendering the full ADM UI:

```ts
import * as React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('@fluentui/react', () => {
  const React = require('react');
  const component = (tag: string) => (props: any) => React.createElement(tag, props, props.children);
  return {
    MessageBar: component('message-bar'),
    MessageBarType: { error: 1, success: 4 },
    Stack: component('stack'),
  };
});
jest.mock('@core/ui', () => {
  const React = require('react');
  return {
    PageLayout: (props: any) => React.createElement('page-layout', props, props.children),
  };
});
jest.mock('@core/hooks', () => ({ useIsMobile: () => false }));
jest.mock('../../../../src/features/supportOrganization/ui/components/ResponsivePivotHeader', () => {
  const React = require('react');
  return {
    ResponsivePivotHeader: ({ onSelectTab }: any) => React.createElement('button', {
      'aria-label': 'Mở Ma trận Phân quyền',
      onClick: () => onSelectTab('rbac'),
    }),
  };
});
jest.mock('../../../../src/features/supportAccess/ui/components/CreateAssignmentDialog', () => {
  const React = require('react');
  return {
    CreateAssignmentDialog: (props: any) => React.createElement('create-assignment-dialog', props),
  };
});
jest.mock('../../../../src/features/supportAccess/ui/components/PermissionAssignmentListTable', () => {
  const React = require('react');
  return {
    PermissionAssignmentListTable: (props: any) => React.createElement('permission-assignment-list', props),
  };
});
jest.mock('../../../../src/features/supportAccess/ui/components/PermissionCatalogModal', () => ({
  PermissionCatalogModal: () => null,
}));
jest.mock('../../../../src/features/supportAccess/ui/components/PermissionPreviewPanel', () => ({
  PermissionPreviewPanel: () => null,
}));
jest.mock('../../../../src/features/supportAccess/ui/components/DataScopePreviewPanel', () => ({
  DataScopePreviewPanel: () => null,
}));
jest.mock('../../../../src/features/supportOrganization/ui/components/AdmTabHeader', () => ({
  AdmTabHeader: () => null,
}));
jest.mock('../../../../src/features/supportOrganization/ui/components/TssEmployeeListPanel', () => ({
  TssEmployeeListPanel: () => null,
}));
jest.mock('../../../../src/features/supportOrganization/ui/components/SupportTeamMasterDetailPanel', () => ({
  SupportTeamMasterDetailPanel: () => null,
}));
jest.mock('../../../../src/features/supportOrganization/ui/components/RoutingSimulatorPanel', () => ({
  RoutingSimulatorPanel: () => null,
}));

import { AdmHubPage } from '../../../../src/features/supportOrganization/pages/AdmHubPage';

const flushPromises = (): Promise<void> =>
  new Promise((resolve) => setImmediate(resolve));

const openRbac = async (renderer: ReactTestRenderer): Promise<void> => {
  await act(async () => {
    renderer.root.findByProps({ 'aria-label': 'Mở Ma trận Phân quyền' }).props.onClick();
    await flushPromises();
  });
};
```

- [ ] **Step 2: Add failing orchestration tests**

```ts
describe('AdmHubPage Support Team assignment integration', () => {
  it('passes only active repository teams to the assignment dialog', async () => {
    const renderer = create(React.createElement(AdmHubPage));
    await openRbac(renderer);

    const dialog = renderer.root.findByType('create-assignment-dialog');
    expect(dialog.props.teamSuggestionState).toBe('ready');
    expect(dialog.props.teamSuggestions.length).toBeGreaterThan(0);
    expect(dialog.props.teamSuggestions.some((item: any) => item.key === 'TEAM_LEGACY')).toBe(false);
    expect(dialog.props.teamSuggestions.some((item: any) => item.key === 'TEAM_NET_HN')).toBe(true);
  });

  it('rejects inactive and M365 principals before creating an assignment', async () => {
    const renderer = create(React.createElement(AdmHubPage));
    await openRbac(renderer);
    const dialog = renderer.root.findByType('create-assignment-dialog');
    const base = {
      permissionSetId: 2,
      permissionSetCode: 'TL_L1',
      dataScopeJson: '{"scopeType":"All"}',
    };

    await expect(dialog.props.onSave({
      ...base,
      principalType: 'SupportTeam',
      principalKey: 'TEAM_LEGACY',
    })).resolves.toEqual({
      success: false,
      message: 'Đội HTKT không còn khả dụng. Vui lòng chọn lại.',
    });

    await expect(dialog.props.onSave({
      ...base,
      principalType: 'M365Group',
      principalKey: 'mock-group',
    })).resolves.toEqual({
      success: false,
      message: 'Nhóm M365 đang tạm hoãn triển khai.',
    });
  });

  it('saves the canonical code for an active Support Team', async () => {
    const renderer = create(React.createElement(AdmHubPage));
    await openRbac(renderer);
    const dialog = renderer.root.findByType('create-assignment-dialog');

    await expect(dialog.props.onSave({
      principalType: 'SupportTeam',
      principalKey: ' team_net_hn ',
      permissionSetId: 2,
      permissionSetCode: 'TL_L1',
      dataScopeJson: '{"scopeType":"All"}',
    })).resolves.toEqual({ success: true });
  });
});
```

- [ ] **Step 3: Run the page test and confirm the red state**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/pages/AdmHubPage.test.ts
```

Expected: FAIL because the page still passes optional fallback suggestions,
does not expose state and returns boolean from `onSave`.

- [ ] **Step 4: Add explicit team suggestion state and reload orchestration**

Import the Task 3 types from `CreateAssignmentDialog` and initialize state:

```ts
import {
  CreateAssignmentDialog,
  type CreateAssignmentParams,
  type CreateAssignmentResult,
  type TeamSuggestionState,
} from '../../supportAccess/ui/components/CreateAssignmentDialog';

const [teamSuggestionState, setTeamSuggestionState] =
  React.useState<TeamSuggestionState>('loading');
```

After `refreshTrigger` is declared, add:

```ts
const reloadTeamSuggestions = React.useCallback(async (): Promise<void> => {
  setTeamSuggestionState('loading');
  await teamVM.loadData();

  if (teamVM.errorMessage) {
    setTeamSuggestionState('error');
  } else if (teamVM.assignableTeams.length === 0) {
    setTeamSuggestionState('empty');
  } else {
    setTeamSuggestionState('ready');
  }

  setRefreshTrigger((previous) => previous + 1);
}, [teamVM]);
```

Replace `dynamicTeamSuggestions` with a non-optional array:

```ts
const dynamicTeamSuggestions = React.useMemo(
  () => teamVM.assignableTeams.map((team) => ({
    name: team.teamName,
    key: team.teamCode,
    title: team.region ? `Khu vực: ${team.region}` : 'Mã Đội HTKT',
  })),
  [teamVM, refreshTrigger]
);
```

Replace the full loading effect with:

```ts
React.useEffect(() => {
  if (selectedTab === 'rbac' || selectedTab === 'datascope') {
    void assignmentVM.loadData().then(() =>
      setRefreshTrigger((previous) => previous + 1)
    );
  }
  if (selectedTab === 'rbac') {
    void reloadTeamSuggestions();
    void employeeVM.loadEmployees().then(() =>
      setRefreshTrigger((previous) => previous + 1)
    );
  }
}, [selectedTab, assignmentVM, employeeVM, reloadTeamSuggestions]);
```

- [ ] **Step 5: Map page save outcomes to CreateAssignmentResult**

Add an async callback above JSX:

```ts
const saveAssignment = React.useCallback(async (
  params: CreateAssignmentParams
): Promise<CreateAssignmentResult> => {
  if (params.principalType === 'M365Group') {
    return { success: false, message: 'Nhóm M365 đang tạm hoãn triển khai.' };
  }

  let principalKey = params.principalKey;
  if (params.principalType === 'SupportTeam') {
    const validation = await teamVM.validateAssignableTeam(params.principalKey);
    if (!validation.isValid) {
      return { success: false, message: validation.message };
    }
    principalKey = validation.teamCode;
  }

  const success = await assignmentVM.createAssignment({ ...params, principalKey });
  setRefreshTrigger((previous) => previous + 1);
  return success
    ? { success: true }
    : {
        success: false,
        message: assignmentVM.errorMessage || 'Không thể tạo gán quyền mới.',
      };
}, [assignmentVM, teamVM]);
```

Wire the dialog:

```tsx
<CreateAssignmentDialog
  isOpen={assignmentVM.isCreateDialogOpen}
  permissionSets={assignmentVM.permissionSets}
  userSuggestions={dynamicUserSuggestions}
  teamSuggestions={dynamicTeamSuggestions}
  teamSuggestionState={teamSuggestionState}
  onReloadTeamSuggestions={reloadTeamSuggestions}
  isLoading={assignmentVM.isLoading}
  onDismiss={() => {
    assignmentVM.closeCreateDialog();
    setRefreshTrigger((previous) => previous + 1);
  }}
  onSave={saveAssignment}
/>
```

- [ ] **Step 6: Run page and dependent focused tests**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/pages/AdmHubPage.test.ts test/features/supportOrganization/services/SupportOrganizationService.test.ts test/features/supportOrganization/ui/SupportTeamViewModel.test.ts test/features/supportAccess/ui/CreateAssignmentDialog.test.ts
```

Expected: PASS.

- [ ] **Step 7: Optional commit gate**

Before a user-authorized commit, attempt GitNexus `detect_changes` only if
`ctin-tss` has become indexed; otherwise record that the index is unavailable.
Then, only with explicit user authorization:

```powershell
git add src/features/supportOrganization/pages/AdmHubPage.tsx test/features/supportOrganization/pages/AdmHubPage.test.ts
git commit -m "feat(adm): wire live support team assignments"
```

Otherwise leave changes unstaged.

---

### Task 5: Verify regressions, responsive behavior and SharePoint integration

**Files:**
- Verify only; do not add generated build artifacts.
- Review all source/test files from Tasks 1–4.

**Interfaces:**
- Consumes: completed Tasks 1–4.
- Produces: verification evidence and a handoff report; no new runtime API.

- [ ] **Step 1: Run all focused feature tests**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization/services/SupportOrganizationService.test.ts test/features/supportOrganization/ui/SupportTeamViewModel.test.ts test/features/supportOrganization/pages/AdmHubPage.test.ts test/features/supportAccess/ui/CreateAssignmentDialog.test.ts test/features/supportAccess/ui/PermissionAssignmentViewModel.test.ts
```

Expected: PASS with zero failed tests.

- [ ] **Step 2: Run both feature suites**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportOrganization test/features/supportAccess
```

Expected: PASS. If an unrelated pre-existing failure occurs, capture the exact
test name/output and verify whether it reproduces without this feature diff.

- [ ] **Step 3: Run the full Jest suite**

```powershell
npx jest --config jest.config.js --runInBand
```

Expected: PASS with zero failed suites.

- [ ] **Step 4: Run the production TypeScript/SPFx bundle check**

```powershell
npx gulp bundle --ship
```

Expected: exit code 0 with no TypeScript compile errors. Do not modify or commit
generated `lib`, `dist`, `temp` or package artifacts.

- [ ] **Step 5: Perform responsive checkpoints**

Run the existing dev flow without changing Node/build configuration:

```powershell
npm run serve
```

Open the ADM RBAC create-assignment dialog and capture/inspect these viewport
widths:

- 375px: principal cards one column; Team ComboBox and footer buttons 100% width.
- 900px: principal cards two columns; no overlap, clipping or horizontal scroll.
- 1440px: three principal cards one row; modal remains visually balanced.

At every width verify keyboard focus, disabled M365 state, `Tạm hoãn` badge,
Team ComboBox search and loading/error/empty messages. Stop the serve process
after the checkpoint.

- [ ] **Step 6: Perform SharePoint-live acceptance checks**

With the normal deployed/debug SPFx context and existing
`TSS_DATA_SOURCE=sharepoint` configuration:

1. Compare dialog team options with active items in `TSS_SupportTeams`.
2. Confirm inactive teams do not appear.
3. Confirm no `TEAM_NORTH_TSS`, `TEAM_SOUTH_TSS` or `TEAM_CENTER_TSS` appears
   unless that exact team actually exists in SharePoint.
4. Open the dialog, deactivate the selected team in SharePoint, then save; expect
   `Đội HTKT không còn khả dụng. Vui lòng chọn lại.` and no new assignment item.
5. Select an active team and save; confirm `TSS_PermissionAssignments.PrincipalKey`
   equals canonical `teamCode` and `PrincipalType` equals `SupportTeam`.
6. Confirm Nhóm M365 cannot be selected or saved.

- [ ] **Step 7: Review the final diff against scope**

```powershell
git status --short
git diff --check
git diff -- src/features/supportOrganization/services/SupportOrganizationService.ts src/features/supportOrganization/ui/viewModels/SupportTeamViewModel.ts src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx src/features/supportOrganization/pages/AdmHubPage.tsx test/features/supportOrganization/services/SupportOrganizationService.test.ts test/features/supportOrganization/ui/SupportTeamViewModel.test.ts test/features/supportOrganization/pages/AdmHubPage.test.ts test/features/supportAccess/ui/CreateAssignmentDialog.test.ts
```

Confirm:

- No `.env`, `EnvConfig.ts`, dependency or lockfile changes.
- No hard-coded team/group fallback remains in the dialog.
- No unrelated user changes were overwritten.
- All new user-visible copy is Vietnamese.
- The only new file is the focused page test.

- [ ] **Step 8: Final optional commit/handoff gate**

Do not stage or commit unless the user explicitly requests it in the current
turn. If requested, run GitNexus `detect_changes` when the repo is indexed, then
stage only the scoped files and create the agreed commit. Otherwise hand off the
verified unstaged worktree with changed-file and residual-risk notes.
