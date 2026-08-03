# REP Phase 0 — SharePoint On-Demand Summary Design

> **Date:** 2026-07-31
> **Design status:** Approved
> **Execution status:** No implementation has started
> **Module:** REP — Dashboard và Báo cáo
> **Supersedes:** `2026-07-29-rep-phase-0-contract-foundation-design.md`

## 1. Executive Summary

REP-0 xây nền Dashboard báo cáo bằng dữ liệu SharePoint thật. Runtime không dùng
mock adapter. Người dùng có quyền vào Dashboard được cấp Data Scope `All`, xem
toàn bộ dữ liệu REP và có thể bấm **Tính lại báo cáo** để SPFx:

1. đọc Ticket, SLA và Activity thật theo query hiện tại;
2. dựng trạng thái Ticket tại cuối kỳ;
3. tính KPI;
4. lưu kết quả hoàn chỉnh vào `TSS_ReportSummary`;
5. tải lại Dashboard từ cache vừa cập nhật.

Dashboard mặc định dùng 30 ngày lịch hoàn tất gần nhất và timezone
`Asia/Ho_Chi_Minh` (UTC+7). Kết quả cache được nhận diện bằng `CacheKey`
deterministic, không filter trên `MetricJson`.

Luồng trách nhiệm:

```text
Page/Component
  → ViewModel
    → Report Service
      → REP policy/reconstructor
        → SharePoint Report Repository
          ├── TSS_Tickets
          ├── TSS_TicketSLA
          ├── TSS_TicketSLAEvents
          ├── TSS_TicketActivities
          └── TSS_ReportSummary
```

## 2. Authority And Evidence

### 2.1. SRS requirements

Thiết kế tuân theo các yêu cầu sau trong SRS hợp nhất:

- mọi query phải qua RBAC và Data Scope;
- `REP-FR-01`: KPI mặc định 30 ngày, Data Scope và indexed filters;
- `REP-FR-02`: filter time/dimension phải dùng nhất quán cho toàn báo cáo;
- `REP-FR-03`: drill-down giữ cùng filter, timezone và Data Scope;
- `REP-FR-10`: dùng index, pagination và summary; không full-client
  aggregation vượt ngưỡng;
- `REP-BR-01`: KPI, list và export chỉ dùng dữ liệu được phép xem;
- `REP-BR-02`: mặc định 30 ngày gần nhất hoặc kỳ hiện tại;
- `REP-BR-03`: Open loại Closed, Cancelled và Soft Deleted;
- `REP-BR-04`: SLA lấy từ Ticket SLA snapshot/event;
- `REP-BR-05`: drill-down giải thích được KPI nguồn;
- `REP-BR-07`: timezone phải được thống nhất;
- `REP-BR-08`: không full scan list lớn trên client.

Các quyết định được người dùng chốt cho REP-0:

- chọn mặc định **30 ngày lịch hoàn tất gần nhất** để `toExclusive` không nằm
  trong tương lai và một query key ổn định trong suốt ngày hiện tại;
- dùng timezone cố định **UTC+7 / `Asia/Ho_Chi_Minh`**;
- mọi người đã được phép vào Dashboard nhận Data Scope `All`;
- mọi người dùng Dashboard được bấm **Tính lại báo cáo**;
- summary được tính theo query/filter hiện tại;
- producer chạy theo thao tác người dùng trong SPFx, không phải background job;
- `Critical`, `Unassigned` và `At Risk` là tập con của Open cuối kỳ;
- `Breached` là sự kiện xảy ra trong kỳ;
- thêm `CacheKey` và lease hai phút vào `TSS_ReportSummary`;
- áp work budget 5.000 Ticket, 25.000 related rows và 60 giây.

### 2.2. Verified SharePoint state

Snapshot metadata ngày 2026-07-29 xác nhận list `TSS_ReportSummary` tồn tại tại
TSS site với hai field nghiệp vụ:

| Internal name | Type | Required | Indexed |
| --- | --- | --- | --- |
| `PeriodKey` | Text | Yes | Yes |
| `MetricJson` | Note | Yes | No |

`MetricJson` là Multiple lines of text và tiếp tục không được index. Query cache
phải dùng field Text được index.

