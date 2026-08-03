# REP Phase 0 — Contract Foundation Design Spec

> [!IMPORTANT]
> **Superseded on 2026-07-31.** Thiết kế mock-only trong tài liệu này không còn
> là thiết kế REP-0 hiện hành. Nguồn thiết kế được duyệt mới là
> [`REP Phase 0 — SharePoint On-Demand Summary Design`](./2026-07-31-rep-phase-0-sharepoint-on-demand-summary-design.md).
> Giữ file này làm lịch sử audit; không dùng implementation plan cũ để triển
> khai.

> **Date:** 2026-07-29<br>
> **Design status:** Superseded<br>
> **Execution status:** Do not implement; regenerate the plan from the 2026-07-31 design<br>
> **Authority:** BA-locked
> **Module:** REP — Dashboard và Báo cáo

## 1. Executive Summary

REP Phase 0 tạo contract foundation để đội REP phát triển song song bằng mock mà không chờ ADM, TKT, SLA, MDM hoặc FRM hoàn thiện. Phase này không xây màn hình production và không kết nối SharePoint thật. Kết quả chính là một bounded feature `reporting` sở hữu model, policy, ports, mock fixtures và contract tests của riêng REP.

Luồng trách nhiệm mục tiêu:

```text
Page/Component
  → ViewModel
    → Report Service
      → REP-owned authorization/read/export ports
        → Mock adapters trong Phase 0
        → SharePoint/ADM adapters trong Phase 4
```

REP không import model, service hoặc repository nội bộ của feature nguồn. Mapping xuyên feature chỉ được thực hiện ở composition/runtime adapter. Vì vậy REP-0 đến REP-3 có thể phát triển với contract ổn định; cổng nghiệm thu production của REP-4 mới phụ thuộc integration thật.

## 2. Sources And Current Evidence

### Requirements and project rules

- [`AGENTS.md`](../../../AGENTS.md).
- [`REP trong SRS hợp nhất`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-rep).
- [`REP — SharePoint Lists theo SRS`](../../../.docs/documents/tss-rep-sharepoint-lists-srs-v2.md).
- [`REP feature index`](../../../.docs/features/rep/README.md).
- [`Kiến trúc code chuẩn cho feature`](../../../.docs/knowledge/architecture/feature-code-architecture.md).
- [`REP phased delivery roadmap`](./2026-07-29-rep-phased-delivery-roadmap-design.md).

SRS hợp nhất là nguồn yêu cầu chuẩn. Design này định nghĩa ranh giới kỹ thuật và contract triển khai nhưng không được ghi đè FR, BR, Flow hoặc Data Contract của SRS.

### BA-locked audit

Design ban đầu đã chốt một số giả định để phát triển mock nhanh. Theo yêu cầu
BA-locked mới, các giả định không có nguồn SRS trực tiếp được thay bằng gate:

| Nội dung cũ | Kết quả audit | Quy tắc mới |
| --- | --- | --- |
| Action code xem Dashboard do design cũ tự đặt | Không có trong SRS | `BA-OPEN-01`; dùng capability nội bộ không gắn action code production |
| Action code save/share do design cũ tự đặt | Không có trong SRS | `BA-OPEN-02`; chỉ `report.export` được hard-code |
| Critical/Unassigned/At Risk/Breached là tập con của Open | Không có trong SRS | `BA-OPEN-04`; không tự thêm điều kiện Open |
| Unassigned = Primary Assignee rỗng | SRS không khóa Team/Assignee predicate | `BA-OPEN-13`; mock giữ fact riêng, production predicate phải được BA xác nhận |
| Waiting map từ nhiều trạng thái chờ | REP chỉ nêu status chuẩn `Waiting` | Phase 0 dùng đúng `Waiting`; source adapter mapping khác phải có bằng chứng TKT |
| `Team` trong scope contract | SRS gọi scope là `Support Team` | Contract dùng `SupportTeam`; filter UI vẫn dùng dimension Team theo `REP-FR-02` |

Các type/port/policy thuần kỹ thuật vẫn được phép với nhãn `TECH-MIN`, nhưng
không được tạo behavior người dùng mới.

### Inspected implementation

- [`operationsDashboard/index.ts`](../../../src/features/operationsDashboard/index.ts): public API của dashboard hiện tại.
- [`IOperationsDashboardDataSource.ts`](../../../src/features/operationsDashboard/models/IOperationsDashboardDataSource.ts): datasource hiện nhận trực tiếp `ISupportAccess`.
- [`OperationsMetricsService.ts`](../../../src/features/operationsDashboard/services/OperationsMetricsService.ts): tổng hợp KPI trên danh sách Ticket đã tải.
- [`useOperationsDashboardVM.ts`](../../../src/features/operationsDashboard/viewmodels/useOperationsDashboardVM.ts): một loading/error state chung cho dashboard.
- [`MockOperationsDashboardDataSource.ts`](../../../src/features/supportMock/MockOperationsDashboardDataSource.ts): chuyển `ITicketQueueDataSource` thành dashboard summary.
- [`platformModule.tsx`](../../../src/webparts/tss/composition/modules/platformModule.tsx): hiện gắn dashboard vào route platform và truyền `adm.access`.
- [`PermissionAction.ts`](../../../src/features/supportAccess/domain/models/PermissionAction.ts): action category đã cho phép `REP`.
- [`supportAccess/constants/index.ts`](../../../src/features/supportAccess/constants/index.ts): action catalog hiện chưa có REP actions.

