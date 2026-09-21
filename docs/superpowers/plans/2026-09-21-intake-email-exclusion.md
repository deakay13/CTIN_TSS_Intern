# Intake Email Exclusion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho phép quản lý email/tên miền không tiếp nhận trong ADM, hiển thị các Intake đang xử lý khớp quy tắc trong một tab riêng, và từ chối các mục được chọn trên trang hiện tại.

**Architecture:** Tạo feature độc lập `intakeEmailExclusions` sở hữu model, policy, SharePoint repository, service và UI quản trị. Lớp composition gắn panel này vào `AdmHubPage` và cung cấp một gateway khớp email cho `IntakePage`, tránh phụ thuộc trực tiếp giữa `supportOrganization`, `intakeRequest` và feature mới. Intake tiếp tục tải danh sách hiện có, nhận projection các ID khớp từ gateway, rồi lọc và xử lý lựa chọn ở ViewModel.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, SharePoint REST/SPHttpClient, Jest, React Test Renderer.

**Spec:** `docs/superpowers/specs/2026-09-21-intake-email-exclusion-design.md`

## Global Constraints

- Giữ luồng trách nhiệm `Page/Component → ViewModel → Service → Repository`; policy nghiệp vụ phải kiểm thử độc lập.
- Không tạo phụ thuộc trực tiếp giữa các feature; mọi kết nối ADM/Intake đi qua composition hoặc consumer-owned contract.
- `src/core` là read-only; tái sử dụng `PageState`, `DataTable`, `ConfirmDialog`, nút, field và hook hiện có.
- Giữ React 17, TypeScript 4.7, Fluent UI v8; không thêm dependency, UI library, state library hoặc build tool.
- Cấu hình tên list phải đồng bộ trong `.env` và `.env.staging`; không sửa tay `src/config/EnvConfig.ts`, chạy Gulp để sinh lại.
- Kiểm tra schema vật lý từ `.docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json`; chỉ query/write internal field đã provision và xác minh.
- SharePoint query phải có giới hạn hợp lý, không dùng OData `ne`, không đặt `$top >= 5000`, và đi tiếp bằng `nextLink` nếu có.
- Không tự động từ chối Intake; chỉ cập nhật sau thao tác chọn, xác nhận và revalidate.
- Không hard-delete quy tắc; chỉ bật/tắt.
- UI ADM bám `AdmTaxonomyManagementPanel`; UI tab khớp bám màn hình Intake hiện có.
- Mọi UI mới có checkpoint mobile `<= 768px`, tablet `769px–1024px`, desktop `>= 1025px`.
- Không sửa `.gitignore`, không `git add/commit/push` nếu người dùng chưa yêu cầu rõ trong phiên thực thi.

## Review Focus

- Sender bị thiếu hoặc sai định dạng phải không khớp và không làm hỏng toàn bộ tab; Task 1 có test policy cho trường hợp này.
- Domain gần giống như `notmiawifi.vn` phải không khớp `miawifi.vn`; Task 1 có test boundary-safe domain.
- Quy tắc bị tắt trong lúc người dùng đang xem phải không tự động cập nhật Intake; Task 4 kiểm tra refresh projection và Task 6 revalidate trạng thái Intake trước khi ghi.
- Rule repository lỗi phải hiển thị lỗi riêng ở tab email không tiếp nhận, trong khi các tab Intake khác vẫn dùng được; Task 4 có test trạng thái lỗi tách biệt.
- Một mục trong lô đã đổi trạng thái phải thất bại riêng, các mục hợp lệ vẫn được từ chối và báo tổng hợp; Task 6 có test partial success.

---

## File Structure

### Feature mới `src/features/intakeEmailExclusions`

```text
src/features/intakeEmailExclusions/
├── config/intakeEmailExclusionSharePointSchema.ts
├── domain/models/IntakeEmailExclusion.ts
├── domain/policies/IntakeEmailExclusionPolicy.ts
├── repositories/IIntakeEmailExclusionRepository.ts
├── repositories/SharePointIntakeEmailExclusionRepository.ts
├── services/IntakeEmailExclusionService.ts
├── ui/viewModels/IntakeEmailExclusionViewModel.ts
├── ui/components/IntakeEmailExclusionFormDialog.tsx
├── ui/components/IntakeEmailExclusionManagementPanel.tsx
├── ui/components/IntakeEmailExclusionManagementPanel.module.scss
├── ui/components/IntakeEmailExclusionManagementPanel.module.scss.ts
└── index.ts
```

`domain` chứa contract và logic khớp thuần. Repository chỉ biết SharePoint. Service điều phối validation/mutation/matching. ViewModel giữ state quản trị. Components chỉ render và phát user intent.

### Điểm tích hợp hiện có

