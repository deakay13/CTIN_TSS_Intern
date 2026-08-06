# REP-FR-01 — SharePoint Acceptance Fixture Seeder Design

> **Date:** 2026-08-03
> **Design status:** Approved
> **Execution status:** Local implementation complete; no SharePoint tenant operation has run
> **Module:** REP — Dashboard và Báo cáo
> **Scope:** Manual acceptance cho REP-FR-01 trên môi trường SharePoint đang rỗng

## 1. Executive Summary

Môi trường SharePoint của dự án đang trong giai đoạn xây dựng và chưa có dữ
liệu nghiệp vụ thật. Manual acceptance REP-FR-01 vì vậy cần một bộ fixture nhỏ,
xác định trước và có thể dọn an toàn.

Thiết kế chọn một JavaScript seeder chuyên biệt tại:

```text
.docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js
```

Seeder chạy thủ công trong DevTools trên site `ho-tro-ky-thuat`. Nó bootstrap
master data tối thiểu, tạo sáu Ticket cùng history/SLA nhất quán, xuất manifest
và oracle KPI. Seeder không thuộc SPFx bundle, không tạo
`TSS_ReportSummary`, không thay đổi công thức REP và không được dùng như bằng
chứng rằng writer TKT/SLA hoạt động đúng.

## 2. Authority And Constraints

Thiết kế tuân theo:

- `REP-FR-01`: KPI New/Open/In Progress/Waiting/Resolved/Closed, Critical,
  Unassigned, At Risk và Breached;
- `REP-FR-03`: drill-down giữ cùng filter, timezone và Data Scope;
- `REP-BR-03`: Open là chưa Closed, Cancelled hoặc Soft Deleted;
- `REP-BR-04`: SLA KPI lấy từ Ticket SLA snapshot/events;
- `REP-BR-05`: drill-down phải giải thích được KPI nguồn;
- semantics đã chốt tại
  `.docs/history/logic/2026-08-03-rep-fr-01-kpi-semantics-correction.md`;
- timezone cố định `Asia/Ho_Chi_Minh`;
- default query là 30 ngày lịch đã hoàn tất gần nhất;
- mọi thao tác ghi SharePoint phải dùng internal field name đã xác minh.

Môi trường không có dữ liệu thật, nhưng seeder vẫn phải cô lập fixture và không
được sửa item không thuộc fixture. Data Scope acceptance bằng account giới hạn
là lượt nghiệm thu riêng, không thuộc phạm vi này.

## 3. Approaches Considered

### 3.1. Focused REP-FR-01 seeder — selected

Một script nhỏ tạo đúng dữ liệu cần cho REP-FR-01. Phương án này có oracle rõ,
phạm vi hẹp, triển khai nhanh và cleanup được bằng manifest.

### 3.2. Shared TKT/SLA/REP seed framework — rejected for this task

Framework dùng chung có khả năng tái sử dụng cao hơn nhưng mở rộng ownership,
schema và test matrix vượt xa manual acceptance hiện tại.

### 3.3. Manual creation through UI — not selected

Đi qua UI gần writer production hơn, nhưng môi trường chưa có master data và UI
không bảo đảm tạo được event/timestamp chính xác cho At Risk, Breach và cutoff
state. Khi TKT/SLA hoàn thiện, writer của chúng vẫn phải được acceptance riêng.

## 4. Architecture And Boundary

Seeder là JavaScript độc lập, chỉ dựa vào browser `fetch`, SharePoint REST và
session đăng nhập hiện tại. Nó không import source SPFx, không lưu credential và
không thêm dependency.

Ba operation được hỗ trợ:

```js
// Read-only plan; default behavior.
await seedRepFr01AcceptanceData();

// Create or reuse the approved fixture.
await seedRepFr01AcceptanceData({ apply: true });

// Read-only cleanup plan.
await seedRepFr01AcceptanceData({ cleanup: manifest });

// Recycle only items recorded as created by the manifest.
await seedRepFr01AcceptanceData({
  cleanup: manifest,
  apply: true,
  confirmCleanup: "RECYCLE_REP_FR_01_QA_V1"
});
```

Seeder phải:

- dùng cố định `SITE_URL=https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat` cho mọi REST operation; script được phép được paste từ bất kỳ trang nào cùng tenant `ctinhn.sharepoint.com`, nhưng không lấy site đích từ URL trang hiện tại;
- dry-run đọc current user bằng REST GET và không gọi `ensureUser`;
- apply gọi `ensureUser(email)` ngay trước khi ghi User field, rồi dùng Site
  User ID trả về trong `FieldNameId`;
