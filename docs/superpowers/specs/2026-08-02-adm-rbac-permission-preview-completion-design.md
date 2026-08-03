# Thiết kế Hoàn thiện Xem trước Phân quyền RBAC

**Ngày:** 2026-08-02  
**Module:** ADM / Support Access  
**Trạng thái:** Đã duyệt qua brainstorming  
**Yêu cầu liên quan:** `ADM-FR-09`, `ADM-FL-05`, `ADM-BR-07`, `ADM-BR-08`

## 1. Bối cảnh

ADM đã có `PermissionPreviewPanel`, `PermissionPreviewViewModel`, `PermissionMatrixTable` và `AuthorizationService`. Giao diện hiện tại có thể hiển thị effective scope cho bốn action hard-code, nhưng chưa hoàn thành yêu cầu Preview quyền hiệu lực trong SRS:

- chưa kiểm tra người xem có `adm.permission.view`;
- chưa tự phân giải Support Team của tài khoản mục tiêu;
- chưa thể phân giải M365 Group do tenant chưa cấp quyền Microsoft Graph;
- chưa lấy toàn bộ action từ danh mục SharePoint;
- chỉ hiển thị số nguồn gán, chưa hiển thị assignment thật;
- nút lịch sử đang dùng `MockAuditRepository` và item ID cố định;
- chưa có entity provider cho Ticket, Project hoặc Customer;
- ViewModel gọi Authorization Service tuần tự theo từng action, dẫn tới nhiều lượt đọc SharePoint lặp lại.

Tài liệu này thiết kế một use case Preview độc lập, tuân theo luồng `Component → ViewModel → Service → Repository`, không sửa implementation của các feature Ticket, Project hoặc Customer đang được phát triển bởi các nhóm khác.

## 2. Mục tiêu

1. Hoàn thiện Preview cho nguồn quyền User trực tiếp và SupportTeam từ SharePoint live.
2. Kiểm tra `adm.permission.view` tại service boundary trước khi tra cứu tài khoản mục tiêu.
3. Lấy toàn bộ Permission Action, Permission Set, action mapping và Assignment từ repository theo batch.
4. Hiển thị effective scope, nguồn assignment thật và lỗi cấu hình cho từng action.
5. Không kết luận sai khi M365 Group chưa thể đánh giá.
6. Định nghĩa public contract để Ticket, Project và Customer có thể tích hợp entity preview sau này mà không tạo phụ thuộc trực tiếp giữa feature.
7. Loại bỏ truy vấn SharePoint theo từng action và loại bỏ audit mock khỏi ma trận.
8. Đảm bảo responsive, accessibility và trạng thái lỗi ở mobile, tablet, desktop.

## 3. Phạm vi

### 3.1. Trong phạm vi

- `PermissionPreviewService` là use-case service riêng.
- User directory provider đọc `TSS_Employees`.
- SupportTeam membership provider đọc membership và team active từ SharePoint.
- M365 provider contract và implementation unavailable.
- Permission catalog, permission set mappings, assignments và M365 impact metadata.
- Viewer permission gate `adm.permission.view`.
- Ma trận effective permission và source explanation thật.
- Public entity-provider contract và fake provider cho unit test.
- UI responsive và typed error states.
- Unit, repository, component và manual responsive tests.

### 3.2. Ngoài phạm vi

- Microsoft Graph, `User.Read.All` hoặc thay đổi `package-solution.json`.
- Adapter thật cho Ticket, Project hoặc Customer.
- Thay đổi model, repository, service hoặc UI nội bộ của ba feature trên.
- Migration dữ liệu Ticket/Project/Customer.
- Thay đổi enforcement ở các workflow nghiệp vụ ngoài ADM Preview.
- Tạo audit log mới hoặc dùng Audit History thay cho source explanation.

## 4. Quyết định kiến trúc

Chọn phương án tạo `PermissionPreviewService` riêng trong `supportAccess`.

```text
PermissionPreviewPanel
        ↓
PermissionPreviewViewModel
        ↓
PermissionPreviewService
   ├─ PrincipalContextResolver
   │   ├─ ITssUserDirectoryProvider
   │   ├─ ISupportTeamMembershipProvider
   │   └─ IM365GroupMembershipProvider
   ├─ IPermissionActionRepository
   ├─ IPermissionSetRepository
   ├─ IPermissionAssignmentRepository
   ├─ EffectivePermissionEvaluator
   ├─ DataScopeEvaluator
   ├─ AuthorizationPolicy
   └─ IPermissionPreviewEntityProvider[]
```

### 4.1. Ownership