- `AdmHubPage.tsx` nhận panel dưới dạng prop và thêm tab query-string.
- `admModule.tsx` tạo repository/service/panel.
- `Sidebar.tsx` thêm menu con trỏ tới `/adm?tab=intake-email-exclusions`.
- `intakeRequest/contracts/IIntakeEmailExclusionGateway.ts` là port do Intake sở hữu.
- `platformModule.tsx` tạo adapter từ service feature mới sang port Intake.
- `useIntakeList.ts` giữ projection khớp và lỗi rule riêng.
- `IntakeFilter`, `IntakeList`, `IntakeCardItem`, `IntakePage` thêm tab, chọn dòng và bulk action.

---

### Task 1: Khóa schema contract, model và policy khớp email

**Files:**
- Create: `.docs/knowledge/sharepoint/INT/intake-email-exclusions/migrate-tss-intake-email-exclusions-schema.js`
- Create: `.docs/knowledge/sharepoint/INT/intake-email-exclusions/audit-tss-intake-email-exclusions-schema.js`
- Modify: `.env`
- Modify: `.env.staging`
- Modify: `test/__mocks__/envConfig.ts`
- Modify: `test/config/envParity.test.ts`
- Create: `src/features/intakeEmailExclusions/config/intakeEmailExclusionSharePointSchema.ts`
- Create: `src/features/intakeEmailExclusions/domain/models/IntakeEmailExclusion.ts`
- Create: `src/features/intakeEmailExclusions/domain/policies/IntakeEmailExclusionPolicy.ts`
- Create: `test/features/intakeEmailExclusions/domain/IntakeEmailExclusionPolicy.test.ts`

**Interfaces:**
- Consumes: sender `{ id: number; senderEmail: string }` và SharePoint list contract đã duyệt.
- Produces: `IIntakeEmailExclusionRule`, `IIntakeEmailExclusionDraft`, `IIntakeEmailExclusionCandidate`, `IIntakeEmailExclusionMatch`, `normalizeIntakeEmailExclusionDraft()`, `getIntakeEmailExclusionRedundancyWarning()`, `matchIntakeEmailExclusion()`.

- [ ] **Step 1: Viết test đỏ cho normalization và matching**

```typescript
describe("IntakeEmailExclusionPolicy", () => {
  it("normalizes an exact email", () => {
    expect(normalizeIntakeEmailExclusionDraft({
      matchType: "Email", value: " User@Example.COM ", isActive: true,
    }).value).toBe("user@example.com");
  });

  it("matches a root domain and subdomain with a label boundary", () => {
    const rule = activeRule({ matchType: "Domain", value: "miawifi.vn" });
    expect(matchIntakeEmailExclusion("a@miawifi.vn", [rule])?.ruleId).toBe(rule.id);
    expect(matchIntakeEmailExclusion("a@alerts.miawifi.vn", [rule])?.ruleId).toBe(rule.id);
    expect(matchIntakeEmailExclusion("a@notmiawifi.vn", [rule])).toBeUndefined();
  });

  it("ignores inactive rules and invalid senders", () => {
    expect(matchIntakeEmailExclusion("not-an-email", [activeDomain("example.com")])).toBeUndefined();
    expect(matchIntakeEmailExclusion("a@example.com", [inactiveDomain("example.com")])).toBeUndefined();
  });

  it("prefers exact email before the longest matching domain", () => {
    const result = matchIntakeEmailExclusion("ops@alerts.miawifi.vn", [
      activeDomain("miawifi.vn"), activeDomain("alerts.miawifi.vn"),
      activeEmail("ops@alerts.miawifi.vn"),
    ]);
    expect(result?.matchType).toBe("Email");
  });

  it("warns without blocking when an exact email is covered by a domain", () => {
    expect(getIntakeEmailExclusionRedundancyWarning(
      { matchType: "Email", value: "ops@alerts.miawifi.vn", isActive: true },
      [activeDomain("miawifi.vn")],
    )).toContain("đã được bao phủ");
  });
});
```

- [ ] **Step 2: Chạy test để xác nhận thất bại**

Run: `npm test -- --runInBand test/features/intakeEmailExclusions/domain/IntakeEmailExclusionPolicy.test.ts`

Expected: FAIL vì model và policy chưa tồn tại.

- [ ] **Step 3: Định nghĩa model và policy tối thiểu**

```typescript
export type IntakeEmailExclusionMatchType = "Email" | "Domain";

export interface IIntakeEmailExclusionRule {
  readonly id: number;
  readonly matchType: IntakeEmailExclusionMatchType;
  readonly value: string;
  readonly isActive: boolean;
  readonly note?: string;
  readonly createdAt?: Date;
  readonly createdBy?: string;
  readonly modifiedAt?: Date;
  readonly modifiedBy?: string;
}

export interface IIntakeEmailExclusionCandidate {
  readonly id: number;
  readonly senderEmail: string;
}

export interface IIntakeEmailExclusionMatch {
  readonly intakeId: number;
  readonly ruleId: number;
  readonly matchType: IntakeEmailExclusionMatchType;
  readonly value: string;
  readonly label: string;
}
```

Policy phải tách domain sau dấu `@`, so sánh `candidateDomain === ruleDomain || candidateDomain.endsWith("." + ruleDomain)`, bỏ inactive, và sắp ưu tiên `Email` rồi domain dài nhất. Redundancy warning chỉ trả message; nó không làm normalization/create thất bại.