### Current gaps relevant to Phase 0

- Dashboard hiện tại là một REP slice nhưng chưa bao phủ filter, drill-down, Saved View, export, Customer/Project report hoặc SLA timeline.
- `operationsDashboard` đang phụ thuộc trực tiếp vào `supportAccess`; điều này không phù hợp ranh giới độc lập mục tiêu.
- Mock dashboard đang phụ thuộc `tickets` queue contract.
- KPI hiện tổng hợp phía client. REP production phải tránh full scan và dùng indexed query, pagination hoặc summary.
- `activeTicketCount` hiện loại `Resolved`, trong khi `REP-BR-03` định nghĩa Open là chưa `Closed`, `Cancelled` hoặc Soft Deleted. Phase sau không được bê nguyên công thức hiện tại sang REP.
- GitNexus registry được kiểm tra trong quá trình brainstorming nhưng chưa có index cho repository `ctin-tss`; bằng chứng code trong design đến từ đọc trực tiếp source và test.

## 3. Decision And Alternatives

| Phương án | Kết luận |
| --- | --- |
| REP-owned contracts và mock adapters | **Được chọn.** Cho phép phát triển/test độc lập và giữ integration tại composition boundary. |
| REP đọc chủ yếu từ `TSS_ReportSummary` hoặc Power BI | Giữ làm lựa chọn tối ưu dữ liệu lớn trong REP-4; không dùng làm contract duy nhất vì drill-down và realtime vẫn cần nguồn chi tiết. |
| REP gọi trực tiếp repository TKT/SLA/ADM | Không chọn vì tạo coupling xuyên feature, tăng rủi ro sửa dây chuyền và khó bảo đảm Data Scope. |

## 4. Goals

- Tạo bounded feature `src/features/reporting/`.
- Chốt các contract filter, access scope, query, widget read model, drill-down, Saved View và export.
- Tách quyền REP qua `IReportAuthorizationPort`.
- Bảo đảm mọi repository method nhận cùng một immutable `ReportQuery`.
- Tạo mock fixtures đủ để phát triển REP-1 đến REP-3.
- Tạo reusable contract test suite cho mock adapter và SharePoint adapter sau này.
- Chốt semantics KPI, filter, timezone, scope và drill-down consistency.
- Cho phép từng widget có loading, empty, error và retry độc lập trong các phase UI.
- Giữ tương thích SPFx 1.20, React 17, TypeScript 4.7 và Fluent UI v8.

## 5. Out Of Scope

- SharePoint repository thật.
- Kết nối `AuthorizationService` thật.
- Tạo hoặc sửa SharePoint List/field/index.
- Bật runtime SharePoint cho REP.
- Dashboard/report UI hoàn chỉnh.
- Background export, Power Automate hoặc Power BI.
- Job tạo dữ liệu `TSS_ReportSummary`.
- Production cutover hoặc kiểm thử dữ liệu production.
- Refactor feature không liên quan.
- Thêm dependency runtime mới.
- Xóa `operationsDashboard` trong Phase 0.

Responsive checkpoint thuộc REP-1 đến REP-3 khi UI tương ứng được xây. Phase 0 chỉ định nghĩa ma trận kiểm thử responsive cho các phase đó; responsive test không phải completion gate của Phase 0 vì Phase 0 không tạo màn hình.

## 6. Phase Boundary

| Phase | Có thể chạy bằng mock | Phụ thuộc integration thật để hoàn tất |
| --- | --- | --- |
| REP-0 — Contract foundation | Có | Không |
| REP-1 — Dashboard và filter | Có | Không |
| REP-2A — Drill-down và SLA Risk | Có | Không |
| REP-2B — Workload report | Có | Không |
| REP-2C — Customer/Project và SLA Timeline | Có | Không |
| REP-3 — Saved View và export UX | Có | Không |
| REP-4 — Real adapters và production cutover | Một phần | Có |

“REP-4 phụ thuộc integration” nghĩa là completion gate của REP-4 cần ADM/TKT/SLA/MDM/FRM và SharePoint contract thật. Việc tạo adapter skeleton, query builder và contract tests có thể bắt đầu sớm; không cần chờ toàn bộ module nguồn mới bắt đầu REP-4.

REP-2A, REP-2B, REP-2C và phần service/policy của REP-3 có thể phát triển song song sau REP-0. Khi gắn UI, các nhánh dùng dashboard/filter shell của REP-1 và một integration owner để tránh conflict trên shared shell.

## 7. Target Code Architecture

Phase 0 chỉ tạo folder khi có file thực tế; không scaffold thư mục rỗng.