- dùng prefix/business key `REP-FR-01-QA`;
- tạo hoặc reuse đúng fixture đã duyệt;
- xuất manifest cho apply thành công và apply lỗi một phần;
- đọc lại graph sau apply và xác minh toàn vẹn;
- không tạo, cập nhật hoặc xóa `TSS_ReportSummary`;
- không sửa item hiện hữu để ép khớp fixture.

### 4.1 Caller-page independence addendum

Người vận hành có thể mở bất kỳ trang nào trong tenant `ctinhn.sharepoint.com`
rồi paste helper. Helper không còn chặn theo `location.pathname`; client vẫn tự
tạo mọi URL REST từ `SITE_URL` hard-code. Không hỗ trợ chạy từ domain khác vì
browser CORS/session có thể không cho phép request SharePoint; đây không phải
một thay đổi site target hay mở rộng quyền ghi.

## 5. Minimal Master Data

Seeder bootstrap đúng các dependency cần thiết để tạo Ticket hợp lệ:

- một Customer QA;
- một Support Team QA;
- một Business Calendar QA;
- một Project QA;
- Severity Normal và Critical;
- SLA Definition tối thiểu tương ứng;
- current signed-in user làm Requester và Assignee khi kịch bản cần Assignee.

Không tạo `TSS_ProjectSLAMappings`, Team membership hoặc master data khác nếu
REP-FR-01 không đọc chúng và SharePoint schema không bắt buộc chúng cho payload.

Project và Ticket dùng lookup ID thực được resolve từ business key. User field
được ghi bằng `FieldNameId` với Site User ID dạng số nguyên.

## 6. Acceptance Dataset

### 6.1. Ticket matrix

| Ticket code suffix | Cutoff state | SLA state/history | KPI membership |
| --- | --- | --- | --- |
| `NEW-UNASSIGNED` | New; Primary Assignee rỗng | START → On Track | New, Open, Unassigned |
| `RESOLVED-OPEN` | Resolved; chưa Closed | START → On Track | New, Resolved, Open |
| `CRITICAL-OPEN` | In Progress; Critical | START → On Track | New, Open, In Progress, Critical |
| `AT-RISK-OPEN` | Waiting | START → WARN/At Risk | New, Open, Waiting, At Risk |
| `BREACHED-CLOSED` | Closed | START → BREACH | New, Resolved, Closed, Breached; không Open |
| `NO-SLA` | Assigned | Không có Ticket SLA/event | New, Open; không At Risk |

Mọi Ticket có Support Team. `NEW-UNASSIGNED` chứng minh Unassigned phụ thuộc
Primary Assignee rỗng chứ không phụ thuộc Support Team.

### 6.2. Related rows

| List | Expected count | Purpose |
| --- | ---: | --- |
| `TSS_Tickets` | 6 | Ticket facts và cutoff status |
| `TSS_TicketSLA` | 5 | SLA snapshot; `NO-SLA` không có row |
| `TSS_TicketActivities` | 3 | Một Resolved transition và chuỗi Resolved → Closed |
| `TSS_TicketSLAEvents` | 7 | START cho năm SLA Ticket, cộng WARN và BREACH |

Status activity JSON dùng chính xác:

```json
{"status":"In Progress"}
```

với domain status tương ứng ở `PreviousValueJson` và `NewValueJson`. SharePoint
Ticket Choice tiếp tục dùng giá trị nguồn như `InProgress`; seeder không trộn
SharePoint choice với domain JSON contract.

### 6.3. KPI oracle

| KPI | Expected |
| --- | ---: |
| New | 6 |
| Open | 5 |
| In Progress | 1 |
| Waiting | 1 |
| Resolved | 2 |
| Closed | 1 |
| Critical | 1 |
| Unassigned | 1 |
| At Risk | 1 |
| Breached | 1 |

Các tập KPI được phép giao nhau; không cộng card để suy ra số Ticket.

## 7. Time Model And Created Field

Seeder chọn `anchorDate` là ngày lịch UTC+7 đã hoàn tất gần nhất. Ticket
Created, status activities, ClosedAt và SLA events phải nằm trong kỳ chứa
anchor đó và trước `toExclusive`.

Do `Created` là SharePoint system field, standard item create không được giả
định là có thể backdate nó. Trong apply, seeder tạo từng Ticket, dùng
`ValidateUpdateListItem` để thử đặt Created chỉ trên Ticket vừa tạo, rồi đọc lại
để xác minh. Response phải được kiểm tra theo từng `HasException` và
`ErrorMessage`.