- `supportAccess` sở hữu Preview contracts, ViewModel, Service, evaluator integration và UI.
- `supportOrganization` được phép cung cấp SupportTeam membership qua public provider contract hiện có hoặc một adapter hẹp.
- Ticket, Project và Customer không bị import vào `supportAccess`.
- Adapter entity tương lai nằm trong feature sở hữu entity và được inject tại composition root.
- Không chuyển RBAC lên `src/core` trong thay đổi này.

### 4.2. Ranh giới layer

- Component chỉ render và phát sự kiện.
- ViewModel chỉ quản lý input, loading, error và result state.
- Service kiểm tra quyền, điều phối provider/repository và tạo preview result.
- Repository/provider chịu trách nhiệm SharePoint query, `$select`, `$expand`, paging và mapping.
- `EffectivePermissionEvaluator` nhận catalog/assignments đã tải và thực hiện matching theo action mà không I/O. `AuthorizationService` và `PermissionPreviewService` cùng tái sử dụng evaluator này để không sao chép logic RBAC.
- `DataScopeEvaluator` và `AuthorizationPolicy` tiếp tục là logic thuần, không I/O.

## 5. Contracts

Các tên dưới đây mô tả trách nhiệm; implementation plan có thể điều chỉnh tên file nhưng không được trộn ranh giới.

```ts
export interface ITssUserDirectoryProvider {
  getByEmail(email: string): Promise<PreviewUser | null>;
}

export interface ISupportTeamMembershipProvider {
  getActiveTeamKeysByUserEmail(email: string): Promise<string[]>;
}

export interface IM365GroupMembershipProvider {
  getTransitiveGroupIds(email: string): Promise<M365MembershipResolution>;
}

export type M365MembershipResolution =
  | { status: 'available'; groupIds: string[] }
  | { status: 'unavailable'; reason: 'tenant-permission-not-configured' };

export interface IPermissionPreviewEntityProvider {
  readonly entityType: 'Ticket' | 'Project' | 'Customer';
  search(query: string): Promise<PermissionPreviewEntityOption[]>;
  getSnapshot(id: string): Promise<IDataScopeResourceSnapshot>;
}
```

Implementation hiện tại của M365 là `UnavailableM365GroupMembershipProvider`. Provider này không gọi network, không fallback mock và luôn trả lý do `tenant-permission-not-configured`.

Entity-provider registry hiện rỗng ở production. Unit test dùng fake provider để chứng minh contract và evaluation flow hoạt động mà không đụng code của các feature khác.

## 6. Result model

```ts
export interface PermissionPreviewResult {
  targetUser: PreviewUser;
  principals: ResolvedPrincipal[];
  rows: PermissionPreviewRow[];
  coverage: PermissionPreviewCoverage;
  issues: PermissionPreviewIssue[];
  evaluatedAt: string;
}

export interface PermissionPreviewCoverage {
  user: 'complete';
  supportTeam: 'complete';
  m365Group: 'complete' | 'unavailable';
  entity: 'available' | 'not-integrated';
}

export interface PermissionPreviewRow {
  actionCode: string;
  actionTitle: string;
  category: string;
  status: 'granted' | 'denied' | 'indeterminate';
  effectiveScope: EffectiveDataScopeExpression;
  sources: PermissionGrantSource[];
  issues: DataScopeEvaluationIssue[];
  entityDecision: 'allowed' | 'denied' | 'indeterminate' | 'not-evaluated';
}
```

`PreviewUser` chứa UPN chuẩn hóa, tên hiển thị và trạng thái TSS. Tên hiển thị ưu tiên snapshot `TSS_Employees.FullName`, vốn phải được đồng bộ từ `LST_Employees.Title`; không ưu tiên `Account.Title` không dấu trước nguồn HRM.

## 7. Data flow

Khi người dùng bấm **Kiểm tra**:

1. Normalize UPN bằng `trim().toLowerCase()` và validate định dạng/độ dài.
2. Lấy email người đang xem từ SPFx context, không nhận từ form hoặc query string.
3. Resolve User và SupportTeam principals của viewer.
4. Tải Permission Sets/action mappings, viewer assignments và SystemAdmin/bootstrap metadata theo batch.
5. Dùng `EffectivePermissionEvaluator` đánh giá `adm.permission.view`.
   - User/SupportTeam grant hợp lệ cho phép tiếp tục.
   - M365 unavailable không được dùng để bypass permission gate.
   - `ADM_SYS_ADMIN` và bootstrap policy hiện có vẫn áp dụng theo contract đã duyệt.