```text
src/features/reporting/
├── domain/
│   ├── models/
│   │   ├── ReportAccess.ts
│   │   ├── ReportFilter.ts
│   │   ├── ReportQuery.ts
│   │   ├── ReportReadModels.ts
│   │   └── ReportSavedView.ts
│   └── policies/
│       ├── ReportFilterPolicy.ts
│       ├── ReportMetricPolicy.ts
│       └── ReportSavedViewPolicy.ts
├── repositories/
│   └── interfaces/
│       ├── IReportReadRepository.ts
│       └── ISavedViewRepository.ts
├── services/
│   ├── ports/
│   │   ├── IReportAuthorizationPort.ts
│   │   └── IReportExportPort.ts
│   ├── ReportQueryService.ts
│   ├── ReportDashboardService.ts
│   ├── ReportSavedViewService.ts
│   └── ReportExportService.ts
└── index.ts

src/features/supportMock/
├── MockReportAuthorizationAdapter.ts
├── MockReportReadRepository.ts
├── MockSavedViewRepository.ts
├── MockReportExportAdapter.ts
└── data/reporting/

test/features/reporting/
├── contracts/
├── domain/
├── services/
└── fixtures/
```

`src/features/reporting/` không import từ `src/features/supportAccess/`, `src/features/tickets/`, `src/features/supportSla/`, `src/features/supportCatalog/` hoặc `src/features/supportOrganization/`.

Mock adapters được phép phụ thuộc public API của `reporting`; chiều phụ thuộc ngược lại bị cấm. Real cross-feature adapters sau này được lắp tại `src/webparts/tss/composition/` hoặc runtime composition phù hợp.

## 8. Permission Contract

SRS chỉ khóa action code `report.export`. Các quyền xem Dashboard và quản lý/
chia sẻ Saved View là yêu cầu thật nhưng code ADM chưa được BA cung cấp. REP
dùng capability nội bộ để không hard-code action chưa tồn tại:

| Capability nội bộ | Mục đích BA | Action mapping production |
| --- | --- | --- |
| `DashboardRead` | KPI/Operations Dashboard | `BA-OPEN-01` |
| `DrilldownRead` | Ticket drill-down | `BA-OPEN-01` |
| `SlaRiskRead` | SLA Risk/Overdue | `BA-OPEN-01` |
| `WorkloadRead` | Workload report | `BA-OPEN-01` |
| `CustomerProjectRead` | Customer/Project report | `BA-OPEN-01` |
| `SlaTimelineRead` | SLA timeline report | `BA-OPEN-01` |
| `Export` | Xuất dữ liệu đã lọc | `report.export` |
| `SavedViewManage` | Tạo/sửa Saved View theo ownership | `BA-OPEN-02` |
| `SavedViewShare` | Chia sẻ Saved View khi có permission | `BA-OPEN-02` |

```typescript
export type ReportCapability =
  | "DashboardRead"
  | "DrilldownRead"
  | "SlaRiskRead"
  | "WorkloadRead"
  | "CustomerProjectRead"
  | "SlaTimelineRead"
  | "Export"
  | "SavedViewManage"
  | "SavedViewShare";

export interface IReportAuthorizationPort {
  resolve(capability: ReportCapability): Promise<IReportAccessContext>;
}
```

Authorization adapter được bind với current principal ở composition root. REP không cần biết Permission Set, Assignment, M365 Group resolution hoặc System Admin bootstrap được triển khai thế nào.

`resolve` chỉ trả `IReportAccessContext` khi principal có permission phù hợp.
Khi permission bị deny, adapter trả lỗi domain `FORBIDDEN`; service không được
tiếp tục gọi repository. REP-4 không được map bất kỳ read capability,
`SavedViewManage` hoặc `SavedViewShare` sang action code production trước khi
`BA-OPEN-01/02` được ADM/BA xác nhận.

Mỗi service resolve capability đúng với use case của nó. Mock authorization
phải phản ánh Actor nêu trong FR tương ứng. Drill-down giữ source filter,
timezone và Data Scope; một capability resolution mới không được mở rộng scope
của query nguồn. Nếu production mapping không chứng minh được điều này,
integration dừng tại `BA-OPEN-01`.

## 9. Data Scope Contract

SRS Data Scope cho phép `All`, `Region`, `Support Team`, `Project`,
`Customer`, `Own`, `Assigned` và `Participating`.

```typescript
export type ReportKeyedScopeKind =
  | "Region"
  | "SupportTeam"
  | "Project"
  | "Customer";

export type ReportDynamicScopeKind =
  | "Own"
  | "Assigned"
  | "Participating";

export type ReportScopeClause =
  | {
      readonly kind: ReportKeyedScopeKind;
      readonly keys: readonly string[];
    }
  | {
      readonly kind: ReportDynamicScopeKind;
      readonly principalEmail: string;
    };

export interface IReportAccessContext {
  readonly principalEmail: string;
  readonly all: boolean;
  readonly clauses: readonly ReportScopeClause[];
}
```

Semantics:

