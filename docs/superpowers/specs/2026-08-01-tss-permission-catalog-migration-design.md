# TSS Permission Catalog Migration Design Spec

> **Date:** 2026-08-01  
> **Design status:** Approved  
> **Execution status:** Chờ người dùng review written spec  
> **Scope:** ADM, MDM, SLA, FRM, TKT, INT và REP

## 1. Executive Summary

Thiết kế một JavaScript helper chạy trong Chrome DevTools để đồng bộ catalog phân quyền mục tiêu từ SRS lên SharePoint theo chuỗi:

```text
Permission Action
  → Permission Set
  → Permission Set–Action mapping
```

Script dùng site URL hard-code `https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat`, chạy bằng phiên đăng nhập SharePoint hiện tại và mặc định chỉ lập kế hoạch (`dry-run`). Chỉ khi người dùng gọi với `apply: true` script mới ghi dữ liệu.

Migration không tạo, sửa, deactivate hoặc xóa `TSS_PermissionAssignments`. Catalog và mapping có thể được dùng chung giữa các môi trường; assignment cho User, M365 Group hoặc Support Team tiếp tục được quản lý riêng theo từng môi trường.

## 2. Sources And Evidence

### Requirements source of truth

- [`AGENTS.md`](../../../AGENTS.md).
- [SRS hợp nhất](../../../.docs/documents/tss-srs-v2-ai-context.md), đặc biệt các module `ADM`, `MDM`, `SLA`, `FRM`, `TKT`, `INT` và `REP`.
- [ADM — SharePoint Lists theo SRS](../../../.docs/documents/tss-adm-sharepoint-lists-srs-v2.md).
- [Phân tích schema gap ADM](../../../.docs/analysis/2026-07-29-adm-sharepoint-schema-gap-analysis.md).
- [Tri thức RBAC SharePoint Lists](../../../.docs/knowledge/sharepoint/rbac-sharepoint-lists.md).

### Inspected implementation and local tooling

- [`inspect-tss-sharepoint-schema.js`](../../../.docs/knowledge/sharepoint/inspect-tss-sharepoint-schema.js): pattern hiện có cho JavaScript helper chạy trong DevTools bằng `fetch` same-origin.
- [`tss-sharepoint-schema-adm.json`](../../../.docs/knowledge/sharepoint/tss-sharepoint-schema-adm.json): snapshot cũ chưa có `TSS_PermissionSetActions`; người dùng đã xác nhận list này hiện tồn tại trên SharePoint và snapshot chưa được cập nhật.
- [`rbacSharePointSchema.ts`](../../../src/features/supportAccess/config/rbacSharePointSchema.ts): internal field names cho Action, Set và Assignment.
- [`SharePointPermissionSetActionRepository.ts`](../../../src/features/supportAccess/repositories/SharePointPermissionSetActionRepository.ts): payload lookup numeric ID và quan hệ Set–Action hiện tại.
- [`PermissionAction.ts`](../../../src/features/supportAccess/domain/models/PermissionAction.ts): category hiện chưa có `INT`; feature Intake phải cập nhật type khi merge code.

GitNexus hiện không có index khớp repository `ctin-tss`, nên design không dùng graph của repository khác để suy luận. Microsoft Learn MCP không khả dụng trong phiên thiết kế; REST contract chỉ dựa trên schema và pattern đã được kiểm chứng trong repository.

## 3. Goals

- Tạo trước catalog Permission Action cho các feature đang được phát triển ở các nhánh chưa merge.
- Dùng SRS làm nguồn chuẩn thay vì code hiện tại chưa đầy đủ.
- Đồng bộ idempotent 68 Permission Action, 7 Permission Set chuẩn và mapping giữa chúng.
- Giữ tương thích với Permission Set alias đã tồn tại mà không thay đổi assignment.
- Cho phép chạy lại an toàn sau partial failure.
- Cung cấp dry-run rõ ràng trước mọi thao tác ghi.
- Không thêm dependency, token, mật khẩu hoặc secret.

## 4. Out Of Scope

- Không thay đổi `TSS_PermissionAssignments`.
- Không tự cấp quyền cho tài khoản đang chạy script.
- Không xác minh principal, M365 Group membership hoặc Data Scope.
- Không tạo hoặc sửa SharePoint List/field/schema.
- Không xóa Action, Set hoặc mapping ngoài manifest.
- Không tuyên bố code feature đã enforce quyền chỉ vì catalog đã tồn tại.
- Không sửa source code, `.env`, dependency hoặc lockfile trong task migration này.
- Không tự động chạy migration trên SharePoint từ Codex.

