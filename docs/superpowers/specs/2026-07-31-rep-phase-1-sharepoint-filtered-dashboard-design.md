# REP Phase 1 — SharePoint Filtered Dashboard Design

> **Date:** 2026-07-31
> **Design status:** Approved by user
> **Execution status:** Completed — accepted for delivery by user override on 2026-08-01
> **Module:** REP — Dashboard và Báo cáo
> **Supersedes:** `2026-07-30-rep-phase-1-dashboard-filter-design.md`

> **Acceptance note (2026-08-01):** The user waived independent tenant/browser
> verification to close REP-1. Delivery is supported by operator attestation and
> recorded local automated/browser evidence; it is not a claim that Codex
> authenticated to SharePoint, migrated tenant schema, refreshed the schema
> snapshot, captured live network traffic, or ran live KPI/concurrency/cancel
> checks. The original completion gate below remains the requirement baseline.

## 1. Purpose

REP-1 mở rộng Dashboard SharePoint thật đã hoàn thành ở REP-0 bằng bộ lọc
toàn cục. Mỗi tổ hợp kỳ và filter có một `CacheKey` riêng. **Áp dụng** chỉ đọc
cache; **Tính lại báo cáo** mới đọc các list nguồn, tính mười KPI và cập nhật
`TSS_ReportSummary`.

Phase này giao phần filter của `REP-FR-02` trên Dashboard `REP-FR-01`. Không
hiển thị placeholder cho SLA Risk, Workload, Customer/Project hoặc Saved Views;
các phần đó được đưa vào UI ở REP-2A/2B/2C/3.

## 2. Authority And Evidence

Thứ tự ưu tiên:

1. [REP trong SRS hợp nhất](../../../.docs/documents/tss-srs-v2-ai-context.md#module-rep).
2. [REP Phase 0 SharePoint On-Demand Summary](./2026-07-31-rep-phase-0-sharepoint-on-demand-summary-design.md).
3. [Schema SharePoint đã kiểm chứng](../../../.docs/knowledge/sharepoint/tss-sharepoint-schema-current.json).
4. `AGENTS.md` và source hiện tại trong `src/features/reporting/`.

Schema hiện có xác nhận các field indexed cần thiết trên `TSS_Tickets`,
`TSS_TicketSLA` và các list danh mục. Schema chưa có
`TSS_Tickets.TicketType`; mục 5 quy định migration bắt buộc trước khi bật
filter này.

## 3. User-Approved Decisions

- Dùng SharePoint thật; không tạo mock runtime cho REP.
- Mọi người đã được phép vào Dashboard dùng scope `{ all: true }` và có thể
  bấm **Tính lại báo cáo**.
- **Áp dụng** không tự chạy aggregation. Nếu cache chưa tồn tại, UI hướng dẫn
  người dùng bấm **Tính lại báo cáo**.
- Dropdown lấy từ list danh mục/Choice metadata thật, không quét
  `TSS_Tickets` để tạo distinct values.
- REP-1 chỉ hiển thị bộ lọc, trạng thái build và mười KPI; không hiển thị khung
  trống cho phase sau.
- Bổ sung `TSS_Tickets.TicketType` dạng Choice, Required, Indexed với hai giá
  trị `Incident` và `Service Request`.
- Giữ mặc định 30 ngày lịch hoàn tất gần nhất theo
  `Asia/Ho_Chi_Minh` (UTC+7).

## 4. BA Trace And Scope

| Nguồn | Trách nhiệm REP-1 |
| --- | --- |
| `REP-FR-01` | Hiển thị New, Open, In Progress, Waiting, Resolved, Closed, Critical, Unassigned, At Risk và Breached |
| `REP-FR-02` | Time, Region, Customer, Project, Team, Assignee, TicketType, Severity, Status và SLA Status |
| `REP-BR-01` | Filter chỉ thu hẹp scope `All`; không nhận scope từ UI/URL |
| `REP-BR-02` | Mặc định 30 ngày hoàn tất gần nhất; cho phép chọn kỳ khác |
| `REP-BR-03` | Open loại Closed, Cancelled và Soft Deleted |
| `REP-BR-04` | SLA dùng Ticket SLA snapshot/events |
| `REP-BR-07` | Kỳ và ngày giờ dùng UTC+7 thống nhất |
| `REP-BR-08`, `REP-FR-10` | Indexed query, pagination, summary cache và work budget |
| `REP-FL-01/02` | Mở Dashboard, chỉnh filter, Apply, Refresh/Tính lại và safe error |
| `REP-SC-01/02` | KPI cards, filter inputs và Apply action |

Ngoài phạm vi:

- Drill-down và SLA Risk: REP-2A.
- Workload: REP-2B.
- Customer/Project và SLA Timeline: REP-2C.
- Saved Views và export: REP-3.
- Chart, trend, comparison period, auto-refresh và notification.
- Chỉnh sửa Ticket hoặc dữ liệu danh mục từ Dashboard.

## 5. SharePoint Schema Gate

Trước khi runtime REP-1 cho phép chọn Ticket Type, tenant phải có:

| Thuộc tính | Giá trị |
| --- | --- |
| List | `TSS_Tickets` |
| Display/internal name | `TicketType` |
| Type | Choice |
| Choices | `Incident`, `Service Request` |
| Required | Yes |
| Indexed | Yes |

Migration an toàn:

1. Tạo field ở trạng thái chưa Required nhưng đã Indexed.
2. Backfill toàn bộ ticket cũ bằng một trong hai giá trị đã duyệt.
3. Kiểm tra không còn giá trị rỗng/ngoài Choice.
4. Chuyển `Required = true`.
5. Chạy lại inspector và lưu schema snapshot.

Source implementation không được tự tạo field, tự backfill hoặc đoán giá trị
cho ticket cũ. Đây là tenant gate có bằng chứng riêng.

## 6. Filter Option Sources

| Dimension | Nguồn | Quy tắc |
| --- | --- | --- |
| Region | `TSS_Customers.Region` | Chỉ region có customer active |
| Customer | `TSS_Customers` | `IsActive = true`; key `CustomerCode` |
| Project | `TSS_Projects` | Dự án có trạng thái/thời hạn hiệu lực; key `ProjectCode` |
| Team | `TSS_SupportTeams` | `IsActive = true`; key `TeamCode` |
| Assignee | `TSS_TeamMembers.EmployeeId` | Chỉ thành viên đội hỗ trợ; normalize email |
| Ticket Type | metadata `TSS_Tickets.TicketType` | Chỉ hai Choice đã duyệt |
| Severity | `TSS_Severity` | Key `SeverityCode` |
| Status | metadata `TSS_Tickets.Status` | Chỉ Choice được schema xác nhận |
| SLA Status | metadata `TSS_TicketSLA.SlaStatus` | Chỉ Choice được schema xác nhận |

Project options phụ thuộc Customer đang chọn; Assignee options phụ thuộc Team
đang chọn. Giá trị draft không còn hợp lệ sau khi parent thay đổi phải được bỏ
khỏi draft trước Apply.

Một `ReportFilterOptionRepository` riêng chịu trách nhiệm query/mapping các
danh mục. Không thêm trách nhiệm này vào `SharePointReportRepository`, vì file
đó chỉ tiếp tục sở hữu source facts, paging, summary lease và write.

## 7. Query, Cache And Rebuild Semantics

`IReportQuery` hiện tại tiếp tục là contract chuẩn:

```typescript
interface IReportQuery {
  readonly dateRange: {
    readonly fromInclusive: string;
    readonly toExclusive: string;
    readonly timeZone: "Asia/Ho_Chi_Minh";
  };
  readonly scope: { readonly all: true };
  readonly filter: {
    readonly regionKeys: readonly string[];
    readonly customerCodes: readonly string[];
    readonly projectCodes: readonly string[];
    readonly teamKeys: readonly string[];
    readonly assigneeEmails: readonly string[];
    readonly ticketTypeKeys: readonly string[];
    readonly severityKeys: readonly string[];
    readonly statusKeys: readonly string[];
    readonly slaStatusKeys: readonly string[];
  };
}
```

`ReportQueryService` normalize/sort/dedupe mọi mảng trước khi tạo cache key.
Hai input tương đương phải tạo cùng `CacheKey`; thay đổi bất kỳ dimension hoặc
kỳ nào phải tạo key khác.

### 7.1 Apply

```text
draftFilter
  → validate + sanitize theo option snapshot hiện tại
  → normalize thành applied query bất biến
  → tạo CacheKey
  → chỉ query TSS_ReportSummary bằng CacheKey
  → render Ready/Calculating/Failed/empty
```

Apply không gọi source-fact methods và không ghi SharePoint.

### 7.2 Rebuild

```text
applied query
  → acquire ETag lease theo CacheKey
  → query indexed Ticket dimensions
  → load Ticket SLA/activity/event facts có liên quan
  → apply toàn bộ filter trên cùng effective population
  → reconstruct cutoff state
  → calculate ten KPI
  → validate envelope
  → atomic Ready commit
```

Giữ nguyên giới hạn REP-0:

- `REPORT_PAGE_SIZE = 500` và đi tiếp bằng `nextLink`;
- tối đa 5.000 Ticket;
- tối đa 25.000 related rows;
- tối đa 60 giây;
- lease 120 giây;
- không OData `ne`, không `$top >= 5000` và không full-scan fallback.

Region được resolve qua customer danh mục rồi thu hẹp Ticket bằng lookup
`CustomerId`. Customer, Project, Team, Assignee, TicketType, Severity và Status
dùng field indexed đã xác minh trên `TSS_Tickets`. SLA Status dùng
`TSS_TicketSLA.SlaStatus` indexed và relation `TicketId`. Mọi query builder phải
escape OData text; lookup/person payload và internal name không được suy đoán.

## 8. UI And ViewModel

```text
ReportDashboardPage
  ├── ReportFilterPanel
  ├── ReportBuildStatus + ReportRebuildAction
  └── ReportKpiGrid
        ↓
useReportDashboardVM
  ├── ReportFilterOptionService
  ├── ReportDashboardService
  └── ReportRebuildService
```

ViewModel giữ:

- `draftFilter`: giá trị người dùng đang chỉnh;
- `appliedQuery`: query đang chi phối KPI hiển thị;
- option state độc lập cho từng nhóm danh mục;
- generation ID cho Apply/load options để response cũ không ghi đè response
  mới;
- cache/build state hiện có và `AbortController` cho rebuild.

Header hiển thị kỳ, thời điểm cache, trạng thái và nút **Tính lại báo cáo**.
Filter panel hiển thị đủ mười dimension của `REP-FR-02` và nút **Áp dụng**.
Không thêm Reset vì SRS chưa yêu cầu.

Empty cache khác cache có dữ liệu thật bằng 0:

- chưa có cache: thông báo chưa có kết quả cho bộ lọc và hướng dẫn bấm tính;
- cache Ready có mười metric bằng 0: hiển thị số `0`;
- rebuild lỗi/hủy trên cache cũ: giữ KPI cũ và đánh dấu stale;
- rebuild đầu tiên lỗi: safe error, không tạo số 0 giả.

## 9. Responsive And Accessibility

- Desktop `>= 1025px`: filter panel nhiều cột, KPI năm cột.
- Tablet `769–1024px`: filter panel hai cột, KPI hai cột.
- Mobile `<= 768px`: filter, KPI và action xếp một cột, không overflow ngang.
- Checkpoints: `390×844`, `820×1180`, `1440×900`.
- Apply/Rebuild/Cancel là button có accessible name và disabled state.
- Label gắn đúng input; keyboard/focus hoạt động; màu không phải tín hiệu duy
  nhất cho KPI nổi bật.
- Tương thích React 17 và Fluent UI v8; không thêm UI/state dependency.

## 10. Error And Concurrency Rules

| Tình huống | Hành vi |
| --- | --- |
| Khoảng ngày sai | Chặn trước repository; báo lỗi tại filter |
| Option ngoài snapshot hợp lệ | Bỏ/từ chối trước Apply và không mở rộng query |
| Một option source lỗi | Giữ các source khác; safe error và Retry cục bộ |
| Apply A hoàn tất sau Apply B | Bỏ A bằng generation ID |
| Không có cache | Empty state; không tự rebuild |
| Hai người rebuild cùng key | Một lease thắng; người còn lại thấy Calculating |
| Hủy hoặc source/budget failure | Không commit Ready; giữ cache cũ nếu có |
| ETag conflict | Reload winner; không force-write |
| Raw SharePoint error | Không hiển thị/log response body có dữ liệu tenant |

## 11. Target File Boundaries

Các file mới dự kiến:

```text
src/features/reporting/
├── components/ReportFilterPanel.tsx
├── domain/models/ReportFilterOptions.ts
├── repositories/ReportFilterOptionRepository.ts
├── services/ReportFilterOptionService.ts
└── config/reportFilterSharePointSchema.ts
```

Các file mở rộng có trách nhiệm rõ ràng:

- `ReportQueryService`: normalize/validate filter và cache key.
- `SharePointReportRepository`: áp indexed source filters và map facts.
- `ReportSharePointMapper`: map Ticket dimension fields đã xác minh.
- `ReportRebuildService`: orchestration trên applied query; không chứa UI rule.
- `useReportDashboardVM`: draft/applied state, generations và action wiring.
- `ReportDashboardPage`: composition/rendering; không query SharePoint trực
  tiếp.

Không import implementation nội bộ của feature khác. Danh mục được đọc qua
REP-owned repository với `ListRepository`/SPHttpClient hiện có.

## 12. Test Matrix

### Domain/query

- Normalize, sort, dedupe cho mọi dimension.
- Equivalent filter tạo cùng key; một thay đổi tạo key khác.
- Invalid date/unknown option bị chặn trước source repository.

### SharePoint

- Mỗi option source dùng đúng list/internal field và bounded page size.
- Không quét `TSS_Tickets` để tạo options.
- Mỗi Ticket filter dùng indexed field đúng; OData text được escape.
- Region resolve qua Customer; SLA Status qua Ticket SLA relation.
- Pagination, budget và cancellation giữ fail-closed.

### Service/ViewModel

- Initial load dùng 30 ngày hoàn tất gần nhất.
- Apply chỉ đọc cache và không gọi rebuild/source facts.
- Rebuild dùng chính xác applied query, không dùng draft chưa Apply.
- Stale Apply/options response không ghi đè generation mới.
- Parent option thay đổi loại child option không hợp lệ.
- Empty cache, zero cache, stale cache và first-build failure khác nhau.

### UI

- Đủ mười filter dimension và đúng mười KPI.
- Không có placeholder widget của REP-2/3.
- Loading/empty/error/retry/build progress/cancel có accessible semantics.
- Layout pass ở mobile, tablet và desktop.

### Regression/acceptance

- Toàn bộ tests và TypeScript pass.
- `npm ci` tái lập lockfile.
- `npm run build` hoàn tất sạch và tạo `.sppkg`.
- Tenant acceptance xác minh TicketType schema/backfill/index, option payload,
  cache-per-filter, concurrent lease, cancel/failure stale cache và network
  write chỉ đến `TSS_ReportSummary`.

## 13. Completion Gate

REP-1 hoàn thành khi:

- schema gate TicketType đạt;
- mười filter đọc option thật và tạo applied query/cache key đúng;
- Apply chỉ đọc cache; Rebuild mới đọc source/write summary;
- mười KPI khớp source rows cho các query acceptance;
- không full scan, không mock, không placeholder phase sau;
- concurrency/cancel/error giữ atomic cache;
- responsive/accessibility checkpoints đạt;
- regression, TypeScript, clean build và tenant acceptance đạt.

## 14. Planning Handoff

Sau khi người dùng duyệt written spec này, implementation plan phải dùng TDD,
chia task theo schema gate, option repository, query/source filtering,
ViewModel, UI, route regression và tenant acceptance. Mỗi task phải có BA Trace,
exact file path, lệnh test và review gate; không tự stage/commit ngoài chỉ dẫn
Git hiện hành của người dùng.
