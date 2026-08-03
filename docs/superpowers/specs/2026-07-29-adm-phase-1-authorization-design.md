# ADM Phase 1 — Authorization Foundation Design Spec

> **Date:** 2026-07-29  
> **Design status:** Approved  
> **Execution status:** Blocked until all Contract Gate items marked `BLOCKED` are resolved  
> **Module:** ADM — Quản trị và RBAC

## 1. Executive Summary

Phase 1 xây dựng authorization vertical slice theo chuỗi:

```text
Permission Action
  → Permission Set
  → Assignment
  → Data Scope
  → Permission Decision / Permission Preview
```

Thiết kế mở rộng feature `src/features/supportAccess/` hiện có, tuân theo kiến trúc `Page/Component → ViewModel → Service → Repository` và tách policy thuần khỏi SharePoint I/O. Engine mới chạy song song với compatibility layer role-based hiện tại; việc chuyển toàn bộ consumer và bật global SharePoint runtime thuộc Phase 4.

Design này đồng thời định nghĩa “Execution Pack” đủ chặt để một agent ít năng lực hơn thực thi theo task mà không tự chọn business rule, schema, API hoặc kiến trúc.

## 2. Sources And Current Evidence

### Requirements and project rules

- [`AGENTS.md`](../../../AGENTS.md).
- [`ADM trong SRS hợp nhất`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-adm).
- [`ADM — SharePoint Lists theo SRS`](../../../.docs/documents/tss-adm-sharepoint-lists-srs-v2.md).
- [`Roadmap ADM theo phase`](../../../.docs/analysis/2026-07-29-adm-phased-roadmap-analysis.md).
- [`Phân tích schema gap ADM`](../../../.docs/analysis/2026-07-29-adm-sharepoint-schema-gap-analysis.md).
- [`Kiến trúc code chuẩn cho feature`](../../../.docs/knowledge/architecture/feature-code-architecture.md).
- [`Quyết định bỏ TSS_PermissionSets.Version`](../../../.docs/knowledge/decisions/adm-permission-set-without-version.md).

### Inspected implementation

- [`ISupportAccess.ts`](../../../src/features/supportAccess/models/ISupportAccess.ts): public compatibility snapshot hiện dùng role tĩnh.
- [`SupportAccessService.ts`](../../../src/features/supportAccess/services/SupportAccessService.ts): `ROLE_ACTIONS` và policy region/project hiện tại.
- [`SupportAccessRepository.ts`](../../../src/features/supportAccess/repositories/SupportAccessRepository.ts): adapter SharePoint cho legacy support profile.
- [`useMockAdmRuntime.ts`](../../../src/features/supportRuntime/modules/useMockAdmRuntime.ts): composition ADM mock hiện tại.
- [`TssRuntimeFactory.ts`](../../../src/features/supportRuntime/TssRuntimeFactory.ts): cố ý từ chối global SharePoint runtime.
- [`admModule.tsx`](../../../src/webparts/tss/composition/modules/admModule.tsx): composition root cho trang ADM.

Current-state SharePoint có ba list `TSS_PermissionActions`, `TSS_PermissionSets` và `TSS_PermissionAssignments`, nhưng chưa có đủ lookup, field trạng thái và list liên kết cần cho Phase 1.

## 3. Goals

- Quản lý Permission Action catalog.
- Quản lý Permission Set và quan hệ Permission Set–Action.
- Gán Permission Set cho `User` và `M365Group`.
- Parse và validate `DataScopeJson` thành domain model có type.
- Đánh giá action kết hợp Data Scope theo deny-by-default.
- Trả Permission Preview giải thích nguồn quyền.
- Cung cấp SharePoint repository adapters và ADM UI tối thiểu.
- Bảo vệ không làm mất System Admin cuối cùng.
- Phát audit hook cho mọi mutation thuộc Phase 1.
- Cung cấp test và verification evidence truy vết tới `ADM-FR-07`–`ADM-FR-10`.

## 4. Out Of Scope

- Principal loại `SupportTeam` hoàn chỉnh; thuộc Phase 2 sau khi có team và membership thật.
- HRM directory, phân bổ nhân sự TSS và Support Team management.
- Routing scope, conflict detection và team suggestion; thuộc Phase 3.
- Chuyển mọi consumer khỏi `ISupportAccess` role-based.
- Bật `TSS_DATA_SOURCE=sharepoint` cho toàn hệ thống.
- Cross-module production cutover; thuộc Phase 4.
- Versioning cho `TSS_PermissionSets`.
- Thêm dependency runtime hoặc validation library mới.