## 5. Artifact And Runtime Contract

### Deliverables

- `.docs/knowledge/sharepoint/migrate-tss-permissions.js`
- Cập nhật `.docs/knowledge/sharepoint/README.md`

Design spec nằm tại file hiện tại. Implementation plan chỉ được tạo sau khi người dùng review và duyệt written spec.

### Runtime

Script định nghĩa global function:

```js
await migrateTssPermissions();
await migrateTssPermissions({ apply: true });
```

Contract:

- `apply` mặc định `false`.
- Site URL được hard-code và không nhận override runtime để tránh ghi nhầm môi trường.
- `fetchImpl` có thể inject cho kiểm thử; runtime mặc định dùng `globalThis.fetch`.
- Paste script không tự gọi migration.
- Nếu Console không chạy dưới origin `https://ctinhn.sharepoint.com`, script mở site TSS trong tab mới, dừng và yêu cầu chạy lại tại tab đó.
- Mọi trang thuộc origin `https://ctinhn.sharepoint.com` đều có thể chạy script; target vẫn luôn là site hard-code.

## 6. Permission Action Convention

- Mã dùng chữ thường và dấu chấm.
- Giữ tương thích với `ticket.read`, `ticket.create` và `ticket.assign` đã xuất hiện trong code/SRS.
- Tách riêng thao tác nhạy cảm như assign, close, cancel, publish, export và quản trị RBAC.
- CRUD thông thường được gom bằng verb `manage`.
- Không tạo Permission Action cho xử lý thuần hệ thống như sinh TicketCode, tính SLA deadline, chống trùng hoặc ghi audit.
- `ActionCode` là business key bất biến; Title có thể được cập nhật theo manifest.

## 7. Permission Action Catalog

### ADM — 12 actions

| ActionCode | Title | SRS source |
| --- | --- | --- |
| `adm.employee.view` | Xem nhân sự TTTK/TSS | ADM-FR-01 |
| `adm.employee.sync` | Đồng bộ nhân sự từ HRM vào TSS | ADM-FR-02 |
| `adm.employee.manage_allocation` | Quản lý phân bổ nhân sự TSS | ADM-FR-02 |
| `adm.team.view` | Xem Support Team và thành viên | ADM-FR-03–04 |
| `adm.team.manage` | Quản lý Support Team | ADM-FR-03 |
| `adm.team.member.manage` | Quản lý thành viên Support Team | ADM-FR-04 |
| `adm.routing.view` | Xem routing scope và đề xuất team | ADM-FR-05–06 |
| `adm.routing.manage` | Quản lý routing scope | ADM-FR-05 |
| `adm.permission.view` | Xem catalog và cấu hình phân quyền | ADM-FR-07, ADM-FR-09 |
| `adm.permission.manage` | Quản lý Permission Action và Permission Set | ADM-FR-07 |
| `adm.assignment.manage` | Quản lý Permission Assignment | ADM-FR-07 |
| `adm.permission.preview` | Xem trước quyền hiệu lực | ADM-FR-09 |

### MDM — 9 actions

| ActionCode | Title | SRS source |
| --- | --- | --- |
| `mdm.customer.view` | Xem Customer | MDM-FR-01 |
| `mdm.customer.manage` | Quản lý Customer | MDM-FR-02 |
| `mdm.project.view` | Xem Project | MDM-FR-03 |
| `mdm.project.manage` | Quản lý Project | MDM-FR-03–04 |
| `mdm.device.view` | Xem Device | MDM-FR-05–06 |
| `mdm.device.manage` | Quản lý Device | MDM-FR-05 |
| `mdm.serial.search` | Tra cứu Device theo Serial Number | MDM-FR-06 |
| `mdm.serial.replace` | Quản lý lịch sử thay thế Serial Number | MDM-FR-07 |
| `mdm.import.execute` | Import master data | MDM-FR-08 |

### SLA — 9 actions

