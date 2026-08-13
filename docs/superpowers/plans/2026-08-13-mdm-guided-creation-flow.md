# MDM Guided Creation Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây luồng bán tự động `Khách hàng → Dự án → Thiết bị`, trong đó người dùng chủ động bấm bước tiếp theo và form kế tiếp tự mở một lần với bản ghi cha được điền sẵn, khóa sửa.

**Architecture:** Giữ nguyên ba page, ba form và chuỗi `Page/Component → ViewModel → Service → Repository`. Route query tiếp tục biểu diễn bộ lọc có thể chia sẻ; một discriminated router-state intent chỉ dùng để tự mở form một lần, được copy sang local state rồi xóa khỏi history entry bằng replace. Service, repository, SharePoint schema và payload không thay đổi.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, React Router 6, Fluent UI v8, SCSS Modules, Jest, react-test-renderer.

---

## Preflight and file map

Giữ toàn bộ thay đổi hiện có trong worktree. Không chạy `git add`, `git commit`, `git reset`, `git checkout`, `git clean` hoặc sửa `.gitignore`.

Trước Task 1:

```powershell
git status --short
Get-Content -LiteralPath '.agents/skills/check-rule/SKILL.md' -Raw
Get-Content -LiteralPath '.agents/skills/karpathy-guidelines/SKILL.md' -Raw
```

Ghi lại status để cuối kế hoạch phân biệt thay đổi có sẵn với thay đổi của guided flow.

### File mới

- `src/features/supportCatalog/navigation/mdmGuidedCreation.ts` — pure contract, builder, parser và state-cleanup cho one-time create intent.
- `src/features/supportCatalog/viewmodels/useMdmGuidedCreationIntent.ts` — copy intent hợp lệ sang local state và replace xóa router state.
- `src/features/supportCatalog/ui/MdmNextStepPrompt.tsx` — CTA bước tiếp theo dùng chung.
- `src/features/supportCatalog/ui/MdmLockedRelationField.tsx` — hiển thị Customer/Project đã chọn ở dạng read-only có accessible context.
- `test/features/supportCatalog/navigation/mdmGuidedCreation.test.tsx` — contract và one-time consumption.
- `test/features/supportCatalog/ui/MdmGuidedCreationUi.test.tsx` — semantic/accessibility của prompt và locked field.
- `test/features/supportCatalog/ui/MdmGuidedCreation.responsive.test.ts` — responsive/touch contract.
- `test/features/supportCatalog/ui/MdmGuidedCreationFlow.test.tsx` — integration Customer, Project, Asset và history behavior.

### File sửa

- `src/features/supportCatalog/viewmodels/useMdmNavigationVM.ts` — thêm capability tiếp tục tạo Dự án/Thiết bị.
- `src/features/supportCatalog/viewmodels/useProjectForm.ts` — guided Customer context và API mở form riêng.
- `src/features/supportCatalog/viewmodels/useAssetForm.ts` — guided Project context và API mở form riêng.
- `src/features/supportCatalog/components/ProjectManager/ProjectFormModal.tsx` — render locked Customer field trong guided mode.
- `src/features/supportCatalog/components/AssetManager/AssetFormModal.tsx` — render locked Project field trong guided mode.
- `src/features/supportCatalog/pages/SupportCategoriesPage.tsx` — prompt sau create Customer và CTA navigation.
- `src/features/supportCatalog/pages/SupportProjectsPage.tsx` — consume Customer intent, retry catalog, prompt sau create Project.
- `src/features/supportCatalog/pages/AssetsPage.tsx` — nhận/clear Device-create intent ở page boundary.
- `src/features/supportCatalog/components/AssetCatalogManager.tsx` — resolve Project intent, retry project catalog và mở Asset form.
- `src/features/supportCatalog/ui/MdmNavigation.module.scss` — style prompt/locked field tại ba breakpoint.
- `src/features/supportCatalog/ui/MdmNavigation.module.scss.ts` — đồng bộ class map hiện có trong worktree với SCSS; không đổi hash prefix.
- `test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts` — capability matrix.
- `test/features/supportCatalog/viewmodels/useProjectForm.test.tsx` — guided Customer context.
- `test/features/supportCatalog/viewmodels/useAssetForm.test.tsx` — guided Project context và cập nhật validation expectation đã cũ.
- `test/features/supportCatalog/pages/SupportCategoriesPage.test.ts` — giữ regression CRUD/add action.
- `test/features/supportCatalog/pages/SupportProjectsPage.test.ts` — giữ regression CRUD/add action.
- `test/features/supportCatalog/pages/AssetsPage.test.ts` — giữ regression CRUD/add action.

Không sửa `src/core`, `src/features/supportCatalog/services`, `repositories`, `config`, `.env*`, package dependency hoặc lockfile.

### Spec coverage matrix

| Yêu cầu đã duyệt | Task thực hiện/xác minh |
| --- | --- |
| Không tự chuyển ngay sau save; người dùng phải bấm CTA | Task 5 và Task 6 |
| Bỏ qua/dừng flow không rollback dữ liệu đã lưu | Task 3, Task 5, Task 6 và manual acceptance Task 8 |
| Query là contextual filter; router state chỉ mở form một lần | Task 1, Task 6 và Task 7 |
| Reload, Back và Forward không phát lại intent | Task 1, Task 6, Task 7 và Task 8 |
| Chỉ resolve từ catalog trong data scope hiện tại | Task 6 và Task 7 |
| Active Customer mới được tiếp tục tạo Project | Task 5 và Task 6 |
| Dự án chưa active vẫn được phép thêm Thiết bị | Task 6 và Task 7 |
| Thiếu view/manage thì không hiện CTA hoặc mở form | Task 2, Task 5, Task 6 và Task 7 |
| Catalog lỗi có cảnh báo và Thử lại | Task 6 và Task 7 |
| Normal add/edit flow vẫn hoạt động | Task 4–8 |
| Không đổi service/repository/SharePoint payload | File map, Task 4, Task 7 và scope check Task 8 |
| Mobile/tablet/desktop 375/834/1440, keyboard/focus/touch | Task 3 và Task 8 |

---

### Task 1: One-time guided creation contract và hook

**Files:**
- Create: `src/features/supportCatalog/navigation/mdmGuidedCreation.ts`
- Create: `src/features/supportCatalog/viewmodels/useMdmGuidedCreationIntent.ts`
- Create: `test/features/supportCatalog/navigation/mdmGuidedCreation.test.tsx`

- [ ] **Step 1: Viết failing tests cho builder, parser, state cleanup và one-time consumption**