## 5. Source Precedence And Contract Gate

SRS hợp nhất tiếp tục là nguồn yêu cầu chuẩn. Decision note hoặc design không được âm thầm ghi đè SRS. Không được tạo implementation plan có thể thực thi cho phần phụ thuộc một mục `BLOCKED`.

| Contract item | Design decision | Status before execution |
| --- | --- | --- |
| `TSS_PermissionSets.Version` | Không tạo field, model, payload, UI hoặc test cho `Version` | Approved requirement; SRS đã đồng bộ |
| Permission Set–Action relation | Dùng list liên kết `TSS_PermissionSetActions` | `BLOCKED`: list chưa có trong current-state và chưa có env variable |
| Assignment relation | Bổ sung `PermissionSetId`, `PrincipalType`, `IsActive` | `BLOCKED`: field và lookup payload chưa tồn tại/chưa được xác minh |
| Catalog display fields | `TSS_PermissionActions.Title` và `TSS_PermissionSets.Title` là required; Permission Set có `Description` optional | `BLOCKED`: current-state chưa khớp cấu hình mục tiêu |
| Principal key | `User` dùng lowercase UPN; `M365Group` dùng Entra Object ID GUID | Approved design |
| Data Scope schema | Dùng schema version 1 và `allOf` được định nghĩa tại mục 8 | Approved design |
| Action catalog | Action code là dữ liệu catalog, không hard-code union TypeScript | `BLOCKED`: cần danh sách ActionCode được BA/owner duyệt |
| Publish | Draft chỉ ở UI; publish validate toàn bộ rồi áp diff idempotent | `BLOCKED`: cần chốt business key, compensation và retry contract |
| Audit | Mọi mutation gọi audit port sau khi hoàn tất | `BLOCKED`: chưa chốt audit sink/contract |
| M365 Group membership | Resolve qua một adapter được composition root cung cấp | `BLOCKED`: chưa chốt Microsoft API, permission và failure behavior ở infrastructure boundary |
| Bootstrap admin | Không cho publish làm mất System Admin cuối cùng | `BLOCKED`: chưa chốt principal bootstrap và cách nhận diện quyền admin |
| Global runtime | Giữ guard từ chối SharePoint runtime toàn hệ thống | Approved design |

Task 0 của implementation plan chỉ được phép kiểm tra các gate. Nó không được tự chọn hoặc tự triển khai quyết định còn `BLOCKED`.

## 6. Execution Pack Structure

Phase 1 dùng ba lớp tài liệu:

1. Decision/Contract notes trong `.docs/knowledge/decisions/` cho quyết định BA đã chốt và có giá trị qua nhiều task.
2. Design spec hiện tại trong `docs/superpowers/specs/`.
3. Implementation plan trong `docs/superpowers/plans/` chỉ được tạo sau khi Contract Gate đủ thông tin để viết task không mơ hồ.

Implementation plan phải chứa:

- exact file paths và symbols;
- `Consumes`/`Produces` interfaces cho từng task;
- chu kỳ test fail → minimal implementation → test pass;
- exact commands và expected output;
- review gate sau từng task;
- worker rules cấm thay đổi contract hoặc Git state.

## 7. Target Code Architecture

Không tạo feature authorization thứ hai. Mở rộng `src/features/supportAccess/`:

```text
supportAccess/
├── models/
│   ├── ISupportAccess.ts                 # compatibility contract hiện tại
│   ├── permissionModels.ts
│   ├── dataScopeModels.ts
│   └── authorizationContracts.ts
├── policies/
│   ├── permissionEvaluationPolicy.ts
│   ├── dataScopePolicy.ts
│   └── lastAdministratorPolicy.ts
├── repositories/
│   ├── PermissionCatalogRepository.ts
│   ├── PermissionAssignmentRepository.ts
│   ├── mappers/
│   └── queries/
├── services/
│   ├── SupportAccessService.ts           # legacy compatibility
│   ├── AuthorizationService.ts
│   ├── PermissionAdministrationService.ts
│   └── PermissionPreviewService.ts
├── viewmodels/
│   ├── usePermissionManagementVM.ts
│   └── usePermissionPreviewVM.ts
├── components/
├── pages/
│   ├── PermissionManagementPage.tsx
│   └── PermissionPreviewPage.tsx
└── index.ts
```