- `all: true` cho phép query toàn bộ dữ liệu mà action cho phép, nhưng user filter vẫn được áp.
- Khi `all: true`, các clause còn lại không mở rộng thêm quyền và được bỏ qua khi dựng query nguồn.
- `all: false` và `clauses` rỗng là deny.
- Các keyed/dynamic clause được OR với nhau.
- User filter được AND với kết quả scope.
- `principalEmail` được trim và lowercase trước khi tạo dynamic clause.
- Key rỗng bị loại. Clause không còn key sau normalization bị loại.
- Scope không bao giờ đến từ URL, Saved View hoặc UI state.

```text
Effective query
  = Sanitized user filter
    AND
    (Scope clause 1 OR Scope clause 2 OR ...)
```

`SupportTeam` là tên scope theo SRS mục 4.3. Dimension filter vẫn dùng
`teamKeys` theo `REP-FR-02`; adapter chịu trách nhiệm map Support Team identity
sang key ổn định.

## 10. Filter And Query Contract

### User filter

```typescript
export interface IReportDateRange {
  readonly fromInclusive: string;
  readonly toExclusive: string;
  readonly timeZone: string;
}

export interface IReportFilterInput {
  readonly dateRange?: IReportDateRange;
  readonly regionKeys?: readonly string[];
  readonly customerCodes?: readonly string[];
  readonly projectCodes?: readonly string[];
  readonly teamKeys?: readonly string[];
  readonly assigneeEmails?: readonly string[];
  readonly ticketTypeKeys?: readonly string[];
  readonly severityKeys?: readonly string[];
  readonly statusKeys?: readonly string[];
  readonly slaStatusKeys?: readonly string[];
}

export interface INormalizedReportFilter {
  readonly dateRange: IReportDateRange;
  readonly regionKeys: readonly string[];
  readonly customerCodes: readonly string[];
  readonly projectCodes: readonly string[];
  readonly teamKeys: readonly string[];
  readonly assigneeEmails: readonly string[];
  readonly ticketTypeKeys: readonly string[];
  readonly severityKeys: readonly string[];
  readonly statusKeys: readonly string[];
  readonly slaStatusKeys: readonly string[];
}
```

Keys trong filter là REP read-model keys, không phải SharePoint display name. Adapter chịu trách nhiệm map lookup ID, internal field hoặc source enum sang key ổn định.

### Normalization rules

- Operations Dashboard không có date range thì dùng 30 ngày gần nhất theo
  timezone đã resolve.
- Detailed report trong thiết kế hiện tại dùng lại applied Dashboard query.
  Nếu có direct-entry flow cần tự chọn default, dừng tại `BA-OPEN-15`.
- Khoảng thời gian dùng half-open interval `[fromInclusive, toExclusive)`.
- `fromInclusive` phải nhỏ hơn `toExclusive`.
- Array được trim, loại exact duplicate và sắp xếp ổn định.
- REP không tự đổi case của dimension key; adapter cung cấp canonical key theo
  source contract đã xác minh.
- Email được trim và lowercase.
- `timeZone` là giá trị đã được host/adapter resolve; REP-0 không tự chọn
  tenant hay user timezone khi `BA-OPEN-14` chưa được chốt.
- Giá trị dimension không tồn tại hoặc ngoài scope bị loại trước query.
- Filter input rỗng sau sanitize vẫn hợp lệ và dùng default date range.
- `ReportFilterPolicy` không thực hiện I/O; danh sách dimension hợp lệ được service truyền vào.

### Immutable effective query

```typescript
export interface IReportFilterOptionsQuery {
  readonly dateRange: IReportDateRange;
  readonly access: IReportAccessContext;
}

export interface IReportQuery {
  readonly filter: INormalizedReportFilter;
  readonly access: IReportAccessContext;
}
```

`ReportQueryService` tạo query mới sau mỗi lần Apply theo thứ tự: resolve authorization → normalize/default date range → tải filter options bằng `IReportFilterOptionsQuery` → sanitize các dimension → tạo `IReportQuery`. Mọi widget, drill-down và export trong cùng một màn hình nhận cùng query snapshot. Không mutate query sau khi đã phát request.

## 11. Read Models

### KPI

```typescript
export interface IReportKpis {
  readonly newCount: number;
  readonly openCount: number;
  readonly inProgressCount: number;
  readonly waitingCount: number;
  readonly resolvedCount: number;
  readonly closedCount: number;
  readonly criticalCount: number;
  readonly unassignedCount: number;
  readonly atRiskCount: number;
  readonly breachedCount: number;
}

export type ReportMetricKey =
  | "New"
  | "Open"
  | "InProgress"
  | "Waiting"
  | "Resolved"
  | "Closed"
  | "Critical"
  | "Unassigned"
  | "AtRisk"
  | "Breached";
```

KPI rules:

- `Open` là Ticket chưa `Closed`, `Cancelled` hoặc Soft Deleted.
- `New`, `InProgress`, `Waiting`, `Resolved` và `Closed` dùng status chuẩn của
  TKT SRS; Phase 0 không tự thêm alias như `PendingCustomer`.