Microsoft mô tả REST list-item operations và form-value validation tại:

<https://learn.microsoft.com/en-us/sharepoint/dev/sp-add-ins/working-with-lists-and-list-items-with-rest>

Tài liệu không được hiểu là bảo đảm mọi tenant/permission đều cho phép sửa
Created. Nếu capability này bị chặn, seeder trả `TIME_ANCHOR_UNSUPPORTED` và
không coi fixture là sẵn sàng. Phương án không sửa semantics REP là giữ Ticket
được tạo hôm nay và chạy acceptance sau khi ngày đó trở thành ngày hoàn tất.

## 8. Planning And Apply Flow

### 8.1. Preflight

1. Xác minh site URL.
2. Đọc list metadata và field metadata cần thiết.
3. Xác minh internal names, field types, required flags và Choice values.
4. Resolve current user bằng read-only GET; chưa gọi `ensureUser`.
5. Tìm item QA bằng exact business key.
6. Lập dependency graph và phân loại `CREATE`, `REUSE`, `CONFLICT`.
7. Tính anchor, payload, expected row counts và KPI oracle.

Dry-run kết thúc sau preflight và không request form digest cho thao tác ghi.

### 8.2. Apply order

1. Business Calendar, Severity, Support Team và Customer.
2. SLA Definitions.
3. Project.
4. Từng Ticket: create → backdate Created → read-back verify.
5. Ticket SLA rows.
6. Status activities.
7. SLA events.
8. Read-back toàn bộ graph và verify.
9. Download final manifest và in `READY_FOR_ACCEPTANCE`.

## 9. Idempotency And Conflict Rules

Fixture dùng key/version ổn định `REP-FR-01-QA-v1` và Ticket codes xác định
trước. Mỗi item được phân loại:

- `CREATE`: business key chưa tồn tại;
- `REUSE`: tồn tại đúng một item và mọi field fixture quản lý đều khớp;
- `CONFLICT`: trùng key, nhiều item, lookup sai hoặc field được quản lý khác.

`CONFLICT` dừng apply trước khi ghi. Seeder không tự cập nhật item conflict.
Fixture cũ còn trong kỳ được reuse. Fixture đã ngoài kỳ yêu cầu cleanup rồi seed
lại; không sửa timestamp để làm mới dữ liệu.

## 10. Manifest Contract

Manifest tối thiểu chứa:

```json
{
  "schemaVersion": 1,
  "fixtureVersion": 1,
  "fixtureKey": "REP-FR-01-QA-v1",
  "siteUrl": "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
  "anchorDate": "2026-08-02",
  "expectedMetrics": {
    "new": 6,
    "open": 5,
    "inProgress": 1,
    "waiting": 1,
    "resolved": 2,
    "closed": 1,
    "critical": 1,
    "unassigned": 1,
    "atRisk": 1,
    "breached": 1
  },
  "created": [
    {
      "listTitle": "TSS_Tickets",
      "itemId": 101,
      "identity": {
        "field": "TicketCode",
        "value": "REP-FR-01-QA-NEW-UNASSIGNED"
      }
    }
  ],
  "reused": [],
  "verification": {
    "status": "READY_FOR_ACCEPTANCE",
    "verifiedAt": "2026-08-03T08:00:00.000Z"
  }
}
```

`created` và `reused` là các mảng có cùng item contract. Mỗi entry ghi list
title, item ID và exact identity field/value cần cho verification/cleanup.
Lookup IDs và field snapshot phục vụ read-back có thể được ghi thêm nhưng không
thay thế identity. Apply lỗi giữa chừng vẫn tải partial manifest với
`verification.status="PARTIAL"`.

## 11. Error Handling

Seeder fail closed với error code ổn định:

- `WRONG_SITE`
- `SCHEMA_MISMATCH`
- `CHOICE_MISMATCH`
- `CURRENT_USER_UNRESOLVED`
- `PERMISSION_DENIED`
- `FIXTURE_CONFLICT`
- `TIME_ANCHOR_UNSUPPORTED`
- `WRITE_FAILED`
- `READ_BACK_MISMATCH`
- `MANIFEST_INVALID`
- `CLEANUP_IDENTITY_MISMATCH`
- `STILL_REFERENCED`

Mỗi lỗi nêu operation, list, business key và item ID khi có. Không log request
digest, cookie hoặc dữ liệu xác thực. Script không auto rollback khi apply lỗi;
partial manifest được giữ để người vận hành review rồi cleanup có chủ đích.