- [ ] **Step 4: Thêm schema constant, env parity và migration dry-run**

Thêm cùng một biến vào hai env:

```dotenv
TSS_INTAKE_EMAIL_EXCLUSIONS_LIST_TITLE=TSS_IntakeEmailExclusions
```

Schema target:

```typescript
export const INTAKE_EMAIL_EXCLUSION_FIELDS = {
  id: "Id",
  value: "Title",
  matchType: "MatchType",
  isActive: "IsActive",
  note: "Note",
  created: "Created",
  author: "Author",
  modified: "Modified",
  editor: "Editor",
} as const;
```

Migration helper phải mặc định dry-run, tạo list `TSS_IntakeEmailExclusions`, bật version history, tắt attachments, tạo `MatchType` Choice (`Email`, `Domain`), `IsActive` Yes/No mặc định true, `Note` multiline plain text, và unique index cho khóa chuẩn hóa. Vì SharePoint không hỗ trợ unique nhiều cột trực tiếp, thêm field ẩn `NormalizedKey` single-line unique với giá trị `MatchType:value` và ghi field này từ repository.

- [ ] **Step 5: Chạy test policy và env parity**

Run: `npm test -- --runInBand test/features/intakeEmailExclusions/domain/IntakeEmailExclusionPolicy.test.ts test/config/envParity.test.ts`

Expected: PASS.

- [ ] **Step 6: Gate schema vật lý**

Trong môi trường SharePoint đã đăng nhập, chạy audit trước. Nếu list chưa tồn tại, chạy migration dry-run, kiểm tra plan, rồi chỉ apply khi có thẩm quyền triển khai. Sau apply, chạy lại inspector và xác nhận full-schema có đúng internal fields trước Task 2. Repository production không được merge nếu gate này chưa có bằng chứng.

- [ ] **Step 7: Commit checkpoint khi được người dùng cho phép**

Suggested message: `feat(intake): define email exclusion schema and policy`

---

### Task 2: Repository, service và ViewModel quản trị

**Files:**
- Create: `src/features/intakeEmailExclusions/repositories/IIntakeEmailExclusionRepository.ts`
- Create: `src/features/intakeEmailExclusions/repositories/SharePointIntakeEmailExclusionRepository.ts`
- Create: `src/features/intakeEmailExclusions/services/IntakeEmailExclusionService.ts`
- Create: `src/features/intakeEmailExclusions/ui/viewModels/IntakeEmailExclusionViewModel.ts`
- Create: `src/features/intakeEmailExclusions/index.ts`
- Create: `test/features/intakeEmailExclusions/repositories/SharePointIntakeEmailExclusionRepository.test.ts`
- Create: `test/features/intakeEmailExclusions/services/IntakeEmailExclusionService.test.ts`
- Create: `test/features/intakeEmailExclusions/ui/IntakeEmailExclusionViewModel.test.ts`

**Interfaces:**
- Consumes: Task 1 model/policy và `ENV_TSS_INTAKE_EMAIL_EXCLUSIONS_LIST_TITLE` được Gulp sinh.
- Produces: repository CRUD không-delete, service quản trị/matching, ViewModel filter/mutation state.

```typescript
export interface IIntakeEmailExclusionRepository {
  list(): Promise<readonly IIntakeEmailExclusionRule[]>;
  create(draft: IIntakeEmailExclusionDraft): Promise<IIntakeEmailExclusionRule>;
  update(id: number, draft: IIntakeEmailExclusionDraft): Promise<IIntakeEmailExclusionRule>;
  setActive(id: number, isActive: boolean): Promise<IIntakeEmailExclusionRule>;
}

export class IntakeEmailExclusionService {
  list(): Promise<readonly IIntakeEmailExclusionRule[]>;
  create(draft: IIntakeEmailExclusionDraft): Promise<IIntakeEmailExclusionRule>;
  update(id: number, draft: IIntakeEmailExclusionDraft): Promise<IIntakeEmailExclusionRule>;
  setActive(id: number, isActive: boolean): Promise<IIntakeEmailExclusionRule>;
  matchCandidates(candidates: readonly IIntakeEmailExclusionCandidate[]):
    Promise<readonly IIntakeEmailExclusionMatch[]>;
}
```

- [ ] **Step 1: Viết test đỏ cho repository mapping và bounded query**

Test phải khóa `$select` cho `Id,Title,MatchType,IsActive,Note,Created,Author/Title,Modified,Editor/Title`, `$expand=Author,Editor`, `$top=200`, mapping audit fields, payload `NormalizedKey`, và không có method delete.

- [ ] **Step 2: Chạy repository test để xác nhận thất bại**

Run: `npm test -- --runInBand test/features/intakeEmailExclusions/repositories/SharePointIntakeEmailExclusionRepository.test.ts`

Expected: FAIL vì repository chưa tồn tại.

- [ ] **Step 3: Implement repository tối thiểu**