| ActionCode | Title | SRS source |
| --- | --- | --- |
| `sla.definition.view` | Xem SLA Definition | SLA-FR-01 |
| `sla.definition.manage` | Quản lý SLA Definition | SLA-FR-01 |
| `sla.definition.publish` | Publish SLA Definition | SLA-FR-04 |
| `sla.escalation.manage` | Quản lý warning và escalation threshold | SLA-FR-02 |
| `sla.calendar.manage` | Quản lý Business Calendar | SLA-FR-03 |
| `sla.ticket.view` | Xem SLA clock và timeline của Ticket | SLA-FR-10 |
| `sla.ticket.pause` | Pause SLA của Ticket | SLA-FR-08 |
| `sla.ticket.resume` | Resume SLA của Ticket | SLA-FR-08 |
| `sla.ticket.recalculate` | Recalculate SLA của Ticket | SLA-FR-10 |

### FRM — 8 actions

| ActionCode | Title | SRS source |
| --- | --- | --- |
| `frm.template.view` | Xem Form Template | FRM-FR-01–03 |
| `frm.template.manage` | Quản lý Form Template và field | FRM-FR-01–03 |
| `frm.template.publish` | Publish Form Template | FRM-FR-01, FRM-FR-09 |
| `frm.template.archive` | Archive Form Template | FRM-FR-07 |
| `frm.template.preview` | Preview Form/Email Template | FRM-FR-09 |
| `frm.email_template.view` | Xem Email Template | FRM-FR-08 |
| `frm.email_template.manage` | Quản lý Email Template | FRM-FR-08 |
| `frm.email_template.publish` | Publish Email Template | FRM-FR-08–09 |

### TKT — 15 actions

| ActionCode | Title | SRS source |
| --- | --- | --- |
| `ticket.read` | Xem và tìm kiếm Ticket | TKT-FR-10 |
| `ticket.create` | Tạo Ticket thủ công | TKT-FR-01 |
| `ticket.triage` | Triage Ticket | TKT-FR-03 |
| `ticket.assign` | Phân công Ticket | TKT-FR-04 |
| `ticket.reassign` | Phân công lại Ticket | TKT-FR-04 |
| `ticket.status.update` | Cập nhật trạng thái xử lý Ticket | TKT-FR-05 |
| `ticket.worklog.add` | Ghi Worklog và Activity | TKT-FR-06 |
| `ticket.milestone.record` | Ghi SLA milestone | TKT-FR-07 |
| `ticket.resolve` | Resolve Ticket | TKT-FR-08 |
| `ticket.approve` | Phê duyệt kết quả xử lý Ticket | TKT-FR-08 |
| `ticket.reject_resolution` | Từ chối kết quả xử lý Ticket | TKT-FR-08 |
| `ticket.close` | Close Ticket | TKT-FR-08 |
| `ticket.escalate` | Escalate Ticket | TKT-FR-09 |
| `ticket.reopen` | Reopen Ticket | TKT-FR-09 |
| `ticket.cancel` | Cancel Ticket | TKT-FR-09 |

### INT — 10 actions

| ActionCode | Title | SRS source |
| --- | --- | --- |
| `intake.create` | Tạo Intake từ Chat/Hotline | INT-FR-02 |
| `intake.read` | Xem Intake Queue | INT-FR-03 |
| `intake.review` | Review Intake | INT-FR-03–04 |
| `intake.confirm` | Confirm Intake | INT-FR-04–05 |
| `intake.convert` | Convert Intake thành Ticket | INT-FR-05 |
| `intake.reject` | Reject Intake | INT-FR-06 |
| `intake.mark_duplicate` | Đánh dấu Intake trùng | INT-FR-06–07 |
| `intake.attachment.manage` | Quản lý attachment Intake/Ticket | INT-FR-09 |
| `intake.acknowledge` | Gửi acknowledgement | INT-FR-08 |
| `intake.retry` | Retry integration/notification lỗi | INT-FR-10 |

### REP — 5 actions

| ActionCode | Title | SRS source |
| --- | --- | --- |
| `report.view` | Xem dashboard và báo cáo | REP-FR-01–07 |
| `report.drill_down` | Drill-down từ KPI/chart | REP-FR-03 |
| `report.export` | Export báo cáo | REP-FR-08 |
| `report.saved_view.manage` | Quản lý Saved View cá nhân | REP-FR-09 |
| `report.saved_view.share` | Chia sẻ Saved View | REP-FR-09 |

Tổng cộng: 68 Permission Action.

## 8. Canonical Permission Sets