Snapshot metadata mới ngày 2026-07-31 và xác nhận tenant của người dùng ghi
nhận các prerequisite lịch sử sau:

| List | Internal name | Type | Required | Indexed |
| --- | --- | --- | --- | --- |
| `TSS_TicketActivities` | `TicketId` | Lookup → `TSS_Tickets.TicketCode` | Yes | Yes |
| `TSS_TicketActivities` | `ActivityType` | Choice | Yes | Yes |
| `TSS_TicketActivities` | `OccurredAt` | DateTime | Yes | Yes |
| `TSS_TicketActivities` | `PreviousValueJson` | Note | No | No |
| `TSS_TicketActivities` | `NewValueJson` | Note | No | No |
| `TSS_TicketSLAEvents` | `TicketId` | Lookup → `TSS_Tickets.TicketCode` | Yes | Yes |
| `TSS_TicketSLAEvents` | `TicketSLAId` | Lookup → `TSS_TicketSLA.Title` | Yes | Yes |
| `TSS_TicketSLAEvents` | `EventType` | Choice | Yes | Yes |
| `TSS_TicketSLAEvents` | `OccurredAt` | DateTime | Yes | Yes |

Hai field JSON là payload đọc sau khi query event và không được dùng trong
`$filter` hoặc `$orderby`. `OccurredAt` là indexed date boundary chính cho các
query lịch sử. Metadata xuất ngay sau khi thay đổi Required có thể chưa phản
ánh index đang được SharePoint xây; tenant operator đã xác nhận việc đánh index
hoàn tất và acceptance vẫn phải kiểm tra lại bằng REST trước khi cutover.

### 2.3. Inspected code patterns

- `src/core/repositories/ListRepository.ts` đã hỗ trợ SharePoint CRUD,
  `nextLink` và page traversal.
- Các repository feature hiện tại kế thừa `ListRepository` và nhận
  `WebPartContext`.
- `operationsDashboard` hiện phụ thuộc trực tiếp `supportAccess` và tổng hợp
  ticket phía client bằng contract cũ.
- `platformModule.tsx` đang compose route Dashboard với runtime hiện tại.

GitNexus không có index mới cho worktree `ctin-tss-rep`. Index `ctin-srm` không
chứa các symbol Dashboard hiện tại; vì vậy dependency của Dashboard được xác
minh bằng source/test trực tiếp. `ListRepository` là shared hub có blast radius
cao, nên REP-0 không sửa public API của lớp này.

## 3. Goals

- Tạo bounded feature `src/features/reporting/`.
- Đọc và ghi SharePoint thật trong REP runtime.
- Tạo `ReportQuery` immutable cho date range, timezone và dimension filters.
- Dựng lịch sử trạng thái Ticket chính xác tại cuối kỳ.
- Tính KPI theo semantics đã duyệt.
- Cache kết quả chính xác theo query trong `TSS_ReportSummary`.
- Ngăn hai người tính trùng cùng `CacheKey`.
- Không ghi summary một phần khi lỗi, timeout hoặc cancel.
- Giữ cache thành công gần nhất khi refresh thất bại.
- Cho phép drill-down sau này dùng cùng query và giải thích được KPI.
- Giữ tương thích SPFx 1.20, React 17, TypeScript 4.7 và Fluent UI v8.

## 4. Out Of Scope

- Scheduled/background producer trong SPFx.
- Power Automate, Azure Function hoặc Power BI producer.
- Full Dashboard filter panel, chart và drill-down table của REP-1/REP-2.
- Workload, Customer/Project, SLA timeline UI hoàn chỉnh.
- Saved View và export.
- Ghi hoặc sửa Ticket, SLA, SLA Event hay Activity.
- Xóa feature `operationsDashboard` cũ.
- Sửa public API của `ListRepository`.
- Thêm runtime dependency mới.
- Merge/cherry-pick source ADM đang phát triển ở worktree khác.

REP-0 được phép tạo shell Dashboard tối thiểu gồm KPI, trạng thái cache, thời
điểm cập nhật và nút **Tính lại báo cáo**. Dimension filter UI đầy đủ thuộc
REP-1, nhưng query/cache contract trong REP-0 phải sẵn sàng nhận filter đó.