- `Critical` dùng Severity Critical; `AtRisk`/`Breached` dùng SLA status tương
  ứng trên cùng effective filter.
- `Unassigned` là fact/KPI bắt buộc nhưng predicate Primary Assignee/Assigned
  Team là `BA-OPEN-13`; mock không được biến một lựa chọn thành production
  rule.
  Không tự intersect các KPI này với Open khi `BA-OPEN-04` chưa được xác nhận.
- SLA KPI đọc snapshot/event, không tính lại từ SLA Definition hiện tại.
- Ticket không có SLA được phân loại riêng là `NotConfigured`, không gộp vào On Track.
- KPI không có dữ liệu trả số `0`, không trả lỗi.
- Time-basis của từng KPI là `BA-OPEN-03`; mock fixture có thể cung cấp expected
  facts nhưng production query không được chốt `Created`/`ClosedAt`/event time
  thay BA.

### Supporting read models

```typescript
export type ReportSlaStatusKey =
  | "OnTrack"
  | "AtRisk"
  | "Breached"
  | "Met"
  | "NotConfigured";

export interface IReportDimensionOption {
  readonly key: string;
  readonly label: string;
}

export interface IReportFilterOptions {
  readonly regions: readonly IReportDimensionOption[];
  readonly customers: readonly IReportDimensionOption[];
  readonly projects: readonly IReportDimensionOption[];
  readonly teams: readonly IReportDimensionOption[];
  readonly assignees: readonly IReportDimensionOption[];
  readonly ticketTypes: readonly IReportDimensionOption[];
  readonly severities: readonly IReportDimensionOption[];
  readonly statuses: readonly IReportDimensionOption[];
  readonly slaStatuses: readonly IReportDimensionOption[];
}

export interface IReportSlaRiskRow {
  readonly ticketId: string;
  readonly ticketCode: string;
  readonly summary: string;
  readonly severityKey: string;
  readonly projectCode: string;
  readonly slaStatus: ReportSlaStatusKey;
  readonly remainingMinutes?: number;
  readonly deadlineAt?: string;
}

export type ReportWorkloadGroupKind =
  | "SupportTeam"
  | "Engineer";

export type ReportDurationValue =
  | {
      readonly kind: "value";
      readonly minutes: number;
    }
  | {
      readonly kind: "not-available";
    };

export interface IReportWorkloadRow {
  readonly groupKind: ReportWorkloadGroupKind;
  readonly groupKey: string;
  readonly groupLabel: string;
  readonly assignedCount: number;
  readonly inProgressCount: number;
  readonly waitingCount: number;
  readonly overdueCount: number;
  readonly closedCount: number;
  readonly worklogDuration: ReportDurationValue;
}

export interface IReportDimensionCount {
  readonly key: string;
  readonly label: string;
  readonly count: number;
}

export type ReportCustomerProjectGrain =
  | "Customer"
  | "Project"
  | "CustomerProject";

export interface IReportCustomerProjectMetrics {
  readonly grain: ReportCustomerProjectGrain;
  readonly customerCode?: string;
  readonly projectCode?: string;
  readonly ticketVolume: number;
  readonly slaMetCount: number;
  readonly slaBreachedCount: number;
  readonly slaNotConfiguredCount: number;
  readonly responseTimeMinutes?: number;
  readonly resolutionTimeMinutes?: number;
  readonly topTicketTypes: readonly IReportDimensionCount[];
  readonly topRootCauses: readonly IReportDimensionCount[];
}

export interface IReportSlaTimelineMetrics {
  readonly severityKey: string;
  readonly slaDefinitionKey: string;
  readonly warningCount: number;
  readonly breachCount: number;
  readonly pauseCount: number;
  readonly resumeCount: number;
  readonly escalationCount: number;
}

export interface IReportDrilldownRow {
  readonly ticketId: string;
  readonly ticketCode: string;
  readonly summary: string;
  readonly statusKey: string;
  readonly severityKey: string;
  readonly slaStatus: ReportSlaStatusKey;
  readonly customerCode: string;
  readonly projectCode: string;
  readonly teamKey?: string;
  readonly assigneeEmail?: string;
  readonly createdAt: string;
  readonly closedAt?: string;
}

export type ReportDrilldownPopulation =
  | {
      readonly kind: "Metric";
      readonly metric: ReportMetricKey;
    }
  | {
      readonly kind: "WorkloadEngineer";
      readonly assigneeEmail: string;
    }
  | {
      readonly kind: "CustomerProject";
      readonly customerCode?: string;
      readonly projectCode?: string;
    };
```

Ratio fields chưa nằm trong Phase-0 contract vì `BA-OPEN-08` chưa chốt ratio
key/numerator/denominator. Sau khi BA chốt, contract chỉ thêm đúng ratio được
yêu cầu; giá trị ratio dùng miền `[0, 1]` và UI format phần trăm.

`ReportDrilldownPopulation` là closed `TECH-MIN` descriptor cho ba drill-down
đã được BA nêu: KPI, Engineer và Customer/Project. Nó không chấp nhận raw
OData/filter expression và không tự tạo thêm drill-down khác.