6. Tra `TSS_Employees` theo email mục tiêu.
   - Không tồn tại: trả typed `USER_NOT_FOUND`, không dựng ma trận rỗng.
   - Inactive: vẫn cho preview để admin điều tra assignment còn sót, nhưng hiển thị cảnh báo rõ.
7. Lấy SupportTeam active của tài khoản mục tiêu.
8. Gọi M365 provider và nhận trạng thái unavailable.
9. Tạo principal set gồm User và SupportTeam.
10. Tải Permission Actions, target assignments và active M365Group impact metadata theo batch; tái sử dụng Permission Sets/action mappings đã tải ở bước gate.
11. Với mỗi action trong catalog, dùng `EffectivePermissionEvaluator`:
    - tìm Permission Set chứa action;
    - tìm assignment active theo principal;
    - validate `DataScopeJson`;
    - bỏ scope lỗi theo fail-closed và giữ issue;
    - union các scope hợp lệ;
    - giữ đầy đủ source assignment.
12. Nếu entity provider được inject và người dùng đã chọn entity, lấy snapshot rồi gọi `AuthorizationPolicy`.
13. Trả một `PermissionPreviewResult` duy nhất cho ViewModel.

## 8. Quy tắc kết luận khi M365 chưa khả dụng

Không được coi danh sách M365 Group rỗng là kết quả thành công.

- Nếu User hoặc SupportTeam có grant hợp lệ, row là `granted`. M365 không thể thu hồi grant vì mô hình hiện tại hợp quyền theo OR và không có explicit deny.
- Nếu không có grant User/SupportTeam và có active M365 assignment chứa action đó, row là `indeterminate`.
- Nếu không có grant User/SupportTeam và không có active M365 assignment ảnh hưởng tới action, row là `denied`.
- Khi chưa có entity provider, `entityDecision` luôn là `not-evaluated` dù row đã xác định effective scope.
- Khi entity provider có mặt trong tương lai:
  - grant đã biết và entity thuộc scope → `allowed`;
  - grant đã biết nhưng entity ngoài mọi scope, đồng thời M365 có thể ảnh hưởng → `indeterminate`;
  - mọi nguồn hoàn chỉnh và entity ngoài scope → `denied`.

Để thực hiện quy tắc trên mà không phân giải membership, repository tải metadata của active `M365Group` assignments cùng Permission Set code. Metadata chỉ dùng để xác định action nào có thể bị ảnh hưởng; không được coi là nguồn quyền của target user.

## 9. SharePoint data access

### 9.1. User và SupportTeam

- `TSS_Employees`: query theo normalized Email, đọc các field cần thiết cho identity/status/display.
- `TSS_TeamMembers`: đọc `EmployeeId` và `TeamId` bằng thuộc tính con trong `$select`, đồng thời khai báo `$expand`.
- `TSS_SupportTeams`: chỉ nhận team active.
- Không gọi `ensureUser` trong read flow.
- Internal field names phải được xác minh từ schema snapshot trước khi implementation.

### 9.2. RBAC snapshot

Service chạy hai đợt đọc do security gate phải hoàn thành trước khi truy vấn target user.

Đợt 1 — viewer gate:

```text
Permission Sets + Permission Set Action mappings
Active Assignments theo viewer User/SupportTeam principal keys
SystemAdmin/bootstrap metadata
```

Đợt 2 — chỉ chạy sau khi gate pass:

```text
Permission Actions
Active Assignments theo target User/SupportTeam principal keys
Active M365Group assignment impact metadata
```

Các truy vấn độc lập trong mỗi đợt được chạy bằng `Promise.all`. Permission Sets/action mappings của đợt 1 được tái sử dụng để tính toàn bộ target matrix; không tải lần hai.

Repository assignment phải lọc server-side:

- dùng chuỗi điều kiện `or` cho principal keys;
- kết hợp `IsActive eq 1`;
- escape dấu nháy đơn trong mọi text filter;
- không dùng toán tử `ne`;
- giữ `$top < 5000` và theo `nextLink`;
- chỉ `$select` field cần thiết;
- không tải toàn bộ assignment list rồi lọc trong client.

Không có repository I/O bên trong vòng lặp action.

## 10. Permission gate và rollout

`adm.permission.view` là action bắt buộc nhưng chưa tồn tại trong constants/source hiện tại. Rollout phải theo thứ tự:

1. Tạo hoặc xác minh action `adm.permission.view` trong `TSS_PermissionActions`.
2. Gắn action này vào `ADM_SYS_ADMIN` và các Permission Set dành cho Điều phối HTKT được phép preview.
3. Xác minh bootstrap admin vẫn truy cập được khi hệ thống chưa có SystemAdmin assignment.
4. Chỉ sau đó triển khai UI/service gate.