Repository dùng `SPHttpClient`, kiểm tra `response.ok`, encode list title, map `Author/Title` và `Editor/Title`, theo `odata.nextLink` nếu xuất hiện, và phát lỗi tiếng Việt an toàn. `setActive()` chỉ PATCH `IsActive`; không tạo API delete.

- [ ] **Step 4: Viết test đỏ cho service**

```typescript
it("blocks a duplicate normalized key before create", async () => {
  repository.list.mockResolvedValue([activeEmail("ops@example.com")]);
  await expect(service.create({ matchType: "Email", value: " OPS@example.com ", isActive: true }))
    .rejects.toThrow("đã tồn tại");
  expect(repository.create).not.toHaveBeenCalled();
});

it("returns one most-specific match per candidate", async () => {
  repository.list.mockResolvedValue([activeDomain("example.com"), activeEmail("ops@example.com")]);
  await expect(service.matchCandidates([{ id: 9, senderEmail: "ops@example.com" }]))
    .resolves.toEqual([expect.objectContaining({ intakeId: 9, matchType: "Email" })]);
});
```

- [ ] **Step 5: Implement service và ViewModel**

ViewModel fields:

```typescript
public rules: readonly IIntakeEmailExclusionRule[] = [];
public isLoading = false;
public isSaving = false;
public changingStatusId?: number;
public errorMessage?: string;
public searchQuery = "";
public typeFilter: "ALL" | "Email" | "Domain" = "ALL";
public statusFilter: "ALL" | "Active" | "Inactive" = "ALL";
```

`filteredRules` lọc normalized value/note/type/status. `save()` và `setActive()` reload list sau mutation, giữ form input ở component khi save thất bại.

- [ ] **Step 6: Chạy ba test suite**

Run: `npm test -- --runInBand test/features/intakeEmailExclusions/repositories/SharePointIntakeEmailExclusionRepository.test.ts test/features/intakeEmailExclusions/services/IntakeEmailExclusionService.test.ts test/features/intakeEmailExclusions/ui/IntakeEmailExclusionViewModel.test.ts`

Expected: PASS.

- [ ] **Step 7: Commit checkpoint khi được người dùng cho phép**

Suggested message: `feat(intake): add email exclusion persistence service`

---

### Task 3: UI quản trị đồng bộ ADM và điều hướng

**Files:**
- Create: `src/features/intakeEmailExclusions/ui/components/IntakeEmailExclusionFormDialog.tsx`
- Create: `src/features/intakeEmailExclusions/ui/components/IntakeEmailExclusionManagementPanel.tsx`
- Create: `src/features/intakeEmailExclusions/ui/components/IntakeEmailExclusionManagementPanel.module.scss`
- Create: `src/features/intakeEmailExclusions/ui/components/IntakeEmailExclusionManagementPanel.module.scss.ts`
- Modify: `src/features/intakeEmailExclusions/index.ts`
- Modify: `src/features/supportOrganization/pages/AdmHubPage.tsx`
- Modify: `src/features/layout/sidebar/Sidebar.tsx`
- Modify: `src/webparts/tss/composition/modules/admModule.tsx`
- Create: `test/features/intakeEmailExclusions/ui/IntakeEmailExclusionFormDialog.test.tsx`
- Create: `test/features/intakeEmailExclusions/ui/IntakeEmailExclusionManagementPanel.test.tsx`
- Modify: `test/features/supportOrganization/pages/AdmHubPage.test.ts`
- Create: `test/webparts/tss/composition/modules/admEmailExclusions.test.tsx`

**Interfaces:**
- Consumes: `IntakeEmailExclusionService` và ViewModel từ Task 2.
- Produces: panel React injectable và route/tab/sidebar `intake-email-exclusions`.

- [ ] **Step 1: Viết test đỏ cho form**

Test các trường `Loại đối chiếu`, nhãn động `Email`/`Tên miền`, `Ghi chú`, mặc định active, validation summary, cảnh báo không chặn khi email đã được domain bao phủ, giữ input sau save error, và loading disable `Lưu`/`Hủy bỏ`.

- [ ] **Step 2: Implement form dialog tối thiểu**

Form gọi `normalizeIntakeEmailExclusionDraft()` trước submit và chuyển lỗi policy thành message tại field plus summary. Dùng dialog/form controls đang có trong ADM; không tạo modal framework mới.

- [ ] **Step 3: Viết test đỏ cho panel responsive**

```typescript
it("uses the standard desktop table", async () => {
  const table = renderDesktopPanel().root.findByType(DataTable);
  expect(table.props).toMatchObject({ scrollMode: "page", showPagination: true, pageSize: 10 });
});

it("registers the mobile create action and renders cards", async () => {
  expect(registeredMobileActions[0]).toMatchObject({
    id: "adm:intake-email-exclusions:create", label: "Thêm quy tắc",
  });
  expect(rendered.root.findAllByProps({ "data-email-exclusion-card": true })).toHaveLength(1);
});
```

- [ ] **Step 4: Implement panel theo ADM reference**