Tài liệu này là snapshot lịch sử của boundary mock-first và đã bị superseded
bởi design REP-0 ngày 2026-07-31. Nó không phải authority cho runtime REP-2;
population canonical được định nghĩa bởi `ReportDetailModels.ts` và contract
REP-2A/plan ba lane hiện hành.

`NotConfigured` là display bucket bắt buộc của Customer/Project report khi
thiếu SLA; design không tự thêm nó thành một SLA Status filter option vì BA
chưa nêu Choice/filter value đó.

Read model không chứa raw SharePoint item, PnP object, OData metadata hoặc model nội bộ của feature nguồn.

### Pagination

```typescript
export interface IReportPageRequest {
  readonly pageSize: number;
  readonly continuationToken?: string;
}

export interface IReportPage<T> {
  readonly items: readonly T[];
  readonly continuationToken?: string;
  readonly totalCount?: number;
}
```

`continuationToken` là opaque với REP UI. Adapter phải áp lại cùng `ReportQuery` khi lấy trang kế tiếp; token không được phép mang hoặc mở rộng Data Scope.

## 12. Repository And Service Ports

```typescript
export interface IReportReadRepository {
  loadFilterOptions(
    query: IReportFilterOptionsQuery
  ): Promise<IReportFilterOptions>;
  loadKpis(query: IReportQuery): Promise<IReportKpis>;
  loadSlaRisk(
    query: IReportQuery,
    limit: number
  ): Promise<readonly IReportSlaRiskRow[]>;
  loadWorkload(query: IReportQuery): Promise<readonly IReportWorkloadRow[]>;
  loadCustomerProject(
    query: IReportQuery
  ): Promise<readonly IReportCustomerProjectMetrics[]>;
  loadSlaTimeline(
    query: IReportQuery
  ): Promise<readonly IReportSlaTimelineMetrics[]>;
  loadDrilldown(
    query: IReportQuery,
    population: ReportDrilldownPopulation,
    page: IReportPageRequest
  ): Promise<IReportPage<IReportDrilldownRow>>;
}
```

Repository chịu trách nhiệm query, pagination, mapping và trả read model. Repository không quyết định user có permission action hay không; service bắt buộc resolve authorization trước khi gọi repository. Repository vẫn phải nhận effective scope để áp filter tại nguồn.

`ReportDashboardService` khởi chạy các widget bằng cùng query nhưng settle độc lập. Một widget lỗi không hủy kết quả widget khác.

## 13. Saved View Contract

Saved View chỉ lưu user intent. Effective permission và Data Scope không được serialize vào `FilterJson`.

```typescript
export type ReportType =
  | "Dashboard"
  | "Workload"
  | "Customer"
  | "SLA";

export interface ISavedReportFilterV1 {
  readonly schemaVersion: 1;
  readonly filter: IReportFilterInput;
}

export interface IReportSavedView {
  readonly id: string;
  readonly viewName: string;
  readonly ownerEmail: string;
  readonly reportType: ReportType;
  readonly filter: ISavedReportFilterV1;
  readonly sharedScope?: string;
}

export interface IReportSavedViewDraft {
  readonly viewName: string;
  readonly reportType: ReportType;
  readonly filter: ISavedReportFilterV1;
  readonly sharedScope?: string;
}

export interface ISavedViewRepository {
  listVisible(
    access: IReportAccessContext
  ): Promise<readonly IReportSavedView[]>;
  getById(id: string): Promise<IReportSavedView | undefined>;
  create(
    ownerEmail: string,
    draft: IReportSavedViewDraft
  ): Promise<IReportSavedView>;
  update(view: IReportSavedView): Promise<IReportSavedView>;
}
```

Rules:

- `viewName` duy nhất theo owner.
- Owner email được normalize lowercase.
- Chỉ owner sửa view cá nhân.
- Share cần permission theo `REP-FR-09`/`REP-BR-09`; mock resolve
  `SavedViewShare`, còn action code production chờ `BA-OPEN-02`.
- `sharedScope` là metadata chia sẻ theo contract SRS; không phải effective scope snapshot.
- Khi mở view, service parse schema version, sanitize filter, resolve quyền hiện tại rồi tạo query mới.
- Giá trị dimension không còn hợp lệ bị loại và trả warning an toàn cho UI.
- Filter hỏng hoặc schema version không hỗ trợ không được gửi xuống repository.
- `ReportSavedViewService` kiểm tra owner/share permission trước mutation; repository không tự suy ra permission từ field owner.
- Owner khi create lấy từ current access context, không nhận từ UI. Update phải giữ owner của bản ghi đã load thay vì tin owner trong request.

## 14. Export Contract