Gate phải nằm trong `PermissionPreviewService`. Ẩn nút ở UI chỉ là UX bổ sung, không phải security boundary.

## 11. UI design

### 11.1. Tra cứu

- Header: `Xem trước Phân quyền RBAC`.
- Trường `Email người dùng` có visible label, email input semantics và validate khi blur.
- Gợi ý từ `TSS_Employees`; không cho phép kết quả gợi ý thay thế validation server-side.
- Nút `Kiểm tra` là solid primary action, cao tối thiểu 44px, có loading feedback.
- Giữ nguyên input khi lỗi tạm thời.

### 11.2. Coverage và principal summary

Sau khi tải, MessageBar hiển thị:

> Đã đánh giá quyền trực tiếp và quyền qua Nhóm Hỗ trợ. Quyền qua Nhóm M365 chưa khả dụng.

Email, tên nhân sự và SupportTeam được hiển thị dưới dạng metadata. Team/status dùng pill badge pastel; action button không được dùng style giống status badge.

### 11.3. Permission matrix

Các cột desktop:

- Mã hành động;
- Kết quả;
- Phạm vi hiệu lực;
- Số nguồn gán;
- Số lỗi cấu hình;
- Thao tác `Xem nguồn`.

Kết quả dùng chữ và icon, không chỉ dùng màu:

- `Có quyền`;
- `Không có quyền`;
- `Chưa xác định đầy đủ`.

`Xem nguồn` là outline action button rõ affordance. Nút mở drawer chứa assignment thật: loại principal, principal key, Permission Set, granted scope, keys và assignment ID. Không gọi Audit History.

### 11.4. Entity area

- Nếu provider registry rỗng, chỉ hiển thị thông tin `Chưa tích hợp dữ liệu nghiệp vụ`.
- Không render dropdown disabled.
- Khi provider được inject sau này, entity type và entity search được progressive-disclose.

### 11.5. Responsive

- Mobile `<= 768px`: action cards, source detail mở bottom sheet cao khoảng 85vh.
- Tablet `769–1024px`: bảng rút gọn, source detail mở drawer khoảng 50% viewport.
- Desktop `>= 1025px`: bảng đầy đủ, drawer bên phải.
- Không để table phá viewport; mobile ưu tiên card thay vì horizontal scroll.
- Focus chuyển vào drawer khi mở và quay về action button khi đóng.
- Vùng kết quả dùng `aria-live="polite"`.
- Body text không nhỏ hơn 12px, các target tương tác chính đạt tối thiểu 44×44px.

## 12. Error handling

Service trả typed errors/issues; ViewModel không parse message kỹ thuật từ SharePoint.

| Trường hợp | Hành vi |
| --- | --- |
| Email sai định dạng | Inline error cạnh input; không gọi service |
| Viewer thiếu quyền | `ACCESS_DENIED`; không query target user |
| User không tồn tại | MessageBar lỗi; không dựng ma trận rỗng |
| User inactive | Cảnh báo và tiếp tục preview |
| SharePoint lỗi lần đầu | MessageBar lỗi và nút `Thử lại` |
| Refresh cùng user thất bại | Giữ kết quả gần nhất, gắn `Dữ liệu cũ` và thời điểm tải |
| Tra user mới | Ẩn kết quả user cũ trong lúc tải để tránh nhầm identity |
| DataScopeJson lỗi | Bỏ assignment, hiển thị issue tại action/source detail |
| M365 unavailable | Coverage warning; không fallback mock |
| Entity provider trống | `entityDecision = not-evaluated` |

Không log token, raw SharePoint response, toàn bộ assignment payload hoặc dữ liệu nhạy cảm. Log kỹ thuật chỉ chứa operation, error code, correlation ID nếu có và target email đã được xử lý theo quy tắc logging của hệ thống.

## 13. Testing strategy

### 13.1. Unit tests

- Viewer có/không có `adm.permission.view`.
- SystemAdmin và bootstrap behavior không bị regression.
- User assignment trực tiếp.
- SupportTeam inheritance.
- Union nhiều assignment/scope.
- Assignment inactive bị bỏ qua.
- Scope JSON lỗi bị bỏ qua và tạo issue.
- M365 unavailable với ba trường hợp `granted`, `indeterminate`, `denied`.
- User không tồn tại và user inactive.
- Empty action catalog.
- Entity registry rỗng và fake provider.
- Repository call counts chứng minh không I/O theo từng action.