### 4.1. Downstream REP-2 Population Authority

REP-0 không triển khai drill-down, nhưng contract population downstream phải
theo runtime hiện hành. Nguồn canonical là
`src/features/reporting/domain/models/ReportDetailModels.ts` cùng contract
REP-2A hiện hành, không phải design mock-first cũ:

```typescript
type ReportDrilldownPopulation =
  | { readonly kind: "Metric"; readonly metric: ReportMetricKey }
  | { readonly kind: "WorkloadEngineer"; readonly assigneeEmail: string }
  | {
      readonly kind: "CustomerProject";
      readonly customerCode?: string;
      readonly projectCode?: string;
    };
```

`CustomerProject` sau normalize phải có ít nhất một trong `customerCode` hoặc
`projectCode`; population này không hỗ trợ `severityKey`. Đây là rebaseline
theo runtime plan ba lane đã được duyệt, không bổ sung semantics BA mới.

`2026-07-29-rep-phase-0-contract-foundation-design.md` là tài liệu lịch sử đã
superseded và không có authority đối với runtime REP-2. Nó chỉ giải thích bối
cảnh thiết kế ban đầu và không được dùng để override model, REP-2A contract
hoặc plan hiện hành.

## 5. Target Architecture

```text
src/features/reporting/
├── domain/
│   ├── models/
│   │   ├── ReportAccess.ts
│   │   ├── ReportFilter.ts
│   │   ├── ReportQuery.ts
│   │   ├── ReportMetrics.ts
│   │   └── ReportSummary.ts
│   └── policies/
│       ├── ReportFilterPolicy.ts
│       ├── ReportMetricPolicy.ts
│       └── ReportStateReconstructor.ts
├── repositories/
│   ├── interfaces/
│   │   └── IReportRepository.ts
│   ├── SharePointReportRepository.ts
│   ├── ReportSharePointMapper.ts
│   └── reportSharePointSchema.ts
├── services/
│   ├── ReportQueryService.ts
│   ├── ReportDashboardService.ts
│   ├── ReportRebuildService.ts
│   └── ReportSummarySerializer.ts
├── viewmodels/
│   └── useReportDashboardVM.ts
├── components/
│   ├── ReportKpiGrid.tsx
│   ├── ReportBuildStatus.tsx
│   └── ReportRebuildAction.tsx
├── pages/
│   └── ReportDashboardPage.tsx
└── index.ts
```

Chỉ tạo folder khi có file thực tế. File đạt khoảng 250 dòng hoặc có nhiều nhóm
trách nhiệm phải được đánh giá tách theo trách nhiệm.

### 5.1. Responsibilities

| Unit | Responsibility |
| --- | --- |
| `ReportQueryService` | Normalize query, timezone và filter; tạo `CacheKey` |
| `SharePointReportRepository` | Query, page, map và ghi summary |
| `ReportStateReconstructor` | Dựng status/SLA snapshot tại cuối kỳ từ history |
| `ReportMetricPolicy` | Tính KPI thuần từ normalized facts |
| `ReportRebuildService` | Lease, work budget, progress, cancel và commit result |
| `ReportSummarySerializer` | Version, validate, serialize/deserialize `MetricJson` |
| `useReportDashboardVM` | Điều phối state UI và retry/cancel |

`SharePointReportRepository` được phép kế thừa hoặc compose
`ListRepository`. Conditional ETag update phục vụ lease được triển khai trong
feature repository, không mở rộng public API của core repository.

## 6. Authorization And Data Scope

REP vẫn giữ contract Data Scope. Quyết định “mọi người xem hết” được biểu diễn
bằng:

```text
Dashboard admission = allowed
Report access scope = All
Summary rebuild      = allowed
```

Điều này chỉ áp dụng cho REP:

- mọi Dashboard user xem toàn bộ Region, Support Team, Project, Customer và
  Ticket trong báo cáo;
- Region/Team/Customer/Project trên UI là user filter, không phải giới hạn
  quyền;