Toolbar: search, type filter, status filter, desktop `Thêm quy tắc`. Desktop/tablet: `DataTable` với cột Loại, Giá trị, Ghi chú, Trạng thái, Cập nhật, Thao tác sticky right. Mobile: cards và `PaginationControls`. Dùng `PageState` cho loading/error/empty, `ConfirmDialog` cho bật/tắt, button riêng cho action và pill riêng cho trạng thái.

- [ ] **Step 5: Wire ADM bằng injection**

Mở rộng prop:

```typescript
export interface IAdmHubPageProps {
  runtime?: any;
  context?: WebPartContext;
  intakeEmailExclusionsPanel?: React.ReactNode;
}
```

Thêm ADM tab `{ key: "intake-email-exclusions", headerText: "Email không tiếp nhận", itemIcon: "Blocked2" }`, render panel khi selected, và thêm sidebar child cùng path. `admModule.tsx` tạo repository/service bằng `context` và inject panel; `AdmHubPage` không import feature mới.

- [ ] **Step 6: Chạy UI/navigation tests**

Run: `npm test -- --runInBand test/features/intakeEmailExclusions/ui/IntakeEmailExclusionFormDialog.test.tsx test/features/intakeEmailExclusions/ui/IntakeEmailExclusionManagementPanel.test.tsx test/features/supportOrganization/pages/AdmHubPage.test.ts test/webparts/tss/composition/modules/admEmailExclusions.test.tsx`

Expected: PASS cho toolbar/table, mobile cards/action, empty/error, form, confirm, query tab và sidebar item.

- [ ] **Step 7: Commit checkpoint khi được người dùng cho phép**

Suggested message: `feat(adm): add email exclusion management screen`

---

### Task 4: Gateway và tab khớp động trên Intake

**Files:**
- Create: `src/features/intakeRequest/contracts/IIntakeEmailExclusionGateway.ts`
- Modify: `src/features/intakeRequest/models/IIntakeRequest.ts`
- Modify: `src/features/intakeRequest/helpers/IntakeFilterHelper.ts`
- Modify: `src/features/intakeRequest/viewmodels/useIntakeList.ts`
- Modify: `src/features/intakeRequest/viewmodels/useIntakeVM.ts`
- Modify: `src/features/intakeRequest/components/IntakeFilter/IntakeFilter.tsx`
- Modify: `src/features/intakeRequest/pages/intakePage/IntakeRoutePage.tsx`
- Modify: `src/features/intakeRequest/pages/intakePage/IntakePage.tsx`
- Create: `src/webparts/tss/composition/intake/IntakeEmailExclusionGatewayAdapter.ts`
- Modify: `src/webparts/tss/composition/modules/platformModule.tsx`
- Modify: `test/features/intakeRequest/helpers/IntakeFilterHelper.test.ts`
- Modify: `test/features/intakeRequest/viewmodels/useIntakeList.test.ts`
- Modify: `test/features/intakeRequest/components/IntakeFilter.test.tsx`
- Create: `test/webparts/tss/composition/intake/IntakeEmailExclusionGatewayAdapter.test.ts`

**Interfaces:**
- Consumes: Task 2 `IntakeEmailExclusionService.matchCandidates()`.
- Produces: consumer-owned Intake port, `ExcludedSender` filter status, match map/count/error.

```typescript
export interface IIntakeEmailExclusionGateway {
  matchCandidates(candidates: readonly { id: number; senderEmail: string }[]): Promise<readonly {
    intakeId: number;
    ruleId: number;
    matchType: "Email" | "Domain";
    value: string;
    label: string;
  }[]>;
}
```

- [ ] **Step 1: Viết test đỏ cho filter `ExcludedSender`**

```typescript
it("shows only actionable matched intake ids", () => {
  const result = IntakeFilterHelper.filterList([
    intake({ id: 1, status: "New" }),
    intake({ id: 2, status: "Rejected" }),
    intake({ id: 3, status: "New" }),
  ], { status: "ExcludedSender", excludedIntakeIds: [1, 2] });
  expect(result.map((item) => item.id)).toEqual([1]);
});
```

- [ ] **Step 2: Implement filter contract**

Thêm `"ExcludedSender"` vào `IntakeRequestFilterStatus`, thêm `excludedIntakeIds?: readonly number[]` vào `IIntakeFilter`, và xử lý bằng `isActionableIntake(item)` plus `Set` ID.

- [ ] **Step 3: Viết test đỏ cho ViewModel load projection và lỗi riêng**

Test `loadData()` tải Intake/log như trước, gọi gateway với `id/senderEmail`, tạo `emailExclusionMatchesByIntakeId`, count chỉ actionable; khi gateway reject, `error` chung vẫn undefined, `emailExclusionError` có message và tab khác vẫn có dữ liệu. Thêm test hồi tố: cùng raw Intake, lần refresh sau khi gateway trả thêm match phải làm count/tab tăng; lần refresh sau khi rule ngừng áp dụng phải bỏ match mà không gọi Intake command repository.