Tạo test với các case cụ thể sau:

```tsx
expect(buildCreateProjectForCustomerNavigation(" KH A/B ")).toEqual({
  path: "/support-projects?customerCode=KH+A%2FB",
  state: {
    mdmGuidedCreationIntent: {
      kind: "createProjectForCustomer",
      customerCode: "KH A/B",
    },
  },
});

expect(buildCreateDeviceForProjectNavigation(42)).toEqual({
  path: "/assets?projectId=42",
  state: {
    mdmGuidedCreationIntent: {
      kind: "createDeviceForProject",
      projectId: 42,
    },
  },
});

expect(buildCreateProjectForCustomerNavigation("   ")).toBeUndefined();
expect(buildCreateDeviceForProjectNavigation(0)).toBeUndefined();
expect(parseMdmGuidedCreationIntent({
  mdmGuidedCreationIntent: { kind: "createDeviceForProject", projectId: "42" },
})).toBeUndefined();

expect(removeMdmGuidedCreationState({
  mdmGuidedCreationIntent: { kind: "createDeviceForProject", projectId: 42 },
  breadcrumbLabel: "Giữ lại",
})).toEqual({ breadcrumbLabel: "Giữ lại" });
```

Thêm một `IntentProbe` dùng `useLocation()` và `useMdmGuidedCreationIntent()`. Khởi tạo `MemoryRouter` bằng location object có query, guided state và `breadcrumbLabel`. Sau khi effect flush:

```tsx
expect(probe.props["data-kind"]).toBe("createProjectForCustomer");
expect(probe.props["data-router-intent"]).toBe("cleared");
expect(probe.props["data-breadcrumb"]).toBe("Giữ lại");
```

Bấm nút gọi `clearPendingIntent()` và kỳ vọng `data-kind="none"`. Render lại chỉ với URL, không có state, và kỳ vọng modal intent không được phục hồi.

- [ ] **Step 2: Chạy test để xác nhận FAIL**

Run:

```powershell
npx jest --config jest.config.js --runInBand test/features/supportCatalog/navigation/mdmGuidedCreation.test.tsx
```

Expected: FAIL vì hai module guided creation chưa tồn tại.

- [ ] **Step 3: Implement pure contract tối thiểu**

Tạo `mdmGuidedCreation.ts` với contract cố định, không nhận arbitrary payload:

```ts
import {
  buildAssetsByProjectPath,
  buildProjectsByCustomerPath,
} from "./mdmNavigation";

export const MDM_GUIDED_CREATION_STATE_KEY =
  "mdmGuidedCreationIntent" as const;

export interface ICreateProjectForCustomerIntent {
  readonly kind: "createProjectForCustomer";
  readonly customerCode: string;
}

export interface ICreateDeviceForProjectIntent {
  readonly kind: "createDeviceForProject";
  readonly projectId: number;
}

export type MdmGuidedCreationIntent =
  | ICreateProjectForCustomerIntent
  | ICreateDeviceForProjectIntent;

export interface IMdmGuidedNavigationTarget {
  readonly path: string;
  readonly state: {
    readonly mdmGuidedCreationIntent: MdmGuidedCreationIntent;
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isPositiveProjectId = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value > 0 &&
  value <= 2147483647;

export const buildCreateProjectForCustomerNavigation = (
  customerCode: string,
): IMdmGuidedNavigationTarget | undefined => {
  const normalized = customerCode.trim();
  if (!normalized) return undefined;
  const intent: ICreateProjectForCustomerIntent = {
    kind: "createProjectForCustomer",
    customerCode: normalized,
  };
  return {
    path: buildProjectsByCustomerPath(normalized),
    state: { [MDM_GUIDED_CREATION_STATE_KEY]: intent },
  };
};

export const buildCreateDeviceForProjectNavigation = (
  projectId: number,
): IMdmGuidedNavigationTarget | undefined => {
  if (!isPositiveProjectId(projectId)) return undefined;
  const intent: ICreateDeviceForProjectIntent = {
    kind: "createDeviceForProject",
    projectId,
  };
  return {
    path: buildAssetsByProjectPath(projectId),
    state: { [MDM_GUIDED_CREATION_STATE_KEY]: intent },
  };
};

export const hasMdmGuidedCreationState = (state: unknown): boolean =>
  isRecord(state) && MDM_GUIDED_CREATION_STATE_KEY in state;

export const parseMdmGuidedCreationIntent = (
  state: unknown,
): MdmGuidedCreationIntent | undefined => {
  if (!isRecord(state)) return undefined;
  const raw = state[MDM_GUIDED_CREATION_STATE_KEY];
  if (!isRecord(raw)) return undefined;
  if (raw.kind === "createProjectForCustomer") {
    const customerCode =
      typeof raw.customerCode === "string" ? raw.customerCode.trim() : "";
    return customerCode
      ? { kind: "createProjectForCustomer", customerCode }
      : undefined;
  }
  if (raw.kind === "createDeviceForProject" && isPositiveProjectId(raw.projectId)) {
    return { kind: "createDeviceForProject", projectId: raw.projectId };
  }
  return undefined;
};

export const removeMdmGuidedCreationState = (state: unknown): unknown => {
  if (!isRecord(state)) return undefined;
  const next = { ...state };
  delete next[MDM_GUIDED_CREATION_STATE_KEY];
  return Object.keys(next).length > 0 ? next : undefined;
};
```

- [ ] **Step 4: Implement hook consume một lần**

Tạo `useMdmGuidedCreationIntent.ts`:

```ts
import * as React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  type MdmGuidedCreationIntent,
  hasMdmGuidedCreationState,
  parseMdmGuidedCreationIntent,
  removeMdmGuidedCreationState,
} from "../navigation/mdmGuidedCreation";

export interface IMdmGuidedCreationIntentVM {
  readonly pendingIntent?: MdmGuidedCreationIntent;
  clearPendingIntent(): void;
}

export const useMdmGuidedCreationIntent =
  (): IMdmGuidedCreationIntentVM => {
    const location = useLocation();
    const navigate = useNavigate();
    const [pendingIntent, setPendingIntent] =
      React.useState<MdmGuidedCreationIntent>();

    React.useEffect(() => {
      if (!hasMdmGuidedCreationState(location.state)) return;
      const parsed = parseMdmGuidedCreationIntent(location.state);
      if (parsed) setPendingIntent((current) => current || parsed);
      navigate(
        {
          pathname: location.pathname,
          search: location.search,
          hash: location.hash,
        },
        {
          replace: true,
          state: removeMdmGuidedCreationState(location.state),
        },
      );
    }, [
      location.hash,
      location.pathname,
      location.search,
      location.state,
      navigate,
    ]);

    const clearPendingIntent = React.useCallback(
      () => setPendingIntent(undefined),
      [],
    );

    return { pendingIntent, clearPendingIntent };
  };
```