- các màn hình Ticket/ADM khác giữ policy hiện tại;
- REP không xóa Data Scope contract và không dùng URL/filter để tạo scope;
- design không tự đặt một production Permission Action code mới.

Composition root phải truyền access context đã được admission gate xác nhận.
REP service không nhận scope từ query string hoặc Saved View.

Mọi Dashboard user cần quyền SharePoint đọc các source list và quyền ghi
`TSS_ReportSummary`. SharePoint site permission là điều kiện truy cập nhưng
không thay thế admission gate của ứng dụng.

## 7. Report Query Contract

```typescript
interface IReportDateRange {
  readonly fromInclusive: string;
  readonly toExclusive: string;
  readonly timeZone: "Asia/Ho_Chi_Minh";
}

interface IReportFilter {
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

interface IReportQuery {
  readonly dateRange: IReportDateRange;
  readonly scope: { readonly all: true };
  readonly filter: IReportFilter;
}
```

Normalization:

- mặc định 30 ngày lịch hoàn tất gần nhất theo UTC+7;
- `fromInclusive < toExclusive`;
- UI boundary dùng UTC+7; REST boundary chuyển sang UTC;
- trim/lowercase email;
- trim key/code;
- loại giá trị rỗng và trùng;
- sort mọi mảng trước khi serialize;
- cache key bao gồm schema version, UTC range, timezone, scope và filter;
- không bao gồm display label hoặc thứ tự người dùng chọn.

`CacheKey` có dạng `REP1:<sha256-hex>` và nằm trong giới hạn Text 255 ký tự.

## 8. Time And KPI Semantics

Khoảng báo cáo dùng half-open interval:

```text
[fromInclusive, toExclusive)
```

Ví dụ báo cáo 01/07–31/07 UTC+7:

```text
fromInclusive = 2026-06-30T17:00:00Z
toExclusive   = 2026-07-31T17:00:00Z
```

### 8.1. Event metrics

| Metric | Rule |
| --- | --- |
| `New` | Ticket Created nằm trong kỳ |
| `Resolved` | Ticket transition vào Resolved nằm trong kỳ |
| `Closed` | ClosedAt/Close event nằm trong kỳ |
| `Breached` | Distinct Ticket có SLA breach event nằm trong kỳ |

### 8.2. End-of-period snapshot metrics

| Metric | Rule tại `toExclusive` |
| --- | --- |
| `Open` | Chưa Closed, Cancelled hoặc Soft Deleted |
| `InProgress` | Open và status In Progress |
| `Waiting` | Open và status Waiting |
| `Critical` | Open và Severity Critical |
| `Unassigned` | Open và Primary Assignee rỗng |
| `AtRisk` | Open và SLA snapshot/status At Risk |

Một Ticket có thể thuộc nhiều event metric trong cùng kỳ. Không cộng các KPI để
suy ra tổng Ticket.

Kỳ lịch sử phải dựng status/SLA tại `toExclusive` bằng event/activity. Không
dùng status hiện tại để suy ngược kỳ đã qua.

## 9. SharePoint Schema

### 9.1. Existing fields

| Internal name | Type | Required | Indexed | Purpose |
| --- | --- | --- | --- | --- |
| `PeriodKey` | Text | Yes | Yes | Ngày cuối kỳ `YYYY-MM-DD` |
| `MetricJson` | Note | Yes | No | Versioned result payload |

### 9.2. Required REP-0 additions

| Internal name | Type | Required | Indexed/unique | Purpose |
| --- | --- | --- | --- | --- |
| `CacheKey` | Text | Yes | Indexed + unique | Exact normalized query |
| `BuildStatus` | Choice | Yes | No | Ready/Calculating/Failed |
| `BuildLeaseUntil` | DateTime | No | No | Lease expiry |
| `BuildOwnerEmail` | Text | No | No | Current lease owner |

`MetricJson` không được dùng trong `$filter`, `$orderby` hoặc uniqueness check.
Lookup cache dùng:

```text
$select=Id,CacheKey,PeriodKey,MetricJson,BuildStatus,
        BuildLeaseUntil,BuildOwnerEmail,Modified,Editor
$filter=CacheKey eq '<escaped-cache-key>'
$top=1
```

### 9.3. Existing-item migration