Chỉ tạo folder `mappers/`, `queries/` hoặc `components/` khi task tương ứng tạo ít nhất một file thực tế có trách nhiệm độc lập. Không scaffold folder rỗng.

### Layer responsibilities

| Layer | Trách nhiệm | Không được chứa |
| --- | --- | --- |
| Policy | Scope matching, permission merge, last-admin rule | I/O, React, OData, SharePoint payload |
| Service | Điều phối use case, resolver, repository và policy | Internal field names hoặc JSX |
| Repository | Query, mapping, serialization và persistence | RBAC decision hoặc UI state |
| ViewModel | Draft, loading/error state, retry và gọi service | SharePoint query hoặc business policy |
| Page/Component | Render và phát event | Repository construction hoặc raw `DataScopeJson` handling |

## 8. Domain Contracts

### Principal

```typescript
export type PermissionPrincipalType = "User" | "M365Group";

export interface IPermissionPrincipalRef {
  type: PermissionPrincipalType;
  key: string;
}
```

Normalization:

- `User.key`: trim và lowercase UPN.
- `M365Group.key`: canonical GUID string.
- Không suy ra type bằng prefix hoặc định dạng key.
- Resolver loại duplicate principal theo `type + key`.

### Data Scope

```typescript
export type DataScopeValueType =
  | "Region"
  | "Team"
  | "Project"
  | "Customer";

export type IDataScopeClause =
  | { readonly type: "All" }
  | { readonly type: DataScopeValueType; readonly values: readonly string[] }
  | { readonly type: "Own" | "Assigned" | "Participating" };

export interface IDataScopeDocumentV1 {
  readonly schemaVersion: 1;
  readonly allOf: readonly IDataScopeClause[];
}
```

Example:

```json
{
  "schemaVersion": 1,
  "allOf": [
    { "type": "Region", "values": ["North", "Central"] },
    { "type": "Project", "values": ["PRJ-001", "PRJ-002"] }
  ]
}
```

Rules:

- Clauses trong một assignment kết hợp bằng AND.
- Values trong cùng clause kết hợp bằng OR.
- Nhiều assignment hợp lệ kết hợp bằng OR.
- `All` phải là clause duy nhất.
- `Own`, `Assigned`, `Participating` không có `values`.
- Value-based clause phải có ít nhất một business key không rỗng.
- Unknown property, unknown `type`, sai shape hoặc `schemaVersion !== 1` làm document invalid để tránh lỗi chính tả âm thầm mở rộng quyền.
- Parser trả typed validation result; không throw raw JSON error ra UI.

### Permission catalog and assignment

```typescript
export interface IPermissionAction {
  readonly id: number;
  readonly actionCode: string;
  readonly title: string;
}

export interface IPermissionSet {
  readonly id: number;
  readonly permissionSetCode: string;
  readonly title: string;
  readonly description?: string;
}

export interface IPermissionSetActionLink {
  readonly id: number;
  readonly permissionSetId: number;
  readonly permissionActionId: number;
}

export interface IPermissionAssignment {
  readonly id: number;
  readonly permissionSetId: number;
  readonly principal: IPermissionPrincipalRef;
  readonly isActive: boolean;
  readonly dataScopeJson: string;
}

export interface IPermissionCatalogSnapshot {
  readonly actions: readonly IPermissionAction[];
  readonly permissionSets: readonly IPermissionSet[];
  readonly links: readonly IPermissionSetActionLink[];
}
```

`actionCode` được trim và chuẩn hóa lowercase trước khi so sánh. Catalog Phase 1 phải dùng convention dot-separated như `ticket.assign`; danh sách code đầy đủ vẫn cần BA/owner duyệt tại Contract Gate.

### Authorization resource facts

```typescript
export interface IAuthorizationResourceFacts {
  readonly resourceType: string;
  readonly resourceKey: string;
  readonly regionKey?: string;
  readonly teamKey?: string;
  readonly projectKey?: string;
  readonly customerKey?: string;
  readonly ownerUpn?: string;
  readonly assigneeUpns: readonly string[];
  readonly participantUpns: readonly string[];
}
```

- `Region`, `Team`, `Project` và `Customer` so khớp field `*Key` tương ứng.
- `Own` so khớp normalized `ownerUpn` với user đang đánh giá.
- `Assigned` so khớp user với `assigneeUpns`.
- `Participating` so khớp user với `participantUpns`.
- Thiếu fact bắt buộc cho một clause làm clause không match; không được hiểu là `All`.