## 12. Cleanup Safety

Cleanup dry-run trước hết xác minh `schemaVersion`, `fixtureVersion`,
`fixtureKey`, `siteUrl`, kiểu mảng `created`/`reused` và uniqueness của cặp
list-title/item-ID. Manifest không hợp lệ trả `MANIFEST_INVALID` trước khi đọc
item. Sau đó script đọc lại từng ID và in kế hoạch. Apply cleanup cần
confirmation string chính xác.

Cleanup chỉ recycle item trong `manifest.created`; item trong
`manifest.reused` không được chạm tới. Trước khi recycle, ID phải vẫn khớp list,
business key và prefix từ manifest. Sai identity dừng toàn bộ cleanup.

Thứ tự cleanup:

```text
TSS_TicketSLAEvents
  → TSS_TicketActivities
    → TSS_TicketSLA
      → TSS_Tickets
        → Project / SLA Definitions / QA master data
```

Master data còn được item ngoài fixture tham chiếu được giữ lại và báo
`STILL_REFERENCED`. Cleanup dùng SharePoint Recycle Bin, không permanent delete.
Không có manifest thì không xóa theo prefix.

## 13. Seeder Verification

Seeder chỉ trả `READY_FOR_ACCEPTANCE` khi:

- đủ row count đã thiết kế;
- mọi lookup trỏ đúng item;
- status JSON parse được và dùng status được REP hỗ trợ;
- status chain hợp lệ;
- mọi SLA Ticket có START trước cutoff;
- WARN/BREACH xảy ra sau START và trước cutoff;
- event/time nằm trong kỳ dự kiến;
- `NO-SLA` không có SLA snapshot/event;
- không có duplicate business key;
- Created read-back nằm trước `toExclusive`.

Verification không gọi hoặc ghi `TSS_ReportSummary`.

## 14. Manual Acceptance Checklist

1. Chọn Customer/Project `REP-FR-01-QA`.
2. Chọn kỳ chứa `anchorDate` trong manifest.
3. Bấm **Áp dụng**.
4. Bấm **Tính lại báo cáo**.
5. Chờ summary Ready.
6. Đối chiếu card với KPI oracle.
7. Mở từng drill-down và đối chiếu Ticket code:
   - New: cả sáu Ticket;
   - Open: tất cả trừ `BREACHED-CLOSED`;
   - In Progress: `CRITICAL-OPEN`;
   - Waiting: `AT-RISK-OPEN`;
   - Resolved: `RESOLVED-OPEN`, `BREACHED-CLOSED`;
   - Closed: `BREACHED-CLOSED`;
   - Critical: `CRITICAL-OPEN`;
   - Unassigned: `NEW-UNASSIGNED`;
   - At Risk: `AT-RISK-OPEN`;
   - Breached: `BREACHED-CLOSED`.
8. Xác minh `RESOLVED-OPEN` vẫn thuộc Open.
9. Xác minh `BREACHED-CLOSED` không thuộc Open.
10. Xác minh `NO-SLA` không thuộc At Risk và không làm widget lỗi.
11. Reload và xác minh filter/kết quả giữ nguyên.
12. Xác minh `TSS_ReportSummary` Ready được Dashboard tạo, không phải seeder.

Responsive acceptance chạy tại:

- `390 × 844`;
- `820 × 1180`;
- `1440 × 900`.

Đạt khi không có horizontal overflow, card đọc được, drill-down thao tác được và
nút không bị che.

## 15. Out Of Scope

- Sửa KPI semantics hoặc report query semantics.
- Seed dữ liệu production.
- Backfill Ticket/history hiện hữu.
- Framework seed dùng chung cho TKT/SLA/REP.
- Acceptance writer/workflow TKT và SLA.
- Data Scope acceptance bằng account Region/Team/Project bị giới hạn.
- Tự động deploy SPFx hoặc tự động chạy seeder trên tenant.
- Stage, commit, push hoặc tạo Pull Request.

## 16. Implementation Deliverables

Sau khi design doc được người dùng review, implementation plan phải giới hạn ở:

1. `.docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js`;
2. `.docs/knowledge/sharepoint/REP/README.md` mô tả dry-run, apply, manifest,
   cleanup và checklist;
3. kiểm tra cú pháp/static fixture validation phù hợp với script độc lập;
4. dry-run trên SharePoint trước mọi apply;
5. không chạy apply/cleanup nếu người dùng chưa yêu cầu rõ thao tác ghi tenant.