- [ ] **Step 5: Chạy test và xác nhận PASS**

Run lại lệnh Step 2. Expected: PASS; router state guided bị xóa, unrelated state và query còn nguyên.

- [ ] **Step 6: Verify task**

Chạy `git diff -- src/features/supportCatalog/navigation src/features/supportCatalog/viewmodels/useMdmGuidedCreationIntent.ts test/features/supportCatalog/navigation` và xác nhận không có dependency tới service/repository. Giữ thay đổi unstaged.

---

### Task 2: Capability RBAC cho bước tiếp theo

**Files:**
- Modify: `src/features/supportCatalog/viewmodels/useMdmNavigationVM.ts:23-54`
- Modify: `test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts:52-65`

- [ ] **Step 1: Mở rộng failing test capability matrix**

Sửa expected object để bao gồm create capability và thêm case thiếu một trong hai quyền:

```ts
expect(
  buildMdmDestinationAccess(
    accessFor([
      MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW,
      MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
      MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE,
      MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW,
    ]),
  ),
).toEqual({
  canViewCustomers: true,
  canViewProjects: true,
  canViewDevices: true,
  canCreateProjects: true,
  canCreateDevices: false,
});

expect(
  buildMdmDestinationAccess(
    accessFor([MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_MANAGE]),
  ).canCreateDevices,
).toBe(false);
```

- [ ] **Step 2: Run test để xác nhận FAIL**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts
```

Expected: FAIL vì interface/builder chưa có `canCreateProjects` và `canCreateDevices`.

- [ ] **Step 3: Implement capability bằng phép AND view/manage**

Mở rộng interface và builder:

```ts
export interface IMdmDestinationAccessVM {
  readonly canViewCustomers: boolean;
  readonly canViewProjects: boolean;
  readonly canViewDevices: boolean;
  readonly canCreateProjects: boolean;
  readonly canCreateDevices: boolean;
}

export const buildMdmDestinationAccess = (
  access: IMdmAccessSnapshot,
): IMdmDestinationAccessVM => {
  const canViewCustomers = access.can(
    MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW,
  );
  const canViewProjects = access.can(
    MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
  );
  const canViewDevices = access.can(
    MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW,
  );
  return {
    canViewCustomers,
    canViewProjects,
    canViewDevices,
    canCreateProjects:
      canViewProjects &&
      access.can(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE),
    canCreateDevices:
      canViewDevices &&
      access.can(MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_MANAGE),
  };
};
```

- [ ] **Step 4: Run test và xác nhận PASS**

Run lại Step 2. Expected: PASS; record-link view flags vẫn giữ hành vi cũ.

- [ ] **Step 5: Verify task**

`rg -n "canCreateProjects|canCreateDevices" src/features/supportCatalog test/features/supportCatalog` chỉ ra builder/test ở task này; consumers được thêm trong Task 5–7. Giữ unstaged.

---

### Task 3: Shared next-step prompt và locked relation field

**Files:**
- Create: `src/features/supportCatalog/ui/MdmNextStepPrompt.tsx`
- Create: `src/features/supportCatalog/ui/MdmLockedRelationField.tsx`
- Modify: `src/features/supportCatalog/ui/MdmNavigation.module.scss:70-193`
- Modify: `src/features/supportCatalog/ui/MdmNavigation.module.scss.ts:10-16`
- Create: `test/features/supportCatalog/ui/MdmGuidedCreationUi.test.tsx`
- Create: `test/features/supportCatalog/ui/MdmGuidedCreation.responsive.test.ts`

- [ ] **Step 1: Viết failing UI tests**

Kiểm tra prompt có `role="status"`, text bước, record, CTA và nút bỏ qua; locked field có group label, icon lock và helper text:

```tsx
const onContinue = jest.fn();
const onDismiss = jest.fn();
const prompt = create(
  <MdmNextStepPrompt
    completedStep={1}
    recordLabel="KH-001 - Khách hàng Một"
    actionLabel="Tạo Dự án cho khách hàng này"
    onContinue={onContinue}
    onDismiss={onDismiss}
  />,
);

expect(prompt.root.findByProps({ role: "status" })).toBeDefined();
expect(JSON.stringify(prompt.toJSON())).toContain("Bước 1/3 hoàn tất");
expect(prompt.root.findByProps({
  "aria-label": "Tạo Dự án cho khách hàng này",
})).toBeDefined();

const locked = create(
  <MdmLockedRelationField
    label="Khách hàng"
    value="KH-001 - Khách hàng Một"
  />,
);
expect(locked.root.findByProps({
  role: "group",
  "aria-label": "Khách hàng",
})).toBeDefined();
expect(JSON.stringify(locked.toJSON())).toContain("Được chọn từ bước trước");
```

Responsive test đọc SCSS và assert:

```ts
expect(stylesheet).toMatch(/\.nextStepActions[\s\S]*min-height:\s*44px/);
expect(stylesheet).toMatch(/@media \(max-width: 768px\)[\s\S]*\.nextStepPrompt[\s\S]*flex-direction:\s*column/);
expect(stylesheet).toContain("@media (min-width: 769px) and (max-width: 1024px)");
expect(stylesheet).toContain("@media (min-width: 1025px)");
```

- [ ] **Step 2: Run tests để xác nhận FAIL**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportCatalog/ui/MdmGuidedCreationUi.test.tsx test/features/supportCatalog/ui/MdmGuidedCreation.responsive.test.ts
```

Expected: FAIL vì component/class chưa tồn tại.

- [ ] **Step 3: Implement `MdmNextStepPrompt`**