### Authorization request and result

```typescript
export interface IAuthorizationRequest {
  readonly userUpn: string;
  readonly actionCode: string;
  readonly resource: IAuthorizationResourceFacts;
}

export interface IAuthorizationWarning {
  readonly code: string;
  readonly assignmentId?: number;
  readonly message: string;
}

export interface IPermissionDecisionSource {
  readonly assignmentId: number;
  readonly permissionSetCode: string;
  readonly principal: IPermissionPrincipalRef;
  readonly matchedScope: IDataScopeDocumentV1;
}

export interface IPermissionDecision {
  readonly allowed: boolean;
  readonly actionCode: string;
  readonly sources: readonly IPermissionDecisionSource[];
  readonly warnings: readonly IAuthorizationWarning[];
  readonly reason: string;
}
```

`IAuthorizationResourceFacts` chỉ chứa domain facts, không chứa SharePoint item shape hoặc OData expression.

## 9. Permission Semantics

- Không có explicit deny trong Phase 1.
- Chỉ assignment `IsActive = true` được đánh giá.
- Action phải tồn tại trong catalog và thuộc Permission Set của assignment.
- Một assignment hợp lệ có action phù hợp và scope match là đủ `allowed = true`.
- Không có assignment phù hợp luôn trả deny.
- Invalid `DataScopeJson` làm assignment đó bị bỏ qua và thêm warning.
- Lỗi principal resolver hoặc repository trả deny; không fallback sang `ROLE_ACTIONS`.
- Duplicate nguồn quyền được giữ ở mức explanation cần thiết nhưng không làm thay đổi boolean result.
- Permission Preview gọi cùng authorization engine; không viết lại rule hoặc dùng mock decision riêng.

## 10. Public Ports

```typescript
export interface IPrincipalMembershipResolver {
  resolve(userUpn: string): Promise<readonly IPermissionPrincipalRef[]>;
}

export interface IPermissionCatalogRepository {
  loadCatalog(): Promise<IPermissionCatalogSnapshot>;
}

export interface IPermissionAssignmentRepository {
  findActiveByPrincipals(
    principals: readonly IPermissionPrincipalRef[],
  ): Promise<readonly IPermissionAssignment[]>;
}

export interface IAuthorizationService {
  evaluate(request: IAuthorizationRequest): Promise<IPermissionDecision>;
}

export interface IPermissionPreviewService {
  preview(request: IAuthorizationRequest): Promise<IPermissionDecision>;
}
```

Administration write ports và audit port chỉ được chốt sau khi Phase 0 xác nhận exact SharePoint fields, business keys, lookup payload và audit sink.

## 11. Data Flows

### Authorization

1. Normalize user UPN và action code.
2. Resolve direct user principal cùng M365 Group principals.
3. Load active assignments cho các principal đã resolve.
4. Load catalog/set/action mappings.
5. Parse từng `DataScopeJson`.
6. Bỏ assignment invalid và thu warning.
7. Chạy pure permission policy trên resource facts.
8. Trả `IPermissionDecision`.
9. Mọi infrastructure failure trả deny với warning an toàn; không rò raw response.

### Permission Preview

1. ViewModel nhận UPN, action và resource mẫu.
2. Preview service gọi cùng `AuthorizationService`.
3. UI render Allowed/Denied, principal source, Permission Set, matched scope và warnings.
4. Preview không ghi dữ liệu và không làm thay đổi cache authorization.

### Administration and publish

1. ViewModel giữ draft cục bộ.
2. Service validate code, selected actions, principal, scope và last-admin rule trước khi ghi.
3. Service đọc current state và tạo diff mong muốn.
4. Repository áp các operation idempotent theo business key đã được Contract Gate phê duyệt.
5. Khi một operation lỗi, service trả typed partial-failure result và không báo success.
6. UI giữ draft cùng failed step để retry.
7. Audit success chỉ được gọi sau khi toàn bộ diff hoàn tất.

SharePoint không có transaction xuyên list. Design không giả định atomicity mà không có bằng chứng; exact compensation/retry sequence thuộc publish contract phải được khóa trước plan.

## 12. Error Model

Authorization read path:

- Không throw infrastructure error ra consumer.
- Fail closed với `allowed = false`.
- Warning không chứa raw `DataScopeJson`, access token hoặc response nhạy cảm.