| PermissionSetCode | Title | Mapping principle |
| --- | --- | --- |
| `ADM_SYS_ADMIN` | Quản trị viên Hệ thống | Toàn bộ 68 action |
| `TKT_DISPATCHER` | Điều phối viên Hỗ trợ Kỹ thuật | Actor Điều phối HTKT trong SRS |
| `TKT_TEAM_LEAD` | Trưởng nhóm Hỗ trợ Kỹ thuật | Actor Team Lead trong SRS |
| `TKT_SUPPORT_ENGINEER` | Kỹ sư Hỗ trợ Kỹ thuật | Actor Support Engineer trong SRS |
| `MDM_PROJECT_OWNER` | PM/Project Owner | Actor PM/Project Owner trong SRS tổng quan |
| `INT_PROCESSOR` | Nhân viên xử lý Intake | Actor Intake Processor trong SRS |
| `REP_LEADERSHIP_VIEWER` | Lãnh đạo xem báo cáo | Actor Leadership Viewer trong SRS |

Mỗi set có Description tiếng Việt nêu phạm vi vai trò. `PermissionSetCode` không được đổi trong update; Title và Description được cập nhật theo manifest.

## 9. Exact Permission Set Mappings

### `ADM_SYS_ADMIN`

Chứa toàn bộ 68 ActionCode.

### `TKT_DISPATCHER`

```text
adm.employee.view
adm.employee.sync
adm.employee.manage_allocation
adm.team.view
adm.team.manage
adm.team.member.manage
adm.routing.view
adm.routing.manage
adm.permission.view
adm.permission.preview
mdm.customer.view
mdm.customer.manage
mdm.project.view
mdm.project.manage
mdm.device.view
mdm.device.manage
mdm.import.execute
sla.definition.view
sla.definition.manage
sla.escalation.manage
sla.ticket.view
ticket.read
ticket.triage
ticket.assign
ticket.reassign
report.view
report.drill_down
report.export
report.saved_view.manage
report.saved_view.share
```

### `TKT_TEAM_LEAD`

```text
adm.routing.view
mdm.customer.view
mdm.project.view
mdm.device.view
sla.definition.view
sla.ticket.view
sla.ticket.pause
sla.ticket.resume
sla.ticket.recalculate
frm.template.view
frm.template.preview
frm.email_template.view
ticket.read
ticket.triage
ticket.assign
ticket.reassign
ticket.status.update
ticket.worklog.add
ticket.resolve
ticket.approve
ticket.reject_resolution
ticket.close
ticket.escalate
ticket.reopen
ticket.cancel
report.view
report.drill_down
report.export
report.saved_view.manage
report.saved_view.share
```

### `TKT_SUPPORT_ENGINEER`

```text
mdm.customer.view
mdm.project.view
mdm.device.view
mdm.device.manage
mdm.serial.search
mdm.serial.replace
sla.ticket.view
sla.ticket.pause
sla.ticket.resume
sla.ticket.recalculate
frm.template.view
ticket.read
ticket.create
ticket.status.update
ticket.worklog.add
ticket.milestone.record
ticket.resolve
ticket.close
ticket.escalate
ticket.reopen
ticket.cancel
intake.create
report.view
report.saved_view.manage
```

### `MDM_PROJECT_OWNER`

```text
mdm.customer.view
mdm.customer.manage
mdm.project.view
mdm.project.manage
mdm.device.view
mdm.device.manage
mdm.serial.search
ticket.read
report.view
report.drill_down
report.saved_view.manage
```

### `INT_PROCESSOR`

```text
mdm.customer.view
mdm.project.view
mdm.device.view
mdm.serial.search
ticket.read
ticket.create
intake.create
intake.read
intake.review
intake.confirm
intake.convert
intake.reject
intake.mark_duplicate
intake.attachment.manage
intake.acknowledge
intake.retry
```

### `REP_LEADERSHIP_VIEWER`

```text
ticket.read
report.view
report.drill_down
report.export
report.saved_view.manage
```

## 10. Legacy Permission Set Compatibility

Aliases:

```text
DISPATCHER → TKT_DISPATCHER
TL_L1 → TKT_TEAM_LEAD
TL_L2 → TKT_TEAM_LEAD
TL_L3 → TKT_TEAM_LEAD
ENG_L1 → TKT_SUPPORT_ENGINEER
ENG_L2 → TKT_SUPPORT_ENGINEER
ENG_L3 → TKT_SUPPORT_ENGINEER
TKT_AGENT → TKT_SUPPORT_ENGINEER
```