```tsx
import * as React from "react";
import { Icon } from "@fluentui/react";
import ActionButton from "@core/ui/buttons/ActionButton";
import styles from "./MdmNavigation.module.scss";

export interface IMdmNextStepPromptProps {
  readonly completedStep: 1 | 2;
  readonly recordLabel: string;
  readonly actionLabel: string;
  readonly onContinue: () => void;
  readonly onDismiss: () => void;
}

export const MdmNextStepPrompt: React.FC<IMdmNextStepPromptProps> = ({
  completedStep,
  recordLabel,
  actionLabel,
  onContinue,
  onDismiss,
}) => (
  <section className={styles.nextStepPrompt} role="status" aria-live="polite">
    <Icon className={styles.nextStepIcon} iconName="CompletedSolid" aria-hidden="true" />
    <div className={styles.nextStepCopy}>
      <div className={styles.nextStepHeading}>Bước {completedStep}/3 hoàn tất</div>
      <div className={styles.nextStepRecord}>{recordLabel}</div>
    </div>
    <div className={styles.nextStepActions}>
      <ActionButton
        variant="full"
        iconName="Forward"
        label={actionLabel}
        aria-label={actionLabel}
        onClick={onContinue}
      />
      <ActionButton
        variant="ghost"
        iconName="Cancel"
        label="Bỏ qua"
        aria-label="Bỏ qua bước tiếp theo"
        onClick={onDismiss}
      />
    </div>
  </section>
);
```

- [ ] **Step 4: Implement `MdmLockedRelationField`**

```tsx
import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "./MdmNavigation.module.scss";

export interface IMdmLockedRelationFieldProps {
  readonly label: string;
  readonly value: string;
}

export const MdmLockedRelationField: React.FC<
  IMdmLockedRelationFieldProps
> = ({ label, value }) => (
  <div className={styles.lockedField} role="group" aria-label={label}>
    <div className={styles.lockedFieldLabel}>{label}</div>
    <div className={styles.lockedFieldValue}>
      <Icon iconName="Lock" aria-hidden="true" />
      <span>{value}</span>
    </div>
    <div className={styles.lockedFieldHelp}>Được chọn từ bước trước</div>
  </div>
);
```

- [ ] **Step 5: Thêm style và class map**

Thêm các class `nextStepPrompt`, `nextStepIcon`, `nextStepCopy`, `nextStepHeading`, `nextStepRecord`, `nextStepActions`, `lockedField`, `lockedFieldLabel`, `lockedFieldValue`, `lockedFieldHelp`, `guidedIssue`, `guidedIssueActions` vào SCSS. Dùng token/fallback hiện có; khai báo:

```scss
.nextStepPrompt {
  align-items: center;
  background: var(--color-primary-50, #f3f8fc);
  border: 1px solid var(--color-primary-200, #c7e0f4);
  border-radius: 8px;
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
  padding: 12px;
}

.nextStepIcon { color: var(--color-success-700, #107c41); font-size: 20px; }
.nextStepCopy { flex: 1 1 auto; min-width: 0; }
.nextStepHeading { color: var(--color-neutral-800, #323130); font-weight: 700; }
.nextStepRecord { color: var(--color-neutral-600, #605e5c); overflow-wrap: anywhere; }
.nextStepActions { display: flex; flex: 0 0 auto; gap: 8px; }
.nextStepActions button { min-height: 44px; }

.lockedField { min-width: 0; }
.lockedFieldLabel { color: #323130; font-size: 14px; font-weight: 600; margin-bottom: 4px; }
.lockedFieldValue {
  align-items: center;
  background: #f3f2f1;
  border: 1px solid #8a8886;
  border-radius: 4px;
  color: #323130;
  display: flex;
  gap: 8px;
  min-height: 36px;
  overflow-wrap: anywhere;
  padding: 0 10px;
}
.lockedFieldHelp { color: #605e5c; font-size: 12px; margin-top: 4px; }
.guidedIssue { margin-bottom: 16px; }
.guidedIssueActions { display: flex; justify-content: flex-end; margin-top: 8px; }
.guidedIssueActions button { min-height: 44px; }
```

Trong mobile media query, đặt prompt/actions dọc và action button full width. Trong tablet cho phép `flex-wrap: wrap`. Trong desktop giữ `flex-direction: row`. Đồng bộ đúng 12 key mới vào object của `MdmNavigation.module.scss.ts`, dùng suffix `_6d2e1203` hiện có; không đổi key/hash cũ.

- [ ] **Step 6: Run tests và xác nhận PASS**

Run lại Step 2. Expected: PASS; không dùng màu làm tín hiệu duy nhất, button có accessible label và min-height 44px.

- [ ] **Step 7: Verify task**

Xác nhận component chỉ phụ thuộc core UI/Fluent UI và không đọc Router/RBAC. Giữ unstaged.

---

### Task 4: Guided parent context trong Project/Asset form

**Files:**
- Modify: `src/features/supportCatalog/viewmodels/useProjectForm.ts:4-155`
- Modify: `src/features/supportCatalog/viewmodels/useAssetForm.ts:4-118`
- Modify: `src/features/supportCatalog/components/ProjectManager/ProjectFormModal.tsx:13-99`
- Modify: `src/features/supportCatalog/components/AssetManager/AssetFormModal.tsx:23-88`
- Modify: `test/features/supportCatalog/viewmodels/useProjectForm.test.tsx`
- Modify: `test/features/supportCatalog/viewmodels/useAssetForm.test.tsx`
- Modify: `test/features/supportCatalog/ui/MdmGuidedCreationUi.test.tsx`

- [ ] **Step 1: Viết failing ViewModel tests**

Project hook:

```tsx
act(() => hook.openAddModalForCustomer({
  id: 10,
  code: "KH-010",
  name: "Khách hàng Mười",
  isActive: true,
}));
expect(hook.draft.customerName).toBe("10");
expect(hook.creationContext).toEqual({
  customerId: 10,
  customerCode: "KH-010",
  customerName: "Khách hàng Mười",
});
act(() => hook.closeModal());
expect(hook.creationContext).toBeUndefined();
```

Asset hook:

```tsx
act(() => hook.openAddModalForProject({
  id: 42,
  code: "DA-042",
  projectName: "Dự án Bốn Hai",
}));
expect(hook.draft.supportProjectId).toBe(42);
expect(hook.creationContext).toEqual({
  projectId: 42,
  projectCode: "DA-042",
  projectName: "Dự án Bốn Hai",
});
```

Sau khi cố set draft sang parent khác rồi submit, kỳ vọng payload vẫn dùng Customer ID/Project ID trong creation context. `openAddModal()` và `openEditModal()` phải xóa creation context.

Đồng thời sửa expectation validation cũ trong `useAssetForm.test.tsx`:

```ts
expect(hook.formError).toBe("Vui lòng nhập Mã thiết bị.");
```

- [ ] **Step 2: Viết failing modal tests**

Render mỗi modal hai lần:

- Có `creationContext`: tìm thấy `MdmLockedRelationField`, không tìm thấy dropdown có label parent.
- Không có `creationContext`: tìm thấy dropdown parent như hiện tại.