Administration mutation path dùng typed result:

```typescript
export type PermissionMutationFailureKind =
  | "validation"
  | "conflict"
  | "forbidden"
  | "persistence";
```

- `validation`: input hoặc scope invalid.
- `conflict`: business key trùng hoặc current state đã đổi.
- `forbidden`: actor không có action quản trị hoặc vi phạm last-admin rule.
- `persistence`: SharePoint/audit adapter lỗi.

Repository chuẩn hóa lỗi kỹ thuật có context nhưng không nuốt lỗi. ViewModel quyết định message, retry state và giữ draft.

## 13. Compatibility Strategy

- Giữ `ISupportAccess`, `SupportAccessService` và các helper legacy để consumer hiện hữu tiếp tục chạy.
- Không thêm action mới vào `ROLE_ACTIONS`.
- Engine Permission Set mới không fallback vào legacy role mapping.
- Public exports mới đi qua `supportAccess/index.ts`; internal mapper/query không export nếu consumer không cần.
- `useMockAdmRuntime` tiếp tục cung cấp legacy access cho module hiện hữu.
- Phase 1 có thể compose service/repository mới trong ADM module riêng nhưng không bỏ guard tại `TssRuntimeFactory`.
- Migration toàn bộ Ticket, dashboard và module khác sang engine mới thuộc Phase 4.

## 14. UI Design

Phase 1 thêm hai route/page ADM:

- Route key `permissionManagement`: catalog, Permission Set, selected actions và assignments.
- Route key `permissionPreview`: UPN, action, resource facts và explanation.

UI sử dụng React 17, Fluent UI v8 và ưu tiên thành phần hiện có trong `src/core/ui`.

Required states:

- loading;
- empty;
- forbidden;
- validation error;
- persistence error;
- partial publish failure có retry;
- publish success;
- preview Allowed/Denied;
- invalid assignment warnings.

Responsive checkpoints:

| Viewport | Expected layout |
| --- | --- |
| Mobile `375 × 812` | Stack sections/cards; action bar không phụ thuộc hover; explanation đọc được theo một cột |
| Tablet `820 × 1180` | Stack hoặc master-detail thu gọn; không tràn ngang |
| Desktop `1440 × 900` | Table/master-detail; action và explanation cùng context |

Các thay đổi UI phải có checkpoint cho cả ba viewport. Test component không được thay thế hoàn toàn cho layout verification.

## 15. Implementation Task Decomposition

| Task | Independently testable deliverable |
| --- | --- |
| 0. Contract preflight | Kiểm tra mọi Contract Gate; dừng nếu còn `BLOCKED` |
| 1. Domain contracts | Principal, catalog, assignment, Data Scope và parser contracts |
| 2. Pure policies | Scope matching, permission evaluation và last-admin protection |
| 3. Read repositories | Catalog, mappings, assignments, mapper và OData query |
| 4. Principal resolution | Direct user và M365 Group adapter |
| 5. Authorization service | Resolver → repositories → parser → policies |
| 6. Administration/publish | Validation, diff, idempotent writes, retry result và audit port |
| 7. Permission Preview | Shared decision engine và explanation |
| 8. ViewModel/UI | Management, assignments và Preview responsive UI |
| 9. Composition | ADM route/runtime composition, giữ global SharePoint guard |
| 10. Final verification | Full automated, build, payload và responsive evidence |

Mỗi task trong implementation plan phải có:

- exact files;
- `Consumes` và `Produces`;
- test code cụ thể;
- command xác nhận fail;
- minimal implementation;
- command xác nhận pass;
- review checklist;
- không có bước tự động `git add`, `commit`, `push`, merge hoặc PR.

## 16. Test Matrix

### Parser and model

- malformed JSON;
- unsupported schema version;
- empty `allOf`;
- invalid type;
- `All` kết hợp clause khác;
- missing/empty values;
- forbidden values on actor-relative clauses;
- normalization không làm mất business key hợp lệ.

### Policy

- `All`;
- `Region`;
- `Team`;
- `Project`;
- `Customer`;
- `Own`;
- `Assigned`;
- `Participating`;
- AND trong một assignment;
- OR giữa assignments;
- inactive assignment;
- unknown action;
- invalid scope assignment;
- duplicate sources;
- deny when no match.

### Principal and service