```typescript
export type ReportExportFormat = "CSV" | "Excel";

export interface IReportExportRequest {
  readonly reportType: ReportType;
  readonly format: ReportExportFormat;
}

export interface IReportExportArtifact {
  readonly fileName: string;
  readonly mimeType: string;
  readonly content: Uint8Array;
}

export interface IReportExportPort {
  countRows(
    query: IReportQuery,
    reportType: ReportType
  ): Promise<number>;
  createSynchronous(
    query: IReportQuery,
    request: IReportExportRequest
  ): Promise<IReportExportArtifact>;
}
```

`ReportExportService`:

1. Resolve `report.export`.
2. Dùng cùng normalized filter với màn hình.
3. Tạo effective query bằng scope hiện tại.
4. Count row trước khi export.
5. Áp synchronous row limit được inject bằng config.
6. Trả outcome yêu cầu thu hẹp filter hoặc background export nếu vượt giới hạn.

Không hard-code row limit production trong Phase 0 vì SRS chưa quy định con số. Test inject limit nhỏ để xác minh behavior.

Phase 0 định nghĩa port và mock behavior cho CSV/Excel. PDF, print-friendly view và Power Automate thuộc phase sau. Export không được chấp nhận scope do UI hoặc Saved View truyền vào.

Mock CSV/Excel chỉ dùng fixture projection để kiểm thử port. Dataset/cột/thứ
tự cột production và cách hiểu row count theo ReportType là `BA-OPEN-16`;
Phase 0 không biến toàn bộ read-model fields thành schema export BA.

## 15. Data Flow

### Dashboard/report load

```text
User applies filter
  → ViewModel creates request generation
  → ReportQueryService resolves DashboardRead capability
  → Filter options and user filter are normalized
  → Immutable ReportQuery is created
  → Widget calls use the same ReportQuery
  → Repository applies filter AND effective scope at source
  → REP read models return to independent widget states
```

### Drill-down

```text
Selected KPI/chart
  → Reuse the exact ReportQuery snapshot
  → Add only a closed ReportDrilldownPopulation
  → Load paged Ticket rows
```

Drill-down không dựng lại filter từ UI labels và không nhận scope mới. Tổng tập drill-down phải giải thích được KPI nguồn trong cùng query/timezone.

### Saved View restore

```text
Load FilterJson
  → Parse supported schema
  → Sanitize persisted user filter
  → Resolve current authorization and Data Scope
  → Create a new ReportQuery
```

### Export

```text
Current ReportQuery intent
  → Re-resolve report.export
  → Rebuild effective query with current scope
  → Count rows
  → Export or return limit outcome
```

## 16. Error Handling

```typescript
export type ReportErrorCode =
  | "FORBIDDEN"
  | "INVALID_FILTER"
  | "INVALID_SAVED_VIEW"
  | "QUERY_FAILED"
  | "EXPORT_LIMIT_EXCEEDED";
```

| Trường hợp | Behavior |
| --- | --- |
| Không có action/scope | Dừng trước repository; page/action hiển thị forbidden, không retry |
| Filter không hợp lệ | Hiển thị field-level validation; không phát query |
| Một widget query lỗi | Chỉ widget đó error/retry; widget khác giữ kết quả |
| Không có dữ liệu | KPI `0` hoặc empty state |
| Filter đổi khi request cũ chạy | ViewModel bỏ response có generation cũ |
| Saved View có value lỗi thời | Loại value, trả warning, tính lại scope |
| Saved View hỏng | Không query; báo view không sử dụng được |
| Export vượt limit | Không tạo file sync; yêu cầu thu hẹp hoặc background |
| Raw adapter exception | Service map sang error code/message an toàn |

Service không đưa raw SharePoint/OData error hoặc stack trace ra UI.

## 17. Mock Fixtures

Bộ fixture Phase 0 phải có:

- Ít nhất hai Region, Team, Customer và Project.
- Nhiều Assignee và principal có scope khác nhau.
- Scope `All`, `Region`, `SupportTeam`, `Project`, `Customer`, `Own`,
  `Assigned`, `Participating` và deny.
- Ticket thuộc nhiều TicketType, Severity, status và SLA status.
- Các aggregate group New, Open, In Progress, Waiting, Resolved, Closed và Cancelled/Soft Deleted.
- SLA On Track, At Risk, Breached, Met, Not Configured và timeline warning/pause/resume/escalation.
- Ticket unassigned.
- Worklog có duration, thiếu duration và nhiều activity trên một Ticket.
- Customer/Project có và không có SLA.
- Dữ liệu sát ranh giới ngày/timezone.
- Dữ liệu ngoài scope có cùng dimension/filter với dữ liệu trong scope để phát hiện leakage.

Fixture phải deterministic; không dùng current clock hoặc random value trong test. Default date range test nhận clock/timezone được inject.

## 18. Testing Strategy

### Phase 0 completion tests

1. Domain unit tests cho filter normalization, date half-open interval, scope composition và Saved View policy.
2. Metric unit tests cho rule BA đã khóa như Open/Waiting; KPI chạm BA-OPEN chỉ
   dùng fixture facts và có guard test không chứa production algorithm.