Project locked value phải là `KH-010 - Khách hàng Mười`; Asset locked value phải là `DA-042 - Dự án Bốn Hai`.

- [ ] **Step 3: Run tests để xác nhận FAIL đúng lý do**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportCatalog/viewmodels/useProjectForm.test.tsx test/features/supportCatalog/viewmodels/useAssetForm.test.tsx test/features/supportCatalog/ui/MdmGuidedCreationUi.test.tsx
```

Expected: FAIL vì API/context/locked rendering chưa có; validation expectation mới phải khớp behavior hiện tại.

- [ ] **Step 4: Implement Project creation context**

Thêm type/state/API có tên riêng; giữ `openAddModal()` không tham số để tránh React click event bị hiểu là initial values:

```ts
import type { ISupportCategory } from "../models/ISupportCategory";

export interface IProjectCreationContext {
  readonly customerId: number;
  readonly customerCode: string;
  readonly customerName: string;
}

const [creationContext, setCreationContext] =
  React.useState<IProjectCreationContext>();

const closeModal = React.useCallback(() => {
  setIsModalOpen(false);
  setCreationContext(undefined);
}, []);

const openAddModal = React.useCallback(() => {
  setDraft(EMPTY_DRAFT);
  setEditingId(undefined);
  setFormError(undefined);
  setCreationContext(undefined);
  setIsModalOpen(true);
}, []);

const openAddModalForCustomer = React.useCallback(
  (customer: Pick<ISupportCategory, "id" | "code" | "name">) => {
    setDraft({ ...EMPTY_DRAFT, customerName: String(customer.id) });
    setEditingId(undefined);
    setFormError(undefined);
    setCreationContext({
      customerId: customer.id,
      customerCode: customer.code,
      customerName: customer.name,
    });
    setIsModalOpen(true);
  },
  [],
);
```

Trong `openEditModal`, gọi `setCreationContext(undefined)`. Trong `handleSave`, dùng:

```ts
const customerName = creationContext
  ? String(creationContext.customerId)
  : draft.customerName;
```

Validation và payload dùng `customerName`; sau save thành công gọi `closeModal()`. Return thêm `creationContext`, `closeModal`, `openAddModalForCustomer` nhưng giữ API cũ cho consumer hiện tại.

- [ ] **Step 5: Implement Asset creation context**

Thêm `IAssetCreationContext` và các API tương đương:

```ts
import type { ISupportProject } from "../models/ISupportProject";

export interface IAssetCreationContext {
  readonly projectId: number;
  readonly projectCode: string;
  readonly projectName?: string;
}

const openAddModalForProject = React.useCallback(
  (project: Pick<ISupportProject, "id" | "code" | "projectName">) => {
    setDraft({ ...EMPTY_DRAFT, supportProjectId: project.id });
    setEditingId(undefined);
    setFormError(undefined);
    setCreationContext({
      projectId: project.id,
      projectCode: project.code,
      projectName: project.projectName,
    });
    setIsModalOpen(true);
  },
  [],
);
```

`handleSave` gửi `supportProjectId: creationContext?.projectId || Number(draft.supportProjectId)`. `openAddModal`, `openEditModal`, `closeModal` và save success xóa context đúng như Project hook.

- [ ] **Step 6: Render locked relation field trong modal**

Thêm optional prop `creationContext` đúng type vào hai modal. Thay riêng field parent bằng conditional:

```tsx
{creationContext ? (
  <MdmLockedRelationField
    label="Khách hàng"
    value={`${creationContext.customerCode} - ${creationContext.customerName}`}
  />
) : (
  <FeatureDropdownField2
    label="Khách hàng"
    required
    searchable
    placeholder="Chọn khách hàng..."
    value={draft.customerName}
    options={activeCustomerOptions}
    onChange={(val) =>
      setDraft((current) => ({ ...current, customerName: val || "" }))
    }
  />
)}
```

Asset modal dùng label `Dự án` và value:

```tsx
`${creationContext.projectCode}${
  creationContext.projectName ? ` - ${creationContext.projectName}` : ""
}`
```

- [ ] **Step 7: Run tests và xác nhận PASS**

Run lại Step 3. Expected: PASS; normal mode vẫn có dropdown, guided mode khóa parent và payload không thể đổi parent qua draft.

- [ ] **Step 8: Verify task**

`rg -n "openAddModalForCustomer|openAddModalForProject|creationContext|closeModal"` phải chỉ ra hook, modal và test; không có Router trong hai hook. Giữ unstaged.

---

### Task 5: Customer success prompt và navigation sang Project

**Files:**
- Modify: `src/features/supportCatalog/pages/SupportCategoriesPage.tsx:36-320`
- Create: `test/features/supportCatalog/ui/MdmGuidedCreationFlow.test.tsx`
- Verify: `test/features/supportCatalog/pages/SupportCategoriesPage.test.ts`

- [ ] **Step 1: Viết failing integration tests cho Customer page**

Dùng managed page, `MdmAccessProvider`, `MemoryRouter`, `LocationProbe`, catalog mock và actual `CategoryFormModal` props. Test bốn case:

1. Create active Customer + project view/manage → prompt hiện.
2. CTA → location `/support-projects?customerCode=KH-NEW` và state intent đúng.
3. Create inactive Customer → không có prompt.
4. Thiếu project manage hoặc gọi save với edit ID → không có prompt.

Dùng test harness cụ thể sau để quan sát cả URL và router state:

```tsx
const LocationProbe: React.FC = () => {
  const location = useLocation();
  const intent = parseMdmGuidedCreationIntent(location.state);
  return (
    <output
      data-location={`${location.pathname}${location.search}`}
      data-intent={intent?.kind || "none"}
      data-customer={
        intent?.kind === "createProjectForCustomer"
          ? intent.customerCode
          : undefined
      }
      data-project={
        intent?.kind === "createDeviceForProject"
          ? String(intent.projectId)
          : undefined
      }
    />
  );
};

const createAccessService = (
  allowed: readonly MdmPermissionActionCode[],
): MdmAccessService => ({
  resolve: jest.fn().mockResolvedValue({
    context: {
      userEmail: "tester@ctin.vn",
      m365GroupIds: [],
      supportTeamKeys: [],
    },
    evaluations: {},
    hasAnyAccess: allowed.length > 0,
    can: (action: MdmPermissionActionCode) => allowed.includes(action),
    require: (action: MdmPermissionActionCode) => {
      if (!allowed.includes(action)) throw new Error("FORBIDDEN");
    },
  }),
} as unknown as MdmAccessService);