- direct user;
- M365 Group;
- duplicate group;
- resolver failure;
- repository failure;
- action absent from catalog;
- Preview equals real authorization decision.

### Administration

- duplicate ActionCode/PermissionSetCode;
- invalid principal;
- invalid scope;
- last-admin protection;
- idempotent retry;
- partial persistence failure;
- audit failure behavior theo contract đã duyệt.

### Repository

- exact `$select`, `$expand`, `$filter`;
- escaping UPN/key;
- lookup/person/choice payload;
- `nextLink` pagination;
- page size dưới `5000`;
- không dùng OData `ne`;
- mapper invalid item behavior.

### UI

- loading/empty/error/forbidden;
- draft validation;
- publish success/failure/retry;
- Preview Allowed/Denied;
- warnings;
- mobile/tablet/desktop checkpoints.

### Regression

- legacy `SupportAccessService` tests tiếp tục pass.
- `TssRuntimeFactory` tiếp tục từ chối global SharePoint runtime.
- Không thay đổi dependency hoặc lockfile.

## 17. Verification Gate

Focused commands được ghi chính xác theo từng task. Final gate:

```powershell
npx tsc -p tsconfig.json --noEmit --pretty false
npx jest --config jest.config.js --runInBand
npm run build
git diff --check
```

Phase 1 không được tuyên bố hoàn tất nếu thiếu:

- một Contract Gate;
- một scope case;
- focused test evidence;
- full Jest/typecheck/build evidence;
- SharePoint query/payload evidence;
- một trong ba responsive checkpoints.

## 18. Worker Protocol

Mỗi worker chỉ nhận task hiện tại cùng exact interfaces liên quan.

- Không sửa ngoài file list.
- Không thêm dependency.
- Không đổi internal field name, JSON schema hoặc business rule.
- Gặp contract chưa khóa phải dừng và báo blocker.
- Không fallback sang role mapping cũ.
- Chạy test fail trước implementation, rồi test pass.
- Không thực hiện Git mutation.
- Bàn giao file đã sửa, commands đã chạy, kết quả và rủi ro còn lại.

Review gate sau mỗi task:

1. Kiểm tra scope/diff.
2. Kiểm tra interface compatibility với task kế tiếp.
3. Chạy focused tests.
4. Chạy typecheck nếu public type thay đổi.
5. Không chuyển task nếu còn blocker.

## 19. Traceability

| Requirement | Design component | Planned evidence |
| --- | --- | --- |
| `ADM-FR-07`, `ADM-FL-04` | Catalog, Set–Action mapping, assignment, administration UI | Repository/service/UI tests |
| `ADM-FR-08`, `ADM-BR-07`–`08` | Data Scope parser và evaluation policy | Eight-scope policy matrix |
| `ADM-FR-09`, `ADM-FL-05` | Permission Preview dùng chung engine | Preview/evaluation equivalence test |
| `ADM-FR-10`, `ADM-BR-09` | Audit port trên mutation | Service/audit adapter tests |
| Responsive project rule | Management và Preview pages | Three viewport checkpoints |
| SharePoint rules | Repositories, queries và payload mapper | Query/payload/pagination tests |

Mọi implementation task phải ghi requirement IDs mà nó triển khai và exact tests chứng minh requirement đó.

## 20. Phase Handoff

Evidence bundle cuối Phase 1:

- danh sách file thay đổi;
- Contract Gate đã đóng;
- requirement → task → test matrix;
- focused/full Jest, TypeScript và production build output;
- SharePoint payload/query evidence;
- ba responsive checkpoints;
- compatibility items giữ lại đến Phase 4;
- history note phản ánh kết quả thực tế.

Phase 1 chỉ hoàn thành authorization vertical slice. Nó không tuyên bố toàn bộ TSS đã dùng Permission Set hoặc global SharePoint runtime đã production-ready.

## 21. Known Tooling Limitations During Design

- GitNexus hiện không có index khớp đường dẫn repository `ctin-tss`; design không dùng graph của repo `ctin-srm` thay thế.
- Microsoft Learn MCP không khả dụng trong phiên thiết kế; vì vậy exact Microsoft Graph endpoint, permission và SPFx adapter cho M365 Group được giữ ở trạng thái `BLOCKED`, không bị suy đoán.

Hai giới hạn trên không ảnh hưởng các ranh giới domain đã duyệt, nhưng ngăn việc viết implementation task cụ thể cho M365 Group trước khi Contract Gate được giải quyết.