- [ ] **Step 4: Implement state trong `useIntakeList`**

Thêm state:

```typescript
const [emailExclusionMatches, setEmailExclusionMatches] = React.useState<readonly IIntakeEmailExclusionMatch[]>([]);
const [emailExclusionError, setEmailExclusionError] = React.useState<string>();
```

Sau khi lấy `rawData`, gọi gateway với candidate projection. Tính `excludedSender` trong `statusCounts`, đưa matched IDs vào active filter, và expose `emailExclusionMatchByIntakeId`, `emailExclusionError`, `retryEmailExclusions`.

- [ ] **Step 5: Thêm tab và error state cục bộ**

Chèn `{ id: "ExcludedSender", label: \`Email không tiếp nhận (${statusCounts.excludedSender ?? 0})\` }` ngay trước `Rejected`. Khi tab này active và gateway lỗi, vùng list hiển thị retryable error; filter/tab/header và các tab khác vẫn hoạt động.

- [ ] **Step 6: Wire composition adapter**

`IntakeEmailExclusionGatewayAdapter` chỉ chuyển candidate/result giữa consumer port và service. `platformModule.tsx` tạo repository/service/adapter và truyền `emailExclusionGateway` vào `IntakeRoutePage`; feature Intake không import feature cấu hình.

- [ ] **Step 7: Chạy tests**

Run: `npm test -- --runInBand test/features/intakeRequest/helpers/IntakeFilterHelper.test.ts test/features/intakeRequest/viewmodels/useIntakeList.test.ts test/features/intakeRequest/components/IntakeFilter.test.tsx test/webparts/tss/composition/intake/IntakeEmailExclusionGatewayAdapter.test.ts test/webparts/tss/composition/platformModule.test.ts`

Expected: PASS; tab đúng thứ tự, count đúng, lỗi riêng và adapter đúng contract.

- [ ] **Step 8: Commit checkpoint khi được người dùng cho phép**

Suggested message: `feat(intake): add excluded sender review tab`

---

### Task 5: Chọn yêu cầu trên trang và hiển thị lý do khớp

**Files:**
- Create: `src/features/intakeRequest/components/IntakeBulkSelection/IntakeBulkSelectionBar.tsx`
- Create: `src/features/intakeRequest/components/IntakeBulkSelection/IntakeBulkSelectionBar.module.scss`
- Create: `src/features/intakeRequest/components/IntakeBulkSelection/IntakeBulkSelectionBar.module.scss.ts`
- Modify: `src/features/intakeRequest/components/IntakeList/IntakeList.tsx`
- Modify: `src/features/intakeRequest/components/IntakeList/IntakeTable.tsx`
- Modify: `src/features/intakeRequest/components/IntakeList/IntakeList.module.scss`
- Modify: `src/features/intakeRequest/components/IntakeList/IntakeList.module.scss.ts`
- Modify: `src/features/intakeRequest/pages/intakePage/IntakePage.tsx`
- Modify: `test/features/intakeRequest/components/IntakeTable.test.tsx`
- Create: `test/features/intakeRequest/components/IntakeBulkSelectionBar.test.tsx`
- Create: `test/features/intakeRequest/pages/IntakePageEmailExclusions.test.tsx`

**Interfaces:**
- Consumes: `emailExclusionMatchByIntakeId`, active status, page items từ Task 4.
- Produces: page-scoped `selectedIntakeIds`, selection bar, match explanation, open-bulk-dialog intent.

- [ ] **Step 1: Viết test đỏ cho card selectable và match label**

```typescript
expect(card.root.findByProps({ "aria-label": "Chọn yêu cầu INT-2026-001" })).toBeDefined();
expect(JSON.stringify(card.toJSON())).toContain("Khớp tên miền: miawifi.vn");
```

Checkbox và match label chỉ xuất hiện khi `selectionEnabled`; các tab Intake khác giữ card cũ.

- [ ] **Step 2: Implement props render-only**

Mở rộng `IntakeList`/`IntakeCardItem` với `selectionEnabled`, `selectedIds`, `matchByIntakeId`, `onToggleSelection`. Match label là metadata read-only; checkbox có visible focus và accessible name.

- [ ] **Step 3: Viết test đỏ cho page-scoped selection**

Test `Chọn tất cả trên trang` chỉ dùng `vm.paginatedRequests`; đổi page/filter/status hoặc refresh phải giao selection với ID còn visible/actionable và xóa ID không còn hợp lệ.

- [ ] **Step 4: Implement selection state ở `IntakePage`**

```typescript
const [selectedExcludedIds, setSelectedExcludedIds] = React.useState<ReadonlySet<number>>(new Set());
const excludedSelectionEnabled = vm.selectedStatus === "ExcludedSender" && !vm.emailExclusionError;
```

Selection bar hiển thị `Đã chọn n`, `Chọn tất cả trên trang`, `Bỏ chọn`, `Từ chối đã chọn (n)`. Nút từ chối disabled khi n = 0. Effect reconcile selection trên `paginatedRequests`, status và match map.