### 13.2. Repository tests

- Đúng `$select`/`$expand` cho Lookup và User fields.
- Principal filter escape đúng.
- Active filters không dùng `ne`.
- Pagination theo `nextLink`.
- Không gọi `ensureUser` trong read flow.
- M365 impact metadata không bị coi là target grant.

### 13.3. Component tests

- Inline email validation.
- Loading và disable action.
- Coverage warning M365.
- Ba trạng thái `Có quyền`, `Không có quyền`, `Chưa xác định đầy đủ`.
- Source drawer hiển thị assignment thật.
- Error/retry và stale-result banner.
- Không còn `MockAuditRepository` trong Permission Matrix.
- Không render entity picker khi provider registry rỗng.
- Keyboard focus và accessible labels.

### 13.4. Responsive checkpoints

- Mobile khoảng 375px.
- Tablet khoảng 900px.
- Desktop khoảng 1440px.

Mỗi checkpoint xác minh layout, không overflow, source detail presentation, touch target, focus và contrast.

### 13.5. Verification commands

```text
npx jest test/features/supportAccess/services/PermissionPreviewService.test.ts test/features/supportAccess/ui/PermissionPreviewViewModel.test.ts --runInBand
npx jest test/features/supportAccess --runInBand
npx tsc --noEmit
npx gulp bundle --ship
```

Không kết luận SharePoint live đã nghiệm thu chỉ từ mock tests. Manual live acceptance phải kiểm tra direct User grant, SupportTeam inheritance, invalid scope, inactive user, unknown user và viewer không có quyền.

## 14. Tiêu chí hoàn thành

- Preview lấy action catalog động, không hard-code bốn action.
- Viewer gate được enforce trong Service.
- User và SupportTeam principals được resolve từ SharePoint live.
- Không có Graph request hoặc Graph permission change.
- M365 limitation được biểu diễn bằng coverage và `indeterminate`, không biến thành false deny.
- Ma trận hiển thị assignment sources thật; không dùng mock audit.
- Không có repository calls theo từng action.
- Không sửa implementation của Ticket, Project hoặc Customer.
- Entity provider public contract và fake tests tồn tại; production registry có thể rỗng.
- Focused tests, toàn bộ supportAccess tests, TypeScript và ship bundle đều pass bằng fresh output.
- Có layout evidence ở cả ba breakpoint.

## 15. Rủi ro và biện pháp

| Rủi ro | Biện pháp |
| --- | --- |
| Chưa seed `adm.permission.view` gây lock-out | Rollout action/mapping trước khi bật gate; giữ SystemAdmin/bootstrap policy |
| M365 assignment cũ làm kết quả thiếu | Query impact metadata và dùng `indeterminate` |
| Query principal dài | Chunk filter ở repository, merge và deduplicate theo assignment ID |
| SupportTeam membership schema khác giả định | Xác minh internal field names trước implementation |
| Conflict với feature khác | Chỉ tạo public contracts; adapter thật do owner feature triển khai sau |
| Hiển thị kết quả cũ cho user mới | Ẩn result khi target thay đổi; stale banner chỉ áp dụng refresh cùng target |
| Scope lỗi vô tình cấp quyền | Fail-closed, bỏ assignment lỗi và hiển thị issue |

## 16. Tài liệu tham chiếu

- [SRS hợp nhất — ADM-FR-09 và ADM-FL-05](../../../.docs/documents/tss-srs-v2-ai-context.md)
- [Kiến trúc feature CTIN-TSS](../../../.docs/knowledge/architecture/feature-code-architecture.md)
- [Permission Preview hiện tại](../../../src/features/supportAccess/ui/components/PermissionPreviewPanel.tsx)
- [Permission Matrix hiện tại](../../../src/features/supportAccess/ui/components/PermissionMatrixTable.tsx)
- [Authorization Service hiện tại](../../../src/features/supportAccess/services/AuthorizationService.ts)
- [Microsoft Graph transitive membership — để triển khai trong phase tương lai](https://learn.microsoft.com/en-us/graph/api/user-list-transitivememberof?view=graph-rest-1.0)

## 17. Trạng thái triển khai ngày 2026-08-02

- Đã triển khai preview quyền trực tiếp theo User và SupportTeam, viewer gate tại service, source drawer và warning M365 không khả dụng.
- M365 Group live vẫn được hoãn đến khi có tenant consent/quyền Microsoft Graph phù hợp; implementation hiện tại không phát sinh Graph request.
- Ticket, Project và Customer chưa có entity-provider adapter trong production; registry mặc định rỗng theo phạm vi đã duyệt.
