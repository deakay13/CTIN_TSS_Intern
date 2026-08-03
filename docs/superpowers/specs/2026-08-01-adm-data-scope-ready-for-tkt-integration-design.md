# ADM Data Scope — Ready for TKT Integration Design

**Date:** 2026-08-01  
**Module:** ADM (`supportAccess`, ADM composition UI)  
**Status:** Approved  
**Decision:** ADM-only; hoãn toàn bộ thay đổi trong `src/features/tickets/**` và `test/features/tickets/**`  
**Related SRS:** [Data Scope](../../../.docs/documents/tss-srs-v2-ai-context.md#43-data-scope), [ADM-FR-08](../../../.docs/documents/tss-srs-v2-ai-context.md#module-adm)

## 1. Mục tiêu

Hoàn thiện phía ADM của Data Scope để hỗ trợ đúng tám phạm vi `All`, `Region`, `Team`, `Project`, `Customer`, `Own`, `Assigned` và `Participating`, đồng thời cung cấp contract rõ ràng cho nhánh TKT tích hợp sau này.

Kết quả của phase này được gọi là **ADM Data Scope engine complete, pending TKT integration**. Phase này không được mô tả hoặc nghiệm thu là `ADM-FR-08 end-to-end complete`, vì query và action production của Ticket chưa được đấu nối.

Spec này sửa các giả định không còn đúng trong các tài liệu Phase 4/Team Data Scope trước đây, đặc biệt:

- `Assigned` chỉ có nghĩa người dùng là Primary Assignee; không bao gồm Ticket được giao cho Support Team của người dùng.
- `Team` là một keyed scope độc lập.
- `Participating` phải bao phủ assignee, collaborator hoặc người có Worklog tham gia; ADM chỉ định nghĩa contract, TKT sẽ chịu trách nhiệm tổng hợp dữ liệu thật.
- Chuỗi OData production không được sinh từ các internal field name phỏng đoán trong ADM.

## 2. Ranh giới an toàn

### 2.1. Được phép thay đổi

- `src/features/supportAccess/**`
- Các file ADM composition/UI hiện đang nằm trong `src/features/supportOrganization/**`, chỉ khi cần truyền assignment hoặc principal context cho màn hình ADM
- `test/features/supportAccess/**`
- Test UI ADM liên quan trực tiếp, nhưng không đặt dưới `test/features/tickets/**`
- Tài liệu thiết kế và implementation plan dưới `docs/superpowers/**`

### 2.2. Không được thay đổi trong phase này

- `src/features/tickets/**`
- `test/features/tickets/**`
- Ticket SharePoint schema, Ticket repository, Ticket workflow hoặc Ticket UI
- TKT environment variables
- Production OData query của danh sách Ticket
- SLA, Intake, notification, Dynamic Form hoặc các workflow TKT khác

Nếu một acceptance criterion cần sửa các đường dẫn bị cấm ở trên, criterion đó phải được ghi vào mục Deferred TKT Integration, không được mở rộng scope âm thầm.

## 3. Contract Data Scope chuẩn

### 3.1. Tập giá trị

ADM Data Scope sử dụng đúng tám giá trị:

```typescript
export const DATA_SCOPE_TYPES = {
  ALL: "All",
  REGION: "Region",
  TEAM: "Team",
  PROJECT: "Project",
  CUSTOMER: "Customer",
  OWN: "Own",
  ASSIGNED: "Assigned",
  PARTICIPATING: "Participating",
} as const;
```

`Technology`, `SLA`, `Severity` và `Default` thuộc routing scope hoặc các contract khác; chúng không thuộc tập Data Scope của `ADM-FR-08`. Không dùng chung một `ScopeType` cho routing và authorization.

### 3.2. JSON lưu trong assignment

Keyed scope:

```json
{
  "scopeType": "Team",
  "keys": ["TEAM_NORTH_L1"]
}
```

Dynamic scope hoặc All:

```json
{
  "scopeType": "Assigned"
}
```

Quy tắc validation:

- `scopeType` bắt buộc và phải thuộc tám giá trị chuẩn.
- `Region`, `Team`, `Project`, `Customer` bắt buộc có `keys` là mảng chuỗi không rỗng sau khi trim và loại trùng.
- `All`, `Own`, `Assigned`, `Participating` không cần `keys`; nếu có `keys` thì chặn lưu để tránh cấu hình mơ hồ.
- Không chấp nhận legacy shape `{"all":true}` hoặc `{"keyedScopes":{...}}` ở luồng create/update mới.
- Assignment cũ có JSON lỗi hoặc legacy shape được bỏ qua theo fail-closed và phải xuất diagnostic; không tự động migrate trong phase này.

### 3.3. Effective expression và diagnostic

Evaluator hợp các assignment hợp lệ theo OR/union:

```typescript
interface EffectiveDataScopeExpression {
  isSystemAdmin: boolean;
  all: boolean;
  keyedScopes: {
    Region?: string[];
    Team?: string[];
    Project?: string[];
    Customer?: string[];
  };
  dynamicScopes: Array<"Own" | "Assigned" | "Participating">;
  sources: PermissionGrantSource[];
  issues: DataScopeEvaluationIssue[];
}
```

`issues` chứa assignment ID, error code và thông báo an toàn cho các JSON bị bỏ qua. Không được thêm assignment lỗi vào `sources`, vì `sources` chỉ giải thích quyền thực sự có hiệu lực.

## 4. Semantics của tám scope

| Scope | Điều kiện ADM chuẩn |
| --- | --- |
| `All` | Cho phép mọi resource thuộc action tương ứng. |
| `Region` | `resource.regionKey` khớp một key được cấp. |
| `Team` | `resource.assignedTeamKey` khớp một Support Team key được cấp. |
| `Project` | `resource.projectKey` khớp một key được cấp. |
| `Customer` | `resource.customerKey` khớp một key được cấp. |
| `Own` | `resource.createdByEmail` hoặc owner đã được action định nghĩa khớp người dùng. Trong preview ADM sử dụng `createdByEmail`. |
| `Assigned` | Chỉ `resource.primaryAssigneeEmail` khớp người dùng. Không kiểm tra membership của Team. |
| `Participating` | Người dùng xuất hiện trong `resource.participantEmails`; TKT adapter sau này phải tổng hợp primary assignee, collaborators và Worklog actors. |

So sánh email và key dùng chuẩn hóa trim + lowercase. Không sử dụng contains hoặc substring cho identity/key.

## 5. Kiến trúc ADM-only

```text
Permission assignments
        │
        ▼
DataScopeConfigValidator ── invalid ──► diagnostic + deny
        │ valid
        ▼
DataScopeEvaluator
        │
        ▼
EffectiveDataScopeExpression
        │
        ├──► AuthorizationPolicy.isResourceAllowed(...)
        │
        └──► ADM Preview (mock resource snapshots only)

TKT production integration: deferred to TKT-owned branch
```

### 5.1. Validator

`GranularAccessPolicy.validateDataScopeJson` được thay bằng hoặc ủy quyền cho validator typed, trả về config đã normalize thay vì chỉ boolean. UI, ViewModel và evaluator dùng cùng validator để tránh ba contract khác nhau.

### 5.2. Evaluator

`DataScopeEvaluator`:

- bỏ qua assignment inactive;
- validate trước khi evaluate;
- union/deduplicate key không phân biệt hoa thường nhưng giữ giá trị normalized ổn định;
- short-circuit quyền bằng `all: true` nhưng vẫn giữ `sources` hợp lệ để giải trình;
- trả diagnostic cho assignment lỗi thay vì im lặng.

### 5.3. Authorization policy

Policy sử dụng contract snapshot thuộc `supportAccess`, không import model hoặc repository của TKT:

```typescript
interface IDataScopeResourceSnapshot {
  id: string | number;
  regionKey?: string;
  assignedTeamKey?: string;
  projectKey?: string;
  customerKey?: string;
  createdByEmail?: string;
  primaryAssigneeEmail?: string;
  participantEmails?: string[];
}
```

Policy xử lý đủ tám scope và deny khi không có scope khớp. `Assigned` và `Team` là hai nhánh độc lập.

### 5.4. Principal context

`AuthorizationService` không tự truy vấn repository của feature `supportOrganization`. Caller truyền principal context đã được resolve:

```typescript
interface IAuthorizationPrincipalContext {
  userEmail: string;
  m365GroupIds: string[];
  supportTeamKeys: string[];
  isSiteAdminFallback?: boolean;
}
```

Phase ADM sử dụng context này cho preview và unit test. Nhánh TKT sau này chịu trách nhiệm cung cấp group/team membership production. Cách này giữ `supportAccess` không phụ thuộc trực tiếp vào repository của feature khác.

### 5.5. Query boundary

ADM không tiếp tục coi chuỗi từ `TicketDataScopeFilterEngine.buildODataFilter` là production OData. Các field `AssignedTeamCode`, `ProjectKey`, `CustomerKey` hoặc `AssignedTo/EMail` chưa được TKT xác minh nên không được hardcode như contract production.

Trong phase này:

- matcher in-memory phục vụ policy và ADM preview;
- preview hiển thị **biểu thức lọc logic mô phỏng**, không ghi là query production;
- contract bàn giao cho TKT mô tả effective expression và resource fields cần map;
- OData serializer production được hoãn cho TKT repository vì TKT sở hữu internal field name, lookup/person expansion và cách tổng hợp participation.

## 6. UI ADM

### 6.1. Preset chuẩn

Màn hình tạo assignment hiển thị đủ tám preset:

| Scope | Nhãn UI |
| --- | --- |
| `All` | Toàn hệ thống |
| `Region` | Theo khu vực |
| `Team` | Theo Đội HTKT |
| `Project` | Theo dự án |
| `Customer` | Theo khách hàng |
| `Own` | Ticket do tôi tạo |
| `Assigned` | Ticket được giao cho tôi |
| `Participating` | Ticket tôi tham gia |

Không dùng nhãn “Ticket cho Team” cho `Assigned`. Các preset là action control nên dùng affordance nút rõ ràng theo project rule; không trình bày giống status badge.

### 6.2. Validation và single source of truth

- Preset metadata và dropdown options lấy từ một typed constant dùng chung trong `supportAccess` UI.
- JSON editor vẫn cho phép người quản trị nhập trực tiếp nhưng phải chạy typed validator trước khi save.
- `PermissionAssignmentViewModel` dùng `{"scopeType":"All"}` làm default duy nhất.
- `DataScopeFormDialog` phải dùng cùng options/validator. Component hiện chưa được mount sẽ không bị xóa trong phase này; việc xóa dead code cần một phê duyệt riêng.

### 6.3. Preview

- Preview nhận assignment thật đã load trong ADM thay vì một `DataScopeManagerViewModel` có `assignments = []` độc lập.
- Resource trong preview tiếp tục là fixture/mock và phải được ghi nhãn rõ.
- Diagnostic của assignment lỗi được hiển thị bằng MessageBar; không thay đổi dữ liệu.
- Preview không tuyên bố phản ánh SharePoint Ticket production cho đến khi TKT integration hoàn tất.

### 6.4. Responsive

UI thay đổi phải có checkpoint hoặc component test cho:

- mobile `<= 768px`: preset và footer stack khi không đủ chiều rộng;
- tablet `769px–1024px`: preset wrap, JSON editor không tràn ngang;
- desktop `>= 1025px`: bố cục đầy đủ, focus/hover rõ ràng.

## 7. Error handling và security

- Không có assignment/action phù hợp: deny.
- JSON invalid/unknown scope/missing keys: ignore assignment, ghi diagnostic, deny nếu không còn grant hợp lệ.
- Không fallback từ lỗi repository sang `All`.
- Không log toàn bộ principal payload hoặc dữ liệu nhạy cảm; diagnostic chỉ cần assignment ID và mã lỗi.
- Không nối key/email vào production OData tại ADM boundary.
- Site Admin bootstrap chỉ hoạt động theo quy tắc anti-lockout hiện có; không biến mọi Site Admin thành bypass khi hệ thống đã có active System Admin.

## 8. Verification trong phase ADM

### 8.1. Unit tests bắt buộc

- Validator: tám scope hợp lệ; unknown scope; legacy shape; keyed scope thiếu/empty keys; dynamic scope có keys; trim/deduplicate.
- Evaluator: inactive assignment; invalid assignment diagnostic; `All`; union nhiều Region/Team/Project/Customer; union dynamic scopes.
- Authorization policy: một test allow và một test deny cho từng scope.
- Regression: `Assigned` không được allow chỉ vì user thuộc assigned Team.
- `Participating` allow khi email nằm trong `participantEmails`; deny khi không có.
- Principal context: User, M365 Group và Support Team đều được đưa vào assignment lookup.
- UI/ViewModel: đủ tám preset, JSON chuẩn, thiếu `Participating` phải làm test fail.

### 8.2. Verification commands

- Focused Jest cho `test/features/supportAccess`.
- `npx tsc --noEmit`.
- Full Jest khi focused tests và typecheck đã xanh.
- Layout checkpoint mobile/tablet/desktop cho UI ADM thay đổi.

Không dùng test TKT để chứng minh phase ADM hoàn tất.

## 9. Acceptance criteria — ADM ready for integration

Phase này hoàn tất khi:

1. Tám Data Scope có một typed contract và semantics duy nhất.
2. Create/update assignment không thể lưu JSON sai contract.
3. Assignment lỗi fail-closed và có diagnostic.
4. Evaluator và authorization policy xử lý đủ tám scope.
5. `Assigned` không cấp quyền theo Team; `Team` hoạt động độc lập.
6. Support Team principal có thể được caller truyền vào effective-scope evaluation.
7. UI ADM có đủ tám preset và dùng đúng nhãn.
8. ADM preview dùng assignment thật, resource fixture được ghi nhãn mock và không quảng bá OData production.
9. Focused tests, full tests và typecheck đạt yêu cầu; UI có bằng chứng ba breakpoint.
10. Không có file nào dưới `src/features/tickets/**` hoặc `test/features/tickets/**` bị thay đổi.

## 10. Deferred TKT integration contract

Nhánh TKT sau này phải:

1. Map Ticket production sang `IDataScopeResourceSnapshot` bằng internal field name đã xác minh.
2. Lấy effective scope theo action trước khi query hoặc mutate.
3. Áp Data Scope tại repository/query boundary trước khi trả danh sách cho UI.
4. Kiểm tra cùng policy cho get-by-id và mọi workflow action.
5. Tổng hợp `participantEmails` từ Primary Assignee, collaborators và Worklog actors.
6. Serialize query an toàn, escape literal, dùng đúng lookup/person `$select` + `$expand`, pagination và indexed fields.
7. Viết parity tests chứng minh cùng principal/entity cho cùng kết quả ở query layer và service layer.

Chỉ sau khi contract này được triển khai và integration tests pass mới được đánh dấu `ADM-FR-08 end-to-end complete`.

## 11. Dự kiến file ADM được tác động

Danh sách chính xác sẽ được chốt trong implementation plan, nhưng chỉ nằm trong các nhóm:

- `src/features/supportAccess/constants/`
- `src/features/supportAccess/domain/models/`
- `src/features/supportAccess/domain/evaluators/`
- `src/features/supportAccess/domain/policies/`
- `src/features/supportAccess/services/`
- `src/features/supportAccess/ui/components/`
- `src/features/supportAccess/ui/viewmodels/`
- ADM composition dưới `src/features/supportOrganization/pages/`
- `test/features/supportAccess/`

Không thêm dependency mới, không thay build tool và không thay package manager.