3. Service tests chứng minh authorization chạy trước repository.
4. Service tests chứng minh deny không gọi repository.
5. Reusable contract suite cho `IReportReadRepository`.
6. Contract suite chạy với `MockReportReadRepository`.
7. Consistency tests giữa KPI và drill-down trên cùng fixture/query.
8. Security tests cho toàn bộ Data Scope chuẩn.
9. Saved View tests chứng minh effective scope không được lưu và luôn được tính lại.
10. Export tests cho action, row count, same-query semantics và injected limit.
11. Public API/type tests bảo đảm `reporting` không import feature nguồn.

### Tests planned for later phases

- ViewModel/component loading, empty, partial error, retry và stale response: REP-1 đến REP-3.
- Responsive checkpoints mobile `<= 768px`, tablet `769–1024px`, desktop `>= 1025px`: phase tạo UI tương ứng.
- SharePoint adapter contract suite, OData query và pagination: REP-4.
- Cross-module authorization, export leakage và production-like integration: REP-4.

## 19. SharePoint Integration Constraints For REP-4

Phase 0 contract phải cho phép REP-4 đáp ứng:

- Xác minh internal field name thay vì suy ra từ display name.
- Query dùng indexed filter và default 30 ngày.
- Không dùng OData `ne` trên list lớn.
- Không đặt `$top >= 5000`.
- Đi tiếp bằng `nextLink`/continuation token.
- Không full scan list trên client.
- Chỉ select field cần thiết và tránh lookup/user expansion sâu.
- Dùng `TSS_ReportSummary`, Power BI hoặc background aggregation khi dữ liệu vượt ngưỡng.
- Ticket report dùng snapshot `CustomerCode`, `ProjectCode` và SLA snapshot/event để bảo toàn lịch sử.

## 20. Migration Of Existing Operations Dashboard

Phase 0 không xóa hoặc thay route dashboard hiện tại.

Trong REP-1:

1. Chuyển công thức phù hợp từ `OperationsMetricsService` sang REP policy sau khi đối chiếu SRS.
2. Không tái sử dụng công thức `activeTicketCount` nếu còn loại `Resolved` trái `REP-BR-03`.
3. Thay `ISupportAccess` bằng REP-owned authorization port/access context.
4. Thay `ITicketQueueDataSource` adapter bằng REP-owned read repository.
5. Composition chỉ đăng ký một dashboard route trong suốt migration.
6. Chỉ retire implementation cũ sau khi đạt parity và test pass; không duy trì hai dashboard độc lập.

## 21. Phase 0 Completion Gate

REP Phase 0 hoàn tất khi:

- `reporting` có public contracts đã mô tả trong design.
- Không có direct feature dependency từ REP sang ADM/TKT/SLA/MDM/FRM.
- Mock authorization/read/Saved View/export adapters chạy được.
- Fixture bao phủ toàn bộ Data Scope chuẩn, gồm `SupportTeam`.
- KPI/filter/scope/drill-down semantics đã khóa có test; timezone và các
  BA-OPEN có fixture/guard test, không có production formula.
- Mock repository vượt reusable contract suite.
- Saved View không persist effective scope.
- Export re-resolve quyền và dùng same-query semantics.
- Không có UI hoặc SharePoint implementation ngoài phạm vi.
- TypeScript, lint và test liên quan pass.
- Không thêm dependency hoặc thay build tool.

## 22. Risks And Controls

| Rủi ro | Kiểm soát |
| --- | --- |
| Mock contract khác dữ liệu thật | Reusable adapter contract suite và REP-4 mapping tests |
| Data Scope chỉ lọc trên client | Repository bắt buộc nhận effective query và Phase 4 query tại nguồn |
| KPI không khớp drill-down | Same-query snapshot và consistency tests |
| Status nguồn khác aggregate REP | Adapter mapping sang stable report keys/groups |
| Saved View khôi phục quyền cũ | Không persist scope; re-resolve mỗi lần mở |
| Export rò dữ liệu | Re-resolve `report.export`, count/export bằng current scope |
| Widget lỗi làm hỏng dashboard | Independent widget state và retry |
| Hai dashboard cùng tồn tại | Một composition route; migrate rồi retire sau parity |
| Scope Support Team bị bỏ sót | `SupportTeam` nằm trong contract, fixtures và security tests |
| Dữ liệu lớn làm full scan | Indexed query, pagination, summary/background gate |

## 23. Handoff To Planning

Sau khi người dùng review và duyệt bản audit này, implementation plan REP-0
hiện có phải được regenerate; không được vá rời rạc rồi thực thi. Plan mới
phải:

- dùng test-driven tasks;
- có `BA Trace` cho từng task;
- dùng `ReportCapability` và `SupportTeam` đúng design đã audit;
- gắn `STOP` tại
  `BA-OPEN-01/02/03/04/13/14/15/16/17` thay vì tự chọn behavior;
- nêu exact file paths và symbols;
- tạo contract trước mock adapters;
- không triển khai UI hoặc SharePoint adapter;
- không sửa `operationsDashboard` trong Phase 0;
- có verification command và expected outcome cho từng task;
- giữ mọi thay đổi trong worktree, không tự stage/commit/push.