Snapshot hiện có hai item, vì vậy migration không được bật Required/Unique trước
khi xử lý dữ liệu cũ:

1. tạo `CacheKey` dạng optional Text;
2. backfill mỗi item cũ bằng khóa không trùng `LEGACY:<ItemId>`;
3. tạo index và bật unique constraint cho `CacheKey`;
4. chuyển `CacheKey` thành required;
5. tạo `BuildStatus` với default `Ready`, rồi backfill item cũ;
6. tạo `BuildLeaseUntil` và `BuildOwnerEmail` dạng optional;
7. xác minh query theo `CacheKey` trả tối đa một item.

Migration không tự xóa hoặc diễn giải lại `MetricJson` cũ. Cache legacy không
khớp query key mới và sẽ không được Dashboard dùng.

### 9.4. Source history contract

REP chỉ đọc source history:

- status activity có `ActivityType=Status`, `TicketId`, `OccurredAt`,
  `PreviousValueJson` và `NewValueJson`;
- hai JSON status dùng object có property `status`, ví dụ
  `{"status":"In Progress"}`;
- SLA event có `TicketId`, `TicketSLAId`, `EventType` và `OccurredAt`;
- source writer của TKT/SLA chịu trách nhiệm append event đầy đủ; REP không sửa
  hoặc bù dữ liệu lịch sử thiếu;
- row thiếu Ticket, thời điểm hoặc status payload bắt buộc làm rebuild thất bại
  với lỗi schema rút gọn, không được bỏ qua để tạo KPI có vẻ hợp lệ.

## 10. MetricJson Contract

```json
{
  "schemaVersion": 1,
  "query": {
    "fromInclusive": "2026-06-30T17:00:00Z",
    "toExclusive": "2026-07-31T17:00:00Z",
    "timeZone": "Asia/Ho_Chi_Minh",
    "scope": { "all": true },
    "filters": {}
  },
  "result": {
    "generatedAt": "2026-07-31T08:20:00Z",
    "sourceCounts": {
      "tickets": 2100,
      "relatedRows": 15600
    },
    "metrics": {
      "new": 320,
      "open": 540,
      "inProgress": 210,
      "waiting": 42,
      "resolved": 275,
      "closed": 260,
      "critical": 18,
      "unassigned": 25,
      "atRisk": 14,
      "breached": 9
    }
  }
}
```

Seed item phục vụ lần acquire lease đầu tiên dùng cùng envelope nhưng
`result: null`. Giá trị null chỉ hợp lệ khi `BuildStatus` là `Calculating` hoặc
`Failed` và item chưa từng có kết quả Ready.

Deserializer phải từ chối:

- JSON không parse được;
- `schemaVersion` không hỗ trợ;
- query trong payload không khớp cache key/query hiện tại;
- metric âm, không hữu hạn hoặc sai type;
- Ready item có `result: null`;
- result không null nhưng thiếu timestamp, source count hoặc metric bắt buộc.

Payload hỏng là `CACHE_INVALID`, không được chuyển thành KPI 0.

## 11. Read And Rebuild Flow

### 11.1. Dashboard load

```text
Normalize query
  → Build CacheKey
    → Read summary by CacheKey
      → Ready: show metrics
      → Calculating: show previous metrics + calculating state
      → Failed: show previous metrics + stale warning
      → Missing/invalid: show empty/error state
```

### 11.2. Acquire lease

Lease dài tối đa hai phút:

1. đọc item và ETag bằng `CacheKey`;
2. nếu chưa có, tạo seed item có `CacheKey` unique, `BuildStatus=Calculating`
   và envelope `result: null`;
3. nếu create gặp unique conflict, đọc item vừa được request khác tạo;
4. nếu lease còn hiệu lực, trả `BUILD_IN_PROGRESS`;
5. nếu Ready, Failed hoặc lease hết hạn, conditional update bằng ETag:
   `BuildStatus=Calculating`, `BuildLeaseUntil=now+2m`,
   `BuildOwnerEmail=current user`;
6. ETag conflict khiến request reload state thay vì ghi đè lock.