Rules:

- Chỉ đồng bộ mapping cho alias đã tồn tại trên SharePoint.
- Không tạo alias chưa tồn tại.
- Không đổi Title/Description của alias.
- Không thay đổi assignment đang trỏ tới alias.
- Mapping ngoài manifest hoặc ngoài mapping kế thừa được báo cáo nhưng không xóa.
- Permission Set mới phải dùng canonical code.

## 11. SharePoint Schema Preflight

### Required lists and fields

```text
TSS_PermissionActions
  ActionCode: required
  Title: required
  Category: optional

TSS_PermissionSets
  PermissionSetCode: required
  Title: required
  Description: required

TSS_PermissionSetActions
  PermissionSetId: required lookup → TSS_PermissionSets
  PermissionActionId: required lookup → TSS_PermissionActions
```

Preflight đọc field metadata và xác minh lookup target bằng list ID/title trước mọi POST. `Category` là optional vì snapshot local chưa chứng minh field này tồn tại; nếu có, script ghi `ADM`, `MDM`, `SLA`, `FRM`, `TKT`, `INT` hoặc `REP`, nếu không có thì cảnh báo và tiếp tục.

Thiếu list/field/lookup target bắt buộc làm migration dừng trước khi ghi.

## 12. Manifest Validation

Trước khi đọc current catalog, script kiểm tra:

- Chính xác 68 ActionCode và 7 canonical PermissionSetCode.
- Không trùng ActionCode hoặc PermissionSetCode.
- Mã đã trim, lowercase và khớp dot-separated convention.
- Category thuộc tập cho phép.
- Title/Description không rỗng.
- Mọi mapping tham chiếu ActionCode có trong manifest.
- Mọi alias tham chiếu canonical set có trong manifest.
- `ADM_SYS_ADMIN` chứa toàn bộ ActionCode.

Validation failure ném lỗi có context và không phát request ghi.

## 13. Read And Planning Flow

1. Kiểm tra origin và target site.
2. Validate manifest.
3. Preflight list/field/lookup schema.
4. Đọc toàn bộ Action, Set và Set–Action mapping bằng pagination.
5. Phát hiện duplicate business keys hoặc duplicate mapping hiện hữu.
6. Tạo migration plan gồm:
   - `createActions`;
   - `updateActions`;
   - `createPermissionSets`;
   - `updatePermissionSets`;
   - `createMappings`;
   - `unchanged`;
   - `extraMappings`;
   - `detectedAliases`;
   - `warnings`.
7. Hiển thị summary và `console.table` cho từng nhóm.
8. Nếu `apply !== true`, trả plan và kết thúc không ghi.

Pagination phải dùng `nextLink`, page size dưới `5000` và không dùng OData `ne`.

## 14. Apply Flow

Khi `apply: true`:

1. Lấy request digest từ target site.
2. Tạo Action còn thiếu.
3. Cập nhật Title và Category của Action thay đổi.
4. Tạo Permission Set còn thiếu.
5. Cập nhật Title và Description của canonical Set thay đổi.
6. Đọc lại Action/Set để lấy numeric IDs chính xác.
7. Tạo mapping còn thiếu bằng payload:

```js
{
  PermissionSetIdId: permissionSetId,
  PermissionActionIdId: permissionActionId
}
```

8. Đồng bộ mapping còn thiếu cho alias đã tồn tại.
9. Đọc lại cả ba list và so sánh với manifest.
10. Chỉ báo success nếu không còn Action, Set hoặc required mapping bị thiếu.

Write chạy tuần tự. Script không gọi DELETE và không prune extra mapping.

## 15. Error And Retry Contract

- Preflight và manifest validation fail trước mọi write.
- HTTP lỗi được chuẩn hóa với method, URL, status và response body rút gọn; không log cookie/token.
- Retry tối đa ba lần cho `429` và `503`.
- Ưu tiên header `Retry-After`; nếu không có dùng exponential backoff có giới hạn.
- Mutation fail-fast ở operation đầu tiên bị lỗi.
- Kết quả lỗi chứa danh sách operation đã hoàn tất để người dùng biết partial state.
- Không rollback tự động vì SharePoint không có transaction xuyên list.
- Có thể chạy lại cùng script an toàn; plan mới chỉ chứa phần còn thiếu hoặc thay đổi.
- Request digest được refresh khi hết hạn trong một lần chạy dài.