- [ ] **Step 5: Chạy component/page tests**

Run: `npm test -- --runInBand test/features/intakeRequest/components/IntakeTable.test.tsx test/features/intakeRequest/components/IntakeBulkSelectionBar.test.tsx test/features/intakeRequest/pages/IntakePageEmailExclusions.test.tsx`

Expected: PASS cho checkbox, match label, select page, clear/reconcile và keyboard labels.

- [ ] **Step 6: Commit checkpoint khi được người dùng cho phép**

Suggested message: `feat(intake): add page scoped exclusion selection`

---

### Task 6: Từ chối hàng loạt với partial success

**Files:**
- Modify: `src/features/intakeRequest/models/IIntakeRequest.ts`
- Modify: `src/features/intakeRequest/services/IntakeService.ts`
- Modify: `src/features/intakeRequest/viewmodels/useIntakeVM.ts`
- Create: `src/features/intakeRequest/components/IntakeBulkRejectDialog/IntakeBulkRejectDialog.tsx`
- Create: `src/features/intakeRequest/components/IntakeBulkRejectDialog/IntakeBulkRejectDialog.module.scss`
- Create: `src/features/intakeRequest/components/IntakeBulkRejectDialog/IntakeBulkRejectDialog.module.scss.ts`
- Modify: `src/features/intakeRequest/pages/intakePage/IntakePage.tsx`
- Modify: `test/features/intakeRequest/services/IntakeService.test.ts`
- Modify: `test/features/intakeRequest/viewmodels/useIntakeVM.test.ts`
- Create: `test/features/intakeRequest/components/IntakeBulkRejectDialog.test.tsx`
- Modify: `test/features/intakeRequest/pages/IntakePageEmailExclusions.test.tsx`

**Interfaces:**
- Consumes: selected IDs Task 5 và `rejectIntakeRequest()` hiện có.
- Produces: `rejectIntakeRequests()` result, confirmation dialog, toast tổng hợp và refresh.

```typescript
export interface IIntakeBulkRejectInput {
  readonly intakeIds: readonly number[];
  readonly reason: string;
}

export interface IIntakeBulkRejectFailure {
  readonly intakeId: number;
  readonly message: string;
}

export interface IIntakeBulkRejectResult {
  readonly requestedCount: number;
  readonly succeededIds: readonly number[];
  readonly failures: readonly IIntakeBulkRejectFailure[];
}
```

- [ ] **Step 1: Viết test đỏ cho command-time validation**

Thêm test `rejectIntakeRequest()` từ chối ghi nếu item vừa chuyển sang `Rejected`, `Duplicate`, `Routed` hoặc đã tạo ticket. Assert `commandRepo.updateIntake` không được gọi.

- [ ] **Step 2: Implement revalidation trong single reject**

Sau `getIntakeById`, gọi `isActionableIntake(intake)` trước resolve SharePoint ID/update. Giữ nguyên behavior Duplicate hiện có cho những luồng được phép; nếu nghiệp vụ Duplicate cần xử lý item ngoài actionable, chỉ áp guard cho `payload.type === "Reject"` và khóa bằng regression test.

- [ ] **Step 3: Viết test đỏ partial success**

```typescript
it("keeps successful rejects when another item is no longer actionable", async () => {
  queryRepo.getIntakeById
    .mockResolvedValueOnce(intake({ id: 1, status: "New" }))
    .mockResolvedValueOnce(intake({ id: 2, status: "Rejected" }));
  const result = await service.rejectIntakeRequests({
    intakeIds: [1, 2], reason: "Người gửi thuộc danh sách không tiếp nhận",
  });
  expect(result.succeededIds).toEqual([1]);
  expect(result.failures).toEqual([expect.objectContaining({ intakeId: 2 })]);
});
```

- [ ] **Step 4: Implement bulk service**

Deduplicate IDs, reject empty reason, gọi `rejectIntakeRequest({ type: "Reject", reason })` cho từng ID với lỗi được capture riêng, và trả result theo thứ tự input. Không dùng rollback toàn lô. Ngăn double-submit ở ViewModel/UI bằng `isBulkRejecting`.

- [ ] **Step 5: Implement confirmation dialog**

Dialog hiển thị số lượng, textarea reason mặc định `Người gửi thuộc danh sách không tiếp nhận`, validation reason rỗng, `Hủy bỏ`, `Từ chối đã chọn`, loading/disabled và focus return. Không expose chọn Duplicate trong dialog bulk.

- [ ] **Step 6: Nối ViewModel/Page và feedback**

`useIntakeVM.bulkRejectIntakes(input)` gọi service, await refresh, trả result. Page xóa selection cho `succeededIds`, giữ failures nếu vẫn visible, đóng dialog khi request hoàn tất, và toast:

```text
Đã từ chối 8/10 yêu cầu; 2 yêu cầu không còn hợp lệ.
```

Nếu tất cả lỗi, dùng error toast và giữ dialog/input để thử lại.

- [ ] **Step 7: Chạy service/ViewModel/UI tests**