Seed item không được hiển thị thành KPI 0. Cache thành công cũ vẫn nằm trong
`MetricJson.result` khi một lượt rebuild mới đang chạy.

### 11.3. Fetch and calculate

Page size là 500. Repository:

- dùng internal field name đã xác minh;
- `$select` tối thiểu;
- dùng indexed date/equality filter;
- không dùng OData `ne`;
- đi tiếp bằng `nextLink`;
- không `$top >= 5000`;
- không expand lookup/person sâu trong query lớn.

Progress stages:

1. Validate query.
2. Load Ticket.
3. Load SLA/SLA Event.
4. Load Activity.
5. Reconstruct end-of-period state.
6. Calculate metrics.
7. Validate result.
8. Save summary.

### 11.4. Work budget

Mỗi rebuild có giới hạn:

| Budget | Limit |
| --- | ---: |
| Ticket rows | 5.000 |
| Combined SLA/Event/Activity rows | 25.000 |
| Elapsed time | 60 seconds |
| REST page size | 500 |
| Lease | 2 minutes |

Vượt budget trả lỗi có hướng dẫn thu hẹp ngày/filter. Không ghi result mới.

### 11.5. Commit result

Chỉ sau khi fetch, reconstruct, calculate và validate đều thành công:

1. conditional update item đang giữ lease;
2. thay `MetricJson`;
3. đặt `PeriodKey` bằng ngày cuối kỳ;
4. đặt `BuildStatus=Ready`;
5. xóa lease owner/expiry;
6. reload cache và hiển thị `Modified`/`Editor`.

## 12. Error, Cancel And Concurrency

| Error | Behavior |
| --- | --- |
| Query invalid | Không gọi SharePoint; hướng dẫn sửa filter/date |
| Forbidden | Không đọc source hoặc ghi summary |
| Build already running | Dùng cache cũ; thông báo người khác đang tính |
| Budget exceeded | Abort, giữ cache cũ, yêu cầu thu hẹp |
| Timeout/cancel | Abort remaining request; không commit result |
| SharePoint page error | Không dùng partial collection |
| Mapping/schema error | Dừng với field/list context đã rút gọn |
| Cache invalid | Không hiện KPI 0; cho phép rebuild |
| ETag conflict | Reload item; không force overwrite |

Khi lỗi:

- giữ `MetricJson` thành công gần nhất;
- đặt `BuildStatus=Failed`;
- xóa lease owner/expiry;
- UI hiển thị cache cũ với stale warning;
- lần build đầu tiên lỗi hiển thị error/empty state;
- không ghi dữ liệu nhạy cảm vào console/toast.

## 13. UI Contract

Shell REP-0 gồm:

- default 30-day date range;
- KPI grid;
- last generated time;
- cache/build status;
- primary action **Tính lại báo cáo**;
- progress/cancel affordance;
- retry/error/empty state.

Theo rule UI của dự án:

- action button dùng Fluent UI v8 `PrimaryButton`, nền xanh đậm, chữ/icon trắng,
  có hover/focus/disabled rõ ràng;
- không dùng pastel cho action;
- Ready/Calculating/Failed là pill status badge nhẹ;
- một widget lỗi không làm khóa toàn Dashboard.

Responsive checkpoints:

| Breakpoint | Expected layout |
| --- | --- |
| Mobile `<=768px` | KPI cards stack, action full-width, progress dễ đọc |
| Tablet `769–1024px` | KPI grid hai cột, action/status cùng toolbar khi đủ chỗ |
| Desktop `>=1025px` | KPI grid nhiều cột, action/status trên header row |

Không khai báo React component bên trong component khác.

## 14. Testing Strategy

### 14.1. Domain tests

- default 30-day range and UTC+7 boundaries;
- normalization removes empty/duplicate values and sorts arrays;
- equivalent filters create the same `CacheKey`;
- different range/filter/schema version creates a different `CacheKey`;
- event and snapshot KPI semantics;
- historical status reconstruction;
- Open exclusion for Closed/Cancelled/Soft Deleted;
- Critical/Unassigned/AtRisk subset of Open;
- Breached remains counted after Ticket later closes;
- malformed cache payload rejected.

### 14.2. Repository tests