type TestInitialEntry =
  | string
  | {
      readonly pathname: string;
      readonly search?: string;
      readonly state?: unknown;
    };

const renderManagedPage = async (
  page: React.ReactElement,
  allowed: readonly MdmPermissionActionCode[],
  initialEntry: TestInitialEntry,
): Promise<ReactTestRenderer> => {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      <MemoryRouter
        initialEntries={[initialEntry]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <MdmAccessProvider
          service={createAccessService(allowed)}
          userEmail="tester@ctin.vn"
        >
          {page}
          <LocationProbe />
        </MdmAccessProvider>
      </MemoryRouter>,
    );
    await flushPromises();
  });
  await act(async () => { await flushPromises(); });
  return renderer;
};
```

Import các React Router/test-renderer types, `flushPromises`, permission constants/service, guided parser và các page/modal/prompt component được dùng trong assertions. Mỗi test gọi `renderer.unmount()` để không tạo open handle.

Để submit không phụ thuộc DOM input implementation:

```tsx
act(() => renderer.root
  .findByProps({ "aria-label": "Thêm khách hàng mới" })
  .props.onClick());

const modal = renderer.root.findByType(CategoryFormModal);
act(() => modal.props.setDraft({
  code: "KH-NEW",
  name: "Khách hàng Mới",
  phone: "",
  email: "",
  region: "Toàn quốc",
  serviceGroup: "Bảo hành",
  isActive: true,
}));
await act(async () => modal.props.onSubmit({ preventDefault: jest.fn() }));

expect(renderer.root.findByType(MdmNextStepPrompt).props.recordLabel)
  .toBe("KH-NEW - Khách hàng Mới");
```

- [ ] **Step 2: Run test để xác nhận FAIL**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportCatalog/ui/MdmGuidedCreationFlow.test.tsx
```

Expected: FAIL vì Customer page chưa tạo prompt/intent.

- [ ] **Step 3: Implement Customer prompt state và CTA**

Trong `ICategoryNavigationProps`, thêm `canCreateProjects`. Trong managed component:

```tsx
const navigate = useNavigate();
const [nextCustomer, setNextCustomer] =
  React.useState<ISupportCategory>();

const formVM = useCategoryForm(async (draft, id) => {
  const saved = await vm.save(draft, id);
  if (saved) {
    addToast(
      "success",
      "Thành công",
      id ? "Cập nhật thông tin Khách hàng thành công!" : "Tạo mới Khách hàng thành công!",
    );
    if (id === undefined) {
      setNextCustomer(
        saved.isActive && canCreateProjects ? saved : undefined,
      );
    }
  }
  return saved;
}, existingCustomerCodes);

const continueToProject = React.useCallback(() => {
  if (!nextCustomer) return;
  const target = buildCreateProjectForCustomerNavigation(nextCustomer.code);
  if (!target) return;
  setNextCustomer(undefined);
  navigate(target.path, { state: target.state });
}, [navigate, nextCustomer]);
```

Render `MdmNextStepPrompt` ngay phía trên contextual filter/bảng:

```tsx
{nextCustomer && (
  <MdmNextStepPrompt
    completedStep={1}
    recordLabel={`${nextCustomer.code} - ${nextCustomer.name}`}
    actionLabel="Tạo Dự án cho khách hàng này"
    onContinue={continueToProject}
    onDismiss={() => setNextCustomer(undefined)}
  />
)}
```

Tại `SupportCategoriesPage`, lấy `canCreateProjects` từ `useMdmDestinationAccessVM()` và pass qua props. Read-only page không render prompt.

- [ ] **Step 4: Run focused tests và xác nhận PASS**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportCatalog/ui/MdmGuidedCreationFlow.test.tsx test/features/supportCatalog/pages/SupportCategoriesPage.test.ts
```

Expected: PASS; create flow không ảnh hưởng add action/CRUD hiện có.

- [ ] **Step 5: Verify task**

Xác nhận prompt chỉ được set khi `id === undefined`, Customer active và cả project view/manage đều có. Giữ unstaged.

---

### Task 6: Project intent consumption, catalog retry và Device prompt

**Files:**
- Modify: `src/features/supportCatalog/pages/SupportProjectsPage.tsx:37-385`
- Modify: `test/features/supportCatalog/ui/MdmGuidedCreationFlow.test.tsx`
- Verify: `test/features/supportCatalog/pages/SupportProjectsPage.test.ts`
- Verify: `test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx`

- [ ] **Step 1: Viết failing Project integration tests**

Thêm các case:

- Entry `/support-projects?customerCode=KH-002` với router state `createProjectForCustomer/KH-002`, đủ project view/manage và scoped active Customer → modal mở một lần, draft Customer ID `2`, locked field hiển thị.
- Render chỉ URL không có state → modal không tự mở.
- Đóng modal rồi Back/Forward hoặc rerender current entry → không mở lại.
- Query `KH-001` nhưng intent `KH-002`, duplicate/inactive/out-of-scope Customer hoặc thiếu manage → không mở modal; hiển thị warning chung, không chứa tên bản ghi ngoài scope.
- Lần đầu `listCategories()` reject, pending intent được giữ và nút **Thử lại** xuất hiện; retry resolve thì modal mở.
- Create Project thành công, kể cả `isActive: false`, và đủ device view/manage → prompt bước 2 xuất hiện; edit không tạo prompt.
- CTA tạo đúng `/assets?projectId=100` và state `createDeviceForProject/100`.

- [ ] **Step 2: Run test để xác nhận FAIL**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportCatalog/ui/MdmGuidedCreationFlow.test.tsx
```

Expected: FAIL ở auto-open/retry/Device prompt.

- [ ] **Step 3: Consume intent ở page boundary**

Trong `SupportProjectsPage`:

```tsx
const guided = useMdmGuidedCreationIntent();
const destinationAccess = useMdmDestinationAccessVM();

React.useEffect(() => {
  if (
    guided.pendingIntent &&
    (!catalog || !destinationAccess.canCreateProjects)
  ) {
    guided.clearPendingIntent();
  }
}, [
  catalog,
  destinationAccess.canCreateProjects,
  guided.pendingIntent,
  guided.clearPendingIntent,
]);
```

Pass `guidedIntent`, `onConsumeGuidedIntent`, `canCreateProjects` và `canCreateDevices` vào `ManagedProjects`. Không pass intent vào read-only path.

- [ ] **Step 4: Thay category load silent catch bằng retryable state**

Trong managed component, thêm:

```tsx
const [isCategoryCatalogLoading, setIsCategoryCatalogLoading] =
  React.useState(true);
const [categoryCatalogError, setCategoryCatalogError] =
  React.useState<string>();

const loadCategories = React.useCallback(async (): Promise<void> => {
  setIsCategoryCatalogLoading(true);
  setCategoryCatalogError(undefined);
  try {
    setDynamicCategories(await catalog.listCategories());
  } catch (error) {
    setDynamicCategories([]);
    setCategoryCatalogError(
      error instanceof Error ? error.message : "Không thể tải danh mục Khách hàng.",
    );
  } finally {
    setIsCategoryCatalogLoading(false);
  }
}, [catalog]);

React.useEffect(() => { void loadCategories(); }, [loadCategories]);
```

Giữ SLA/team option loading độc lập như hiện tại. Khi có pending Project intent và category error, render `InlineAlert` cùng `ActionButton` label **Thử lại** gọi `loadCategories` trong `guidedIssue`.

- [ ] **Step 5: Resolve intent an toàn và mở Project form một lần**

```tsx
const [guidedIssue, setGuidedIssue] = React.useState<string>();

React.useEffect(() => {
  if (!guidedIntent) return;
  if (
    guidedIntent.kind !== "createProjectForCustomer" ||
    !canCreateProjects
  ) {
    onConsumeGuidedIntent();
    return;
  }
  if (isCategoryCatalogLoading || categoryCatalogError) return;

  const queryCode = (contextFilter.customerCode || "").trim().toLowerCase();
  const intentCode = guidedIntent.customerCode.trim().toLowerCase();
  const matches = dynamicCategories.filter(
    (customer) => customer.code.trim().toLowerCase() === intentCode,
  );
  const customer = matches.length === 1 ? matches[0] : undefined;

  if (!queryCode || queryCode !== intentCode || !customer || !customer.isActive) {
    setGuidedIssue("Không thể tiếp tục bước tạo Dự án từ liên kết này.");
    onConsumeGuidedIntent();
    return;
  }

  setGuidedIssue(undefined);
  formVM.openAddModalForCustomer(customer);
  onConsumeGuidedIntent();
}, [
  canCreateProjects,
  categoryCatalogError,
  contextFilter.customerCode,
  dynamicCategories,
  formVM.openAddModalForCustomer,
  guidedIntent,
  isCategoryCatalogLoading,
  onConsumeGuidedIntent,
]);
```

Warning text không phân biệt missing với out-of-scope.

- [ ] **Step 6: Tạo Device prompt sau Project create**

Trong save callback, chỉ set `nextProject` khi `id === undefined`, saved ID là số dương và `canCreateDevices`. Render `MdmNextStepPrompt` step 2. CTA dùng:

```tsx
const target = buildCreateDeviceForProjectNavigation(nextProject.id);
if (target) navigate(target.path, { state: target.state });
```

Thay modal `onClose` bằng `formVM.closeModal` và pass `creationContext={formVM.creationContext}`.

- [ ] **Step 7: Run focused tests và xác nhận PASS**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportCatalog/ui/MdmGuidedCreationFlow.test.tsx test/features/supportCatalog/pages/SupportProjectsPage.test.ts test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx
```

Expected: PASS; contextual links/filter cũ vẫn xanh, intent không được replay.

- [ ] **Step 8: Verify task**

Xác nhận page chỉ resolve từ `dynamicCategories` đã scoped, không query thêm bản ghi theo ID/code và không dùng SharePoint internal field name. Giữ unstaged.

---

### Task 7: Asset intent consumption và Project catalog retry

**Files:**
- Modify: `src/features/supportCatalog/pages/AssetsPage.tsx:26-571`
- Modify: `src/features/supportCatalog/components/AssetCatalogManager.tsx:26-306`
- Modify: `test/features/supportCatalog/ui/MdmGuidedCreationFlow.test.tsx`
- Verify: `test/features/supportCatalog/pages/AssetsPage.test.ts`
- Verify: `test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx`

- [ ] **Step 1: Viết failing Asset integration tests**

Thêm case:

- `/assets?projectId=42` + matching `createDeviceForProject` state + device view/manage + scoped project → Asset modal mở một lần, `supportProjectId=42`, locked Project field hiện.
- URL không state, mismatch query/intent, invalid/out-of-scope Project hoặc thiếu device manage → không mở modal.
- `listProjects()` reject lần đầu → warning + **Thử lại**, retry resolve → modal mở.
- Close/reload/Back/Forward không phát lại intent.
- Normal **Thêm thiết bị mới** vẫn render Project dropdown và cho chọn Project khác.
- Submit guided Asset gửi numeric `supportProjectId: 42`.

- [ ] **Step 2: Run test để xác nhận FAIL**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportCatalog/ui/MdmGuidedCreationFlow.test.tsx
```

Expected: FAIL ở Asset auto-open/retry/locked parent.

- [ ] **Step 3: Consume/clear intent ở `AssetsPage`**

Gọi `useMdmGuidedCreationIntent()` và lấy `canCreateDevices`. Nếu không có managed `catalog` hoặc thiếu capability, clear pending intent bằng effect. Mở rộng props truyền vào `AssetCatalogManager`:

```ts
readonly guidedIntent?: MdmGuidedCreationIntent;
readonly onConsumeGuidedIntent?: () => void;
readonly canCreateDevices?: boolean;
```

Để giữ backward compatibility cho component đang được export, khai báo ngoài component và dùng làm default stable callback:

```ts
const NOOP_GUIDED_INTENT = (): void => undefined;
```

Khi destructure props:

```ts
guidedIntent,
onConsumeGuidedIntent = NOOP_GUIDED_INTENT,
canCreateDevices = false,
```

Read-only Asset page không auto-open form.

- [ ] **Step 4: Làm Project catalog retryable trong `AssetCatalogManager`**

Thay `catalog.listProjects().catch(() => {})` bằng `loadProjects` callback có:

```tsx
const [isProjectCatalogLoading, setIsProjectCatalogLoading] =
  React.useState(true);
const [projectCatalogError, setProjectCatalogError] =
  React.useState<string>();
```

Success set `projects`; failure set `projects=[]` và message chung; finally clear loading. Giữ category/vendor/device-choice load hiện tại ngoài callback này. Khi pending intent và lỗi, render `InlineAlert` + nút **Thử lại** gọi `loadProjects`.

- [ ] **Step 5: Resolve Project intent và mở Asset form một lần**

Effect tương ứng Project task:

```tsx
React.useEffect(() => {
  if (!guidedIntent) return;
  if (guidedIntent.kind !== "createDeviceForProject" || !canCreateDevices) {
    onConsumeGuidedIntent();
    return;
  }
  if (isProjectCatalogLoading || projectCatalogError) return;

  const project = projects.find(
    (candidate) => candidate.id === guidedIntent.projectId,
  );
  if (contextFilter.projectId !== guidedIntent.projectId || !project) {
    setGuidedIssue("Không thể tiếp tục bước tạo Thiết bị từ liên kết này.");
    onConsumeGuidedIntent();
    return;
  }

  setGuidedIssue(undefined);
  formVM.openAddModalForProject(project);
  onConsumeGuidedIntent();
}, [
  canCreateDevices,
  contextFilter.projectId,
  formVM.openAddModalForProject,
  guidedIntent,
  isProjectCatalogLoading,
  onConsumeGuidedIntent,
  projectCatalogError,
  projects,
]);
```

Không yêu cầu `project.isActive`; đây là quyết định đã duyệt để cho phép chuẩn bị master data.

- [ ] **Step 6: Wire Asset modal guided context**

Thay `onClose={() => formVM.setIsModalOpen(false)}` bằng `onClose={formVM.closeModal}` và pass `creationContext={formVM.creationContext}`. Normal add action tiếp tục gọi `formVM.openAddModal` không tham số.

- [ ] **Step 7: Run focused tests và xác nhận PASS**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportCatalog/ui/MdmGuidedCreationFlow.test.tsx test/features/supportCatalog/pages/AssetsPage.test.ts test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx
```

Expected: PASS; Project filtering/link/RMA behavior không bị thay đổi.

- [ ] **Step 8: Verify task**

Xác nhận Asset save vẫn đi qua `AssetService`, không thêm field guided vào draft/payload và không sửa `AssetCommandRepository`. Giữ unstaged.

---

### Task 8: Regression, responsive và build verification

**Files:**
- Verify all files listed above
- Modify only if a test reveals a defect inside the approved guided-flow scope

- [ ] **Step 1: Run toàn bộ focused guided/MDM suite**

```powershell
npx jest --config jest.config.js --runInBand `
  test/features/supportCatalog/navigation/mdmNavigation.test.tsx `
  test/features/supportCatalog/navigation/mdmGuidedCreation.test.tsx `
  test/features/supportCatalog/viewmodels/MdmNavigationVM.test.ts `
  test/features/supportCatalog/viewmodels/MdmContextFilters.test.ts `
  test/features/supportCatalog/viewmodels/useProjectForm.test.tsx `
  test/features/supportCatalog/viewmodels/useAssetForm.test.tsx `
  test/features/supportCatalog/services/SupportProjectService.test.ts `
  test/features/supportCatalog/services/AssetService.test.ts `
  test/features/supportCatalog/ui/MdmNavigationUi.test.tsx `
  test/features/supportCatalog/ui/MdmNavigation.responsive.test.ts `
  test/features/supportCatalog/ui/MdmGuidedCreationUi.test.tsx `
  test/features/supportCatalog/ui/MdmGuidedCreation.responsive.test.ts `
  test/features/supportCatalog/ui/MdmCrossScreenNavigation.test.tsx `
  test/features/supportCatalog/ui/MdmGuidedCreationFlow.test.tsx `
  test/features/supportCatalog/pages/SupportCategoriesPage.test.ts `
  test/features/supportCatalog/pages/SupportProjectsPage.test.ts `
  test/features/supportCatalog/pages/AssetsPage.test.ts `
  test/webparts/tss/composition/modules/mdmModuleAccess.test.tsx `
  test/webparts/tss/routing/routes.test.ts
```

Expected: tất cả suite/test PASS; không còn failure thông báo validation cũ của `useAssetForm`.

- [ ] **Step 2: Nếu Jest báo open handle, chẩn đoán trước khi force exit**

```powershell
npx jest --config jest.config.js --runInBand --detectOpenHandles test/features/supportCatalog/ui/MdmGuidedCreationFlow.test.tsx
```

Expected: PASS và process thoát. Nếu handle đến từ test mới, unmount renderer/cleanup timer trong test mới; không thêm `--forceExit` vào script dự án.

- [ ] **Step 3: Chạy standard production build**

Ghi lại `git status --short` trước build, sau đó:

```powershell
npm run build
```

Expected: Gulp bundle/package solution hoàn thành không có TypeScript/SCSS error. Vì script có `gulp clean`, so sánh status trước/sau; không tự khôi phục hay xóa bất kỳ thay đổi có sẵn nào. Chỉ đánh giá generated-file delta liên quan trực tiếp SCSS guided flow.

- [ ] **Step 4: Kiểm tra không vượt scope**

```powershell
git diff --name-only
git status --short
rg -n "mdmGuidedCreationIntent|openAddModalForCustomer|openAddModalForProject" src test
git diff -- src/features/supportCatalog/services src/features/supportCatalog/repositories src/features/supportCatalog/config package.json package-lock.json pnpm-lock.yaml yarn.lock
```

Expected: lệnh diff cuối không có thay đổi guided-flow; không có dependency/lockfile/schema/payload change.

- [ ] **Step 5: GitNexus pre-handoff change detection**

Chỉ chạy khi GitNexus transport hoạt động:

```text
mcp__gitnexus__detect_changes(repo="ctin-tss", scope="unstaged")
```

Expected: affected symbols tập trung ở supportCatalog MDM pages/ViewModels/UI và tests. Nếu transport vẫn đóng hoặc index vẫn chậm HEAD, ghi limitation trong handoff và dựa trên focused tests/build; không chạy force/repair/expanded analyze.

- [ ] **Step 6: Final manual acceptance checklist**

Xác nhận bằng local page ở 375, 834 và 1440 px:

- Active Customer create → prompt → Project modal tự mở, Customer locked.
- Bỏ qua prompt giữ trang và dữ liệu.
- Inactive Customer/thiếu permission không có CTA.
- Project create (active hoặc inactive) → prompt → Asset modal tự mở, Project locked.
- Refresh/Back/Forward không tự mở lại modal.
- Normal add forms vẫn có dropdown parent.
- Invalid/mismatch/out-of-scope intent chỉ hiện warning chung và không lộ record.
- Retry parent catalog mở đúng form sau khi tải thành công.
- Keyboard focus nhìn thấy, CTA/Bỏ qua usable, không horizontal overflow.

- [ ] **Step 7: Handoff unstaged**

Không stage/commit/push. Báo danh sách file sửa, test/build evidence, GitNexus limitation nếu còn, và mọi rủi ro còn lại cho người dùng review.
