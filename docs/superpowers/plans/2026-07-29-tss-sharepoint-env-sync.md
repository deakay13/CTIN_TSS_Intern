# TSS SharePoint Environment Synchronization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đồng bộ `.env` và `.env.staging` với 32 SharePoint List `TSS_*` hiện có, thay các tên cấu hình legacy có đối tượng kế nhiệm rõ ràng và xóa bảy cấu hình không có List thay thế.

**Architecture:** Hai file môi trường là registry tên List theo module và phải có cùng tập key. Source chỉ import các key canonical tương ứng với SharePoint current-state; adapter legacy không có List production sẽ nhận tên List qua constructor thay vì phụ thuộc global configuration, nhờ đó domain service và mock vẫn được giữ nguyên.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Jest, dotenv, SharePoint REST.

## Global Constraints

- Không sửa trực tiếp `src/config/EnvConfig.ts`; Gulp sinh lại file này từ `.env`.
- Giữ nguyên build IDs và các giá trị production/staging riêng.
- Không thay đổi dependency hoặc lockfile.
- Không stage, commit, push, merge hoặc tạo Pull Request.
- Chỉ dùng tên List và site URL đã quan sát trong `.docs/knowledge/sharepoint/tss-sharepoint-schema-current.json`.

---

### Task 1: Khóa contract môi trường canonical

**Files:**
- Modify: `test/config/envParity.test.ts`
- Modify: `.env`
- Modify: `.env.staging`

**Interfaces:**
- Consumes: Snapshot có 32 List `TSS_*`, `LST_Employees`, `LST_Departments` và lookup tới `LST_Locations`, `LST_JobTitles`.
- Produces: Hai file env có cùng key, chứa tên List canonical và không còn bảy key obsolete.

- [ ] **Step 1: Viết test thất bại**

Thêm danh sách `OBSOLETE_CONFIG_KEYS` và assertion:

```ts
const OBSOLETE_CONFIG_KEYS = [
  "TSS_USER_PREFERENCES_LIST_TITLE",
  "TSS_SUPPORT_ACCESS_LIST_TITLE",
  "TSS_SUPPORT_STAFF_SKILLS_LIST_TITLE",
  "TSS_SUPPORT_CATEGORIES_LIST_TITLE",
  "TSS_TICKET_COMMUNICATIONS_LIST_TITLE",
  "TSS_TICKET_ESCALATIONS_LIST_TITLE",
  "TSS_ON_CALL_ROTATIONS_LIST_TITLE",
] as const;

it.each([".env", ".env.staging"])(
  "does not expose obsolete SharePoint List keys in %s",
  (fileName) => {
    const environment = readEnv(fileName);
    OBSOLETE_CONFIG_KEYS.forEach((key) =>
      expect(environment).not.toHaveProperty(key),
    );
  },
);
```

Đồng thời khai báo contract canonical cho TKT, INT và REP.

- [ ] **Step 2: Chạy test để xác nhận thất bại**

Run:

```powershell
npx jest --config jest.config.js test/config/envParity.test.ts --runInBand
```

Expected: FAIL vì bảy key obsolete vẫn tồn tại và các key canonical chưa đầy đủ.

- [ ] **Step 3: Cập nhật hai file môi trường**

Điền site URL, HRM reference List và toàn bộ tên List canonical. Thay:

```text
TSS_TICKET_EVENTS_LIST_TITLE          -> TSS_TICKET_ACTIVITIES_LIST_TITLE
TSS_SUPPORT_PROJECTS_LIST_TITLE       -> TSS_PROJECTS_LIST_TITLE
TSS_SLA_POLICIES_LIST_TITLE           -> TSS_SLA_DEFINITIONS_LIST_TITLE
TSS_ASSETS_LIST_TITLE                 -> TSS_DEVICES_LIST_TITLE
TSS_ASSET_RMA_CASES_LIST_TITLE        -> TSS_DEVICE_REPLACEMENTS_LIST_TITLE
TSS_SUPPORT_STAFF_LIST_TITLE          -> TSS_EMPLOYEES_LIST_TITLE
TSS_HRM_EMPLOYEE_DIRECTORY_LIST_TITLE -> EMPLOYEES_LIST_TITLE
```

Xóa bảy key trong `OBSOLETE_CONFIG_KEYS`.

- [ ] **Step 4: Chạy test contract**

Run:

```powershell
npx jest --config jest.config.js test/config/envParity.test.ts --runInBand
```

Expected: PASS.

### Task 2: Đồng bộ consumer và mock EnvConfig