- exact list titles/internal fields;
- minimal select and indexed filters;
- OData escaping;
- 500-row page and `nextLink`;
- lookup/person/choice/date mapping;
- cache read/upsert by indexed `CacheKey`;
- seed-item creation and unique conflict;
- ETag lease acquire/release/conflict/expiry;
- no source-list write.

Tests stub the SharePoint boundary. Stub/test fixture không phải runtime mock
adapter và không thay thế tenant acceptance.

### 14.3. Service tests

- progress stage order;
- 5.000/25.000/60-second budgets;
- cancel/timeout/page failure do not commit;
- stale cache preserved on failure;
- first build failure does not show zeros;
- second concurrent request gets `BUILD_IN_PROGRESS`;
- only complete validated result becomes Ready.

### 14.4. UI tests

- loading, empty, ready, calculating, stale and failed;
- primary action/disabled/cancel/retry behavior;
- independent widget state;
- mobile/tablet/desktop layout checkpoints;
- action button and status badge remain visually distinct.

### 14.5. Tenant acceptance

Before REP-0 completion:

1. verify physical field types/internal names/index/unique settings;
2. run a bounded 30-day source query with actual `nextLink`;
3. create/read/update one prefixed acceptance cache item;
4. verify two competing leases produce one owner;
5. compare KPI with direct drill-down for the same query;
6. confirm REP never writes Ticket/SLA/Event/Activity.

Tenant acceptance data must use an agreed non-production or clearly prefixed
test key and follow cleanup policy approved for that tenant.

## 15. Migration And Composition

- Compose `ReportDashboardPage` at the existing Dashboard route.
- Pass WebPart context/repository and admitted access at composition boundary.
- Do not import ADM/TKT/SLA implementation internals into `reporting`.
- Source list mapping stays inside REP repository/mapper.
- Do not delete `operationsDashboard` in REP-0; stop composing it only after the
  new page passes acceptance.
- Do not edit the ADM worktree or bring ADM commits into REP.

Downstream REP-1–REP-4 specs were written against the superseded mock-first
boundary. They require review before implementation:

- REP-1 should extend the new query/cache shell with dimension filter UI;
- REP-2 drill-down must query source lists with the exact cached query;
- REP-3 export/Saved View must preserve query normalization and Data Scope All;
- REP-4 no longer owns initial SharePoint read/cache integration, but still owns
  broader cutover, performance hardening and any future background producer.

## 16. Completion Gate

REP-0 is complete only when:

- approved SharePoint schema additions exist on the target tenant;
- real repository reads all required source lists and writes only summary;
- default 30-day Dashboard loads from cache;
- rebuild action calculates and commits a complete result;
- KPI semantics and historical reconstruction tests pass;
- work budgets, cancel and stale-cache behavior pass;
- lease prevents duplicate rebuild for one `CacheKey`;
- cache KPI matches direct source drill-down for the same query;
- responsive checkpoints pass at all three breakpoints;
- TypeScript/SPFx build, focused REP tests and full test suite pass;
- no dependency or lockfile change is introduced;
- no file is staged, committed or pushed automatically.

## 17. Risks And Controls

| Risk | Control |
| --- | --- |
| Browser aggregation becomes too large | Work budget, pagination, abort and narrow-filter guidance |
| Historical snapshot is wrong | Event-based reconstructor and deterministic fixtures |
| Cache collision or duplicate | Versioned SHA-256 key plus SharePoint unique constraint |
| Concurrent rebuild | Two-minute ETag lease |
| Partial SharePoint failure | Commit only after full validation |
| Stale KPI shown as current | Explicit stale badge and generated timestamp |
| `MetricJson` queried directly | Repository only queries indexed `CacheKey` |
| Shared core regression | Do not change `ListRepository` public API |
| Source schema drift | Verified internal-name map and tenant acceptance |
| Permission broadening outside REP | Scope `All` is created only after Dashboard admission |

## 18. Handoff

The existing plan
`docs/superpowers/plans/2026-07-29-rep-phase-0-contract-foundation.md` is
superseded because it implements mock adapters and defers SharePoint to REP-4.
After written-spec review, create a new implementation plan from this design.

Do not execute the old plan.