Run: `npm test -- --runInBand test/features/intakeRequest/services/IntakeService.test.ts test/features/intakeRequest/viewmodels/useIntakeVM.test.ts test/features/intakeRequest/components/IntakeBulkRejectDialog.test.tsx test/features/intakeRequest/pages/IntakePageEmailExclusions.test.tsx`

Expected: PASS cho complete success, partial success, all failure, concurrent status change, default/editable reason, double-submit và selection cleanup.

- [ ] **Step 8: Commit checkpoint khi được người dùng cho phép**

Suggested message: `feat(intake): support bulk rejection for excluded senders`

---

### Task 7: Hồi quy, responsive và bàn giao schema

**Files:**
- Modify: `.docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json` chỉ bằng output inspector sau khi list đã provision
- Create: `.docs/manual-test/INT/2026-09-21-intake-email-exclusion-manual-test.md`
- Modify: `docs/superpowers/specs/2026-09-21-intake-email-exclusion-design.md` chỉ khi implementation phát hiện contract đã được người dùng duyệt cần phản ánh

**Interfaces:**
- Consumes: toàn bộ Tasks 1–6.
- Produces: bằng chứng schema, test tự động, checklist UI ba breakpoint và handoff.

- [ ] **Step 1: Chạy focused suite của feature mới**

Run: `npm test -- --runInBand test/features/intakeEmailExclusions test/features/intakeRequest/helpers/IntakeFilterHelper.test.ts test/features/intakeRequest/viewmodels/useIntakeList.test.ts test/features/intakeRequest/services/IntakeService.test.ts test/features/intakeRequest/components/IntakeFilter.test.tsx test/features/intakeRequest/components/IntakeTable.test.tsx test/features/intakeRequest/components/IntakeBulkSelectionBar.test.tsx test/features/intakeRequest/components/IntakeBulkRejectDialog.test.tsx test/features/intakeRequest/pages/IntakePageEmailExclusions.test.tsx`

Expected: PASS.

- [ ] **Step 2: Chạy composition/navigation regressions**

Run: `npm test -- --runInBand test/features/supportOrganization/pages/AdmHubPage.test.ts test/webparts/tss/composition/modules/admEmailExclusions.test.tsx test/webparts/tss/composition/intake/IntakeEmailExclusionGatewayAdapter.test.ts test/webparts/tss/composition/platformModule.test.ts test/webparts/tss/composition/useTssPageModules.test.ts test/webparts/tss/routing/appRoutes.test.ts`

Expected: PASS.

- [ ] **Step 3: Chạy typecheck và build**

Run: `npx tsc --noEmit`

Expected: exit 0.

Run: `npm run build`

Expected: build SPFx thành công; `EnvConfig.ts` được sinh từ env và chứa `ENV_TSS_INTAKE_EMAIL_EXCLUSIONS_LIST_TITLE`.

- [ ] **Step 4: Kiểm tra responsive thực tế**

Tạo checklist manual tại file đã nêu và kiểm tra `390×844`, `820×1180`, `1440×900`:

- ADM tab/menu active đúng, toolbar/card/table không overflow;
- create/edit validation, save loading, deactivate/activate confirmation;
- Intake tab đúng vị trí, count, match label, checkbox, select page;
- bulk dialog dùng bàn phím, focus return và báo partial failure;
- loading, empty, filtered-empty, rule error/retry và Intake main-load error;
- action button và status badge không bị nhầm hình thức.

- [ ] **Step 5: Xác minh schema production/staging**

Chạy audit helper trên từng site đích. Sau khi schema khớp, chạy inspector và thay snapshot full-schema bằng output thực tế. Kiểm tra list title, internal field, type, unique `NormalizedKey`, versioning và attachments. Không chỉnh JSON snapshot bằng tay để giả lập list chưa provision.

- [ ] **Step 6: Kiểm tra diff và thay đổi ngoài phạm vi**

Run: `git diff --check`

Expected: không có whitespace error.

Run: `git status --short`

Expected: chỉ có file thuộc feature/plan và các thay đổi người dùng đã có từ trước; không sửa lockfile, dependency, `.gitignore`, hoặc thay đổi ticket không liên quan.

- [ ] **Step 7: Commit cuối khi được người dùng cho phép**

Suggested message: `test(intake): verify email exclusion workflow`

---

## Execution Notes

- Trước mỗi task code/UI, đọc `coding-task-runner`, `check-rule`, và skill chuyên môn được task yêu cầu; áp dụng TDD đỏ–xanh–refactor.
- Nếu schema list chưa được provision, Tasks 2–7 vẫn có thể hoàn thành bằng repository mocks, nhưng production repository phải giữ gate rõ và không tuyên bố deploy-ready.
- Không thay đổi permission model theo feature này. `AdmHubPage` vẫn chịu access shell hiện có; không thêm action code mới.
- Mỗi task là một review gate độc lập. Khi chưa có quyền commit, giữ thay đổi trong worktree và dùng suggested message chỉ để bàn giao.