**Files:**
- Modify: `test/__mocks__/envConfig.ts`
- Modify: `src/features/tickets/repositories/TicketEventRepository.ts`
- Modify: `src/features/supportCatalog/repositories/SupportProjectRepository.ts`
- Modify: `src/features/supportCatalog/repositories/AssetRepository.ts`
- Modify: `src/features/supportSla/repositories/SlaPolicyRepository.ts`
- Modify: `src/features/assets/repositories/AssetRmaRepository.ts`
- Modify: `src/features/supportOrganization/repositories/SharePointSupportOrganizationRepository.ts`

**Interfaces:**
- Consumes: Canonical exports `ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE`, `ENV_TSS_PROJECTS_LIST_TITLE`, `ENV_TSS_DEVICES_LIST_TITLE`, `ENV_TSS_SLA_DEFINITIONS_LIST_TITLE`, `ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE`, `ENV_TSS_EMPLOYEES_LIST_TITLE`.
- Produces: Không còn import hoặc error message dùng tên cấu hình legacy có replacement.

- [ ] **Step 1: Cập nhật Jest EnvConfig mock**

Giữ tên và giá trị mock đồng dạng production:

```ts
export const ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE = "TSS_TicketActivities";
export const ENV_TSS_PROJECTS_LIST_TITLE = "TSS_Projects";
export const ENV_TSS_DEVICES_LIST_TITLE = "TSS_Devices";
export const ENV_TSS_SLA_DEFINITIONS_LIST_TITLE = "TSS_SLADefinitions";
export const ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE = "TSS_DeviceReplacements";
```

Không export bảy key obsolete.

- [ ] **Step 2: Đổi import và guard trong repository có replacement**

Mỗi repository dùng đúng canonical key và error message. Ví dụ:

```ts
if (!ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE) {
  throw new Error("TSS_TICKET_ACTIVITIES_LIST_TITLE is not configured.");
}
```

- [ ] **Step 3: Tách adapter legacy khỏi global configuration**

`UserPreferenceRepository`, `SupportAccessRepository`, `SupportCategoryRepository` và `OnCallRepository` nhận optional `listTitle` qua constructor. Khi thiếu, throw message nói rõ SharePoint List không được cấu hình; không import bảy key obsolete.

- [ ] **Step 4: Cập nhật test repository**

Các test adapter truyền tên List fixture trực tiếp, ví dụ:

```ts
new SupportAccessRepository({} as never, "SupportStaffProfiles")
```

- [ ] **Step 5: Chạy test repository liên quan**

Run:

```powershell
npx jest --config jest.config.js test/features/supportAccess/repositories/SupportAccessRepository.test.ts test/core/preferences/TablePreferenceService.test.ts --runInBand
```

Expected: PASS.

### Task 3: Cập nhật tài liệu contract

**Files:**
- Modify: `docs/architecture/htkt-sharepoint-contract.md`
- Modify: `docs/runbooks/htkt-sla-operations.md`

**Interfaces:**
- Consumes: Registry canonical trong `.env`.
- Produces: Tài liệu không còn hướng dẫn cấu hình List đã bị loại bỏ hoặc tên legacy.

- [ ] **Step 1: Thay bảng cấu hình cũ bằng registry canonical**

Ghi rõ `TSS_TicketActivities` là current-state thay cho `TicketEvents`; không mô tả bảy List đã loại bỏ như dependency production.

- [ ] **Step 2: Quét tên legacy**

Run:

```powershell
rg -n "TSS_(USER_PREFERENCES|SUPPORT_ACCESS|SUPPORT_STAFF_SKILLS|SUPPORT_CATEGORIES|TICKET_COMMUNICATIONS|TICKET_ESCALATIONS|ON_CALL_ROTATIONS|SUPPORT_PROJECTS|SLA_POLICIES|ASSETS|TICKET_EVENTS|ASSET_RMA_CASES)_LIST_TITLE" . --glob "!node_modules/**"
```

Expected: không còn kết quả ngoài plan lịch sử này.

### Task 4: Xác minh tích hợp

**Files:**
- Verify only: all changed files

**Interfaces:**
- Consumes: Env contract và source imports sau đồng bộ.
- Produces: Test/build evidence và danh sách rủi ro schema còn lại.

- [ ] **Step 1: Sinh lại EnvConfig bằng pipeline**

Run:

```powershell
npx gulp build --no-color
```

Expected: Gulp sinh `src/config/EnvConfig.ts` từ `.env` và TypeScript không có missing export.

- [ ] **Step 2: Chạy test**

Run:

```powershell
npx jest --config jest.config.js --runInBand
```

Expected: PASS.

- [ ] **Step 3: Kiểm tra parity và giá trị**

Parse hai file bằng `dotenv`, xác nhận cùng tập key và mọi List canonical có đúng title từ snapshot.

- [ ] **Step 4: Rà soát thay đổi**

Run:

```powershell
git diff --check
git status --short
```

Expected: không có whitespace error; không stage hoặc commit.