## 16. Idempotency And Conflict Rules

- Action business key: normalized `ActionCode`.
- Permission Set business key: normalized `PermissionSetCode`.
- Mapping business key: `PermissionSetId + PermissionActionId`.
- Existing duplicate Action/Set business key làm preflight fail; script không tự chọn bản ghi thắng.
- Duplicate mapping được cảnh báo; một mapping hợp lệ vẫn thỏa required relation nhưng script không xóa duplicate.
- Existing extra Action/Set/mapping được báo cáo và giữ nguyên.
- Chỉ canonical Set được cập nhật metadata; alias chỉ nhận missing mappings.

## 17. Verification And Testing

### Static verification

```powershell
node --check .docs/knowledge/sharepoint/migrate-tss-permissions.js
```

### Pure helper tests with injected `fetchImpl`

- List rỗng lập kế hoạch tạo 68 Action, 7 Set và toàn bộ mapping.
- Current state đúng hoàn toàn tạo zero mutation.
- Thiếu một phần mapping chỉ tạo mapping thiếu.
- Alias tồn tại nhận mapping canonical; alias không tồn tại không được tạo.
- Missing required list/field/lookup target dừng trước POST.
- Optional Category thiếu chỉ tạo warning.
- Duplicate manifest/current business key bị từ chối.
- `429`/`503` retry đúng giới hạn; lỗi khác fail-fast.
- Partial mutation có thể rerun và hội tụ.
- Verification đọc lại phát hiện thiếu mapping và không báo success sai.

Test harness có thể chạy bằng Node với fake REST responses nhưng không tạo thêm dependency hoặc persistent test artifact ngoài phạm vi nếu không cần thiết.

### Knowledge verification

- Cập nhật `.docs/knowledge/sharepoint/README.md` bằng link tương đối và hướng dẫn dry-run/apply.
- Re-read script và README.
- Kiểm tra không còn placeholder/TODO.
- Validate link tương đối trong file thay đổi.
- So sánh SHA-256 của SRS trước/sau để chứng minh SRS không đổi.
- Chạy `git status --short` và chỉ báo các file liên quan; không stage, commit hoặc push.

## 18. Usage Contract

1. Mở một trang thuộc `https://ctinhn.sharepoint.com` bằng tài khoản có quyền ghi ba list.
2. Mở Chrome DevTools → Console.
3. Paste toàn bộ `migrate-tss-permissions.js`.
4. Chạy dry-run:

```js
const plan = await migrateTssPermissions();
```

5. Review summary, create/update tables, warning và extra mappings.
6. Khi đã xác nhận, chạy:

```js
const result = await migrateTssPermissions({ apply: true });
```

7. Lưu summary nếu cần audit triển khai.

Không chạy `apply: true` từ origin khác tenant, bằng tài khoản không rõ quyền hoặc khi preflight có warning chưa được hiểu.

## 19. Traceability

| Design area | Requirement/evidence |
| --- | --- |
| Action catalog | 70 FR thuộc ADM/MDM/SLA/FRM/TKT/INT/REP; loại xử lý System-only |
| Permission Set actors | SRS Actor model và Actor của từng FR/Screen Contract |
| RBAC chain | ADM-FR-07–09, ADM-BR-07–08, ADM-FL-04–05 |
| SharePoint lists | `TSS_PermissionActions`, `TSS_PermissionSets`, confirmed `TSS_PermissionSetActions` |
| No assignments | Tách catalog dùng chung khỏi principal/Data Scope theo môi trường |
| Safe migration | Project SharePoint rules, pagination, lookup numeric IDs, no secret |
| Local knowledge | `.docs/knowledge/sharepoint` placement và README index |

## 20. Handoff Gate

Sau khi người dùng review và duyệt spec này:

1. Dùng `superpowers:writing-plans` để tạo implementation plan chi tiết.
2. Plan phải dùng test-first cho manifest validation, planning, REST adapter và retry behavior.
3. Chỉ sau khi plan được duyệt mới viết migration script.
4. Không thực hiện Git mutation nếu người dùng không yêu cầu rõ trong lượt hiện tại.

