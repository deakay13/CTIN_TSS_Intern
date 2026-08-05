# REP — Phased Delivery Roadmap Design Spec

> **Date:** 2026-07-29<br>
> **Design status:** BA-locked audit draft; awaiting consolidated user review<br>
> **Execution status:** BA-locked phase designs complete as drafts; implementation planning is blocked pending consolidated user approval<br>
> **Authority:** BA-locked
> **Module:** REP — Dashboard và Báo cáo

## 1. Executive Summary

REP được triển khai theo contract-first và mock-first để phát triển song song với ADM, TKT, SLA, MDM và FRM. REP-0 chốt ranh giới và contract. Sau REP-0, dashboard shell, drill-down, các nhóm report, Saved View và export có thể phát triển trên mock theo những workstream độc lập. REP-4 là điểm hội tụ để thay mock bằng adapter thật, tối ưu query và cut over production.

Roadmap không ép mọi workstream chạy tuần tự:

```text
REP-0 Contract foundation
  → { REP-1, REP-2A, REP-2B, REP-2C, REP-3 }
  → REP-4 Real integration, performance and cutover
```

REP-2 được tách thành ba nhánh vì drill-down/SLA Risk, workload và Customer/Project/SLA Timeline là các use case độc lập, có data source và tiêu chí nghiệm thu khác nhau. Mỗi nhánh có design spec và implementation plan riêng.

## 2. Sources And Precedence

- [`AGENTS.md`](../../../AGENTS.md).
- [`REP trong SRS hợp nhất`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-rep).
- [`REP — SharePoint Lists theo SRS`](../../../.docs/documents/tss-rep-sharepoint-lists-srs-v2.md).
- [`REP feature index`](../../../.docs/features/rep/README.md).
- [`REP Phase 0 contract foundation`](./2026-07-29-rep-phase-0-contract-foundation-design.md).

SRS hợp nhất là nguồn yêu cầu chuẩn. Roadmap quyết định cách chia delivery nhưng không đổi nội dung FR, BR, Flow, Data Contract hoặc Screen Contract.

## BA-Locked Authority And Open Questions

### Nhãn nguồn bắt buộc

Mọi behavior trong design spec và implementation plan phải mang ít nhất một
nguồn:

| Nhãn | Ý nghĩa | Có được tạo behavior sản phẩm không? |
| --- | --- | --- |
| `BA` | Nội dung viết trực tiếp trong `REP-FR`, `REP-BR`, `REP-FL`, `REP-SC`, Data Contract hoặc NFR hợp nhất | Có, đúng nguyên văn/ngữ nghĩa BA |
| `BA-DERIVED` | Dòng `Nghiệm thu — Suy ra` đã nằm trong SRS hợp nhất | Có, vì đã được tài liệu BA hợp nhất chấp nhận |
| `TECH-MIN` | Cấu trúc kỹ thuật tối thiểu để hiện thực BA: interface, mapper, policy, ViewModel generation, adapter, test seam | Không; không được thêm action, màn hình, field, format hoặc workflow mới |
| `BA-OPEN` | BA chưa xác định đủ để có đúng một cách triển khai | Không; task liên quan phải dừng tại gate xác nhận |

Một model triển khai không được biến `TECH-MIN` thành yêu cầu sản phẩm và
không được chọn đáp án thay cho `BA-OPEN`.

### BA-OPEN registry

| ID | Nội dung BA chưa khóa | Phase bị ảnh hưởng | Gate |
| --- | --- | --- | --- |
| `BA-OPEN-01` | Action code chính xác để xem Dashboard/Report/Drill-down; SRS chỉ nêu RBAC tổng quát, không nêu code | REP-0, REP-1, REP-2A/B/C, REP-4 | Xác nhận với ADM/BA trước production adapter/cutover |
| `BA-OPEN-02` | Action code chính xác cho create/update/share Saved View, cùng quy tắc so sánh tên trùng; SRS chỉ nói share cần permission và tên không trùng theo owner | REP-0, REP-3, REP-4 | Không hard-code action code hoặc normalization mới; production mapping chờ ADM/BA |
| `BA-OPEN-03` (partial) | Time range áp vào `Created`, `ClosedAt` hay event time cho từng KPI/report; REP-2B đã chốt: In Progress/Waiting/Overdue tại `toExclusive`, Closed theo `ClosedAt`, Worklog theo `OccurredAt` trong kỳ | REP-0, REP-1, REP-2A/C, REP-4 | Không chốt query production ngoài matrix REP-2B trước khi có BA xác nhận |
| `BA-OPEN-04` | KPI Critical, Unassigned, At Risk, Breached có phải tập con của Open hay đếm trên toàn effective filter | REP-0, REP-1, REP-2A, REP-4 | Không thêm điều kiện `Open` nếu BA chưa xác nhận |
| `BA-OPEN-05` (đã chốt) | SLA Risk chỉ gồm `At Risk`/`Breached`; ưu tiên `remainingMinutes ASC` (không âm), `Severity.Level ASC`, `ProjectCode ASC`, `TicketId ASC` | REP-2A, REP-4 | Không tạo Overdue riêng; `ProjectSLAMappings.Priority` không tham gia; Workload dùng rule riêng của `BA-OPEN-06` |
| `BA-OPEN-06` (closed) | Workload Overdue: Ticket SLA `Breached` và Ticket chưa `Closed`/`Cancelled`/`Soft Deleted` tại `toExclusive`; Worklog là `SUM(DurationMinutes)` trong kỳ, không Worklog là `0`, một activity thiếu/âm/invalid làm group unavailable | REP-2B, REP-4 | `GO` công thức Overdue và Worklog; unavailable hiển thị `—`, không coi missing là `0` |
| `BA-OPEN-07` | Phép aggregate cho response/resolution time và xử lý actual time thiếu; Top N/tie-break; xử lý TicketType/RootCause thiếu | REP-2C, REP-4 | Không tự chọn average/sum/median, không thay missing bằng `0`, không hard-code Top N/`Unknown` hoặc tự loại missing |
| `BA-OPEN-08` (closed) | Mỗi ngày `Asia/Ho_Chi_Minh` × Severity từ SLA Definition snapshot × version; tỷ lệ từng metric = distinct TicketSLA có event / TicketSLA đủ điều kiện | REP-2C, REP-4 | Warning/Breach/Pause/Resume từ SLA event; escalation chỉ SLA outbox `Sent + EscalateL*`, unavailable trước/giao cắt cutover |
| `BA-OPEN-09` | Nhánh PDF dùng print-friendly view hay Power Automate | REP-3, REP-4 | Không tự xây cả hai; CSV/Excel vẫn triển khai theo BA |
| `BA-OPEN-10` | Synchronous row limit, background threshold và integration nhận background report | REP-3, REP-4 | Giá trị phải inject/configure; không hard-code production |
| `BA-OPEN-11` | Cú pháp/semantics chính xác của `TSS_ReportSavedViews.SharedScope` | REP-3, REP-4 | Không tự định nghĩa JSON/text encoding; mock chỉ dùng opaque string |
| `BA-OPEN-12` | Internal field names, lookup/person payload và source mapping thực tế của các list REP/TKT/SLA/ADM/MDM/FRM | REP-4 | Bắt buộc discovery/verification; không suy ra từ display name |
| `BA-OPEN-13` | `Unassigned` nghĩa là thiếu Primary Assignee, thiếu Assigned Team hay thiếu cả hai | REP-0, REP-1, REP-2A, REP-4 | Mock giữ fact `Unassigned` riêng; không chốt predicate production |
| `BA-OPEN-14` | Timezone hiệu lực lấy từ tenant hay user và quy tắc ưu tiên/DST | REP-0 đến REP-4 | Contract giữ timezone đã resolve; không tự chọn nguồn/config production |
| `BA-OPEN-15` | Ngoài Operations Dashboard, default là 30 ngày hay “kỳ hiện tại” theo `REP-BR-02` | REP-0, REP-2A/B/C, REP-3, REP-4 | Dashboard dùng 30 ngày; report khác không tự chọn default |
| `BA-OPEN-16` | Dataset/cột/thứ tự cột export cho từng ReportType và row count tính trên aggregate rows hay Ticket rows | REP-0, REP-3, REP-4 | Chỉ dựng projection seam; file production chờ BA schema |
| `BA-OPEN-17` | Grain của Customer/Project report: Customer, Project hay cặp Customer–Project | REP-0, REP-2C, REP-3, REP-4 | Read model/mock không được biến một grain thành behavior production |

### Audit REP-0 bắt buộc

REP-0 design và plan cũ có một số quyết định kỹ thuật đã được duyệt trong
hội thoại nhưng không có nguồn BA trực tiếp. Trước khi thực thi REP-0:

- chỉ giữ `report.export` là action code BA đã nêu;
- thay các action code xem/save/share chưa xác nhận bằng capability nội bộ
  hoặc port method không gắn code production;
- không coi Critical/Unassigned/At Risk/Breached là tập con của Open nếu
  `BA-OPEN-04` chưa được chốt;
- không tự định nghĩa `Unassigned` từ riêng Primary Assignee khi
  `BA-OPEN-13` chưa được chốt;
- dùng đúng status/severity từ SRS, không thêm alias nghiệp vụ;
- cập nhật REP-0 implementation plan sau khi design BA-locked được duyệt.

## 3. Delivery Approach Decision

| Phương án | Quyết định |
| --- | --- |
| Chạy tuần tự REP-1 → REP-4 | Không chọn làm mặc định vì kéo dài critical path và không tận dụng contract/mock của REP-0. |
| Chia REP-2 thành các workstream song song | **Được chọn.** Mỗi nhóm report có owner, test và completion gate riêng. |
| Chia phase theo nguồn ADM/TKT/SLA | Không chọn vì biến dependency integration thành dependency phát triển và làm REP phải chờ module nguồn. |

## 4. Global Delivery Rules

- REP-0 là prerequisite bắt buộc trước mọi implementation plan REP khác.
- Contract public thuộc REP-0. Workstream sau không tự sửa contract để giải quyết nhu cầu cục bộ.
- Khi contract cần đổi, cập nhật REP-0 spec, contract tests và mọi consumer bị ảnh hưởng trước.
- REP-1 đến REP-3 dùng mock adapters làm đường phát triển chính.
- Cross-feature mapping chỉ xuất hiện trong composition/runtime adapters.
- Không import model/repository nội bộ giữa REP và ADM/TKT/SLA/MDM/FRM.
- Mọi query dùng cùng immutable `ReportQuery`, Data Scope tại nguồn và default 30 ngày.
- Mỗi phase có design spec, implementation plan, test evidence và review gate riêng.
- Mỗi task trong plan phải có mục `BA Trace` chỉ ra FR/BR/FL/SC/Data Contract
  tương ứng.
- Nếu một task chạm `BA-OPEN`, task chỉ được dựng seam/mock/contract không
  quyết định behavior; bước quyết định phải ghi rõ `STOP`.
- Fixture tại BA-OPEN chỉ được chứa expected fact/output để test UI/port; không
  được chứa algorithm rồi tái sử dụng algorithm đó làm production policy.
- Không đăng ký hai dashboard/report route cạnh tranh trong cùng runtime.
- Không tự stage, commit, push hoặc tạo PR.

## 5. REP-0 — Contract Foundation

### Primary responsibility

Chốt REP-owned domain contracts, ports, policies, fixtures, mock adapters và reusable contract tests.

### SRS coverage

REP-0 không nghiệm thu UI FR. Phase này chốt semantics dùng chung cho `REP-BR-01` đến `REP-BR-09`, filter, Data Scope, KPI, drill-down consistency, Saved View và export.

### Produces

- `IReportFilterInput`, `INormalizedReportFilter`, `IReportAccessContext`, `IReportQuery`.
- KPI/report read models.
- Authorization/read/Saved View/export ports.
- Deterministic fixtures.
- Mock adapters.
- Contract and security test suites.

### Completion gate

Theo [`REP Phase 0 Completion Gate`](./2026-07-29-rep-phase-0-contract-foundation-design.md#21-phase-0-completion-gate).

## 6. REP-1 — Dashboard And Filter Shell

### Primary responsibility

Xây Operations Dashboard shell, global filters và independent widget state; migrate dashboard hiện tại vào bounded feature `reporting`.

### SRS ownership

- `REP-FR-01` — KPI vận hành.
- `REP-FR-02` — Bộ lọc báo cáo.
- `REP-FL-01`.
- Phần Apply/filter shell của `REP-FL-02`.
- Dashboard/filter shell của `REP-SC-01`.
- Filter input/action nền của `REP-SC-02`.

### In scope

- KPI New/Open/In Progress/Waiting/Resolved/Closed.
- Critical, Unassigned, At Risk và Breached.
- Default 30 ngày.
- Filter time, Region, Customer, Project, Team, Assignee, TicketType, Severity, Status và SLA Status.
- Mỗi widget có loading, empty, error và retry riêng.
- Request generation để bỏ stale response.
- Responsive mobile/tablet/desktop.
- Migrate `operationsDashboard` mà không tạo route thứ hai.
- Stable widget slots cho SLA Risk, Workload, Customer/Project và Saved Views; dữ liệu/chức năng thật của các slot thuộc REP-2A/2B/2C/3.

### Out of scope

- Ticket drill-down.
- Workload detail.
- Customer/Project report.
- SLA timeline.
- Saved View/export.
- SharePoint adapter thật.
- Functional SLA Risk, Workload, Customer/Project và Saved View widgets.

### Completion gate

- Tất cả KPI khớp fixture và `REP-BR-03`.
- Apply làm mới mọi widget bằng cùng filter/timezone.
- Widget lỗi không làm hỏng widget khác.
- Empty data trả KPI `0`.
- Filter value ngoài scope bị loại/chặn.
- Mobile `<= 768px`, tablet `769–1024px`, desktop `>= 1025px` đạt layout checkpoint.
- Runtime chỉ có một Operations Dashboard route.

### Detailed spec

`docs/superpowers/specs/2026-07-30-rep-phase-1-dashboard-filter-design.md`

## 7. REP-2A — Drill-down And SLA Risk

### Primary responsibility

Cho phép KPI/chart mở Ticket list tương ứng và cung cấp danh sách SLA Risk/Overdue ưu tiên.

### SRS ownership

- `REP-FR-03` — Drill-down.
- `REP-FR-04` — SLA Risk và Overdue.
- Phần drill-down của `REP-FL-02`.
- Phần SLA Risk của `REP-FL-01`.
- `REP-BR-04`, `REP-BR-05`.

### In scope

- Drill-down từ mọi `ReportMetricKey`.
- Giữ nguyên normalized filter, timezone và Data Scope.
- Pagination/continuation contract.
- SLA Risk sorting theo remaining time, Severity và Project.
- At Risk/Breached/Critical visual priority.
- Điều hướng Ticket detail qua route contract; policy vẫn được kiểm tra lại tại detail.

### Completion gate

- Tổng tập drill-down giải thích được KPI nguồn.
- Không truyền effective scope qua URL/navigation state.
- Ticket detail ngoài quyền bị chặn.
- SLA lấy từ snapshot/event, không tính lại từ definition hiện tại.
- Trang kế tiếp không mở rộng Data Scope.
- Independent loading/empty/error/retry và responsive checkpoints đạt.

### Detailed spec

`docs/superpowers/specs/2026-07-30-rep-phase-2a-drilldown-sla-risk-design.md`

## 8. REP-2B — Workload Report

### Primary responsibility

Cung cấp workload theo Team/Engineer và hỗ trợ drill-down để cân bằng phân công.

### SRS ownership

- `REP-FR-05` — Workload report.
- `REP-FL-03`.
- `REP-BR-08`.

### In scope

- Assigned, In Progress, Waiting, Overdue và Closed counts.
- Worklog duration theo Team/Engineer.
- Sort/group và filter kỳ/team.
- Duration unavailable hiển thị `—`.
- Drill-down engineer dùng contract REP-2A.
- Dữ liệu lớn trả summary/background outcome thay vì full scan.

### Completion gate

- Workload aggregate khớp fixture facts.
- Engineer drill-down chỉ trả Ticket trong scope.
- Missing duration không bị tính thành `0`.
- Không double-count Worklog khi Ticket có nhiều activity.
- Query/report state độc lập, responsive checkpoints đạt.

### Detailed spec

`docs/superpowers/specs/2026-07-30-rep-phase-2b-workload-design.md`

## 9. REP-2C — Customer/Project And SLA Timeline

### Primary responsibility

Cung cấp báo cáo Customer/Project và SLA timeline dựa trên snapshot/event lịch sử.

### SRS ownership

- `REP-FR-06` — Customer/Project report.
- `REP-FR-07` — SLA timeline report.
- `REP-FL-04`.
- `REP-BR-04`, `REP-BR-07`.

### In scope

- Ticket volume.
- SLA met/breached.
- Response/resolution time using the BA-approved aggregate.
- Top TicketType/RootCause.
- Timeline warning, breach, pause, resume và escalation.
- Ratio theo Severity/SLA Definition.
- `NotConfigured` hiển thị riêng.
- Drill-down dùng contract REP-2A.

### Completion gate

- Customer/Project selector chỉ hiển thị scope hợp lệ.
- Project ngoài scope bị ẩn/chặn.
- KPI và drill-down dùng cùng kỳ/filter.
- Timeline giữ đúng event time/timezone.
- Publish SLA Definition version mới không làm thay đổi lịch sử report.
- Missing SLA hiển thị `NotConfigured`.
- Responsive checkpoints đạt.

### Detailed spec

`docs/superpowers/specs/2026-07-30-rep-phase-2c-customer-sla-design.md`

## 10. REP-3 — Saved View And Export

### Primary responsibility

Lưu/khôi phục/chia sẻ filter intent và xuất dữ liệu theo current permission/scope.

### SRS ownership

- `REP-FR-08` — Export.
- `REP-FR-09` — Saved View.
- `REP-FL-05`.
- `REP-SC-03`.
- `REP-BR-06`, `REP-BR-09`.

### In scope

- Saved View cá nhân.
- Share theo permission/shared metadata.
- Unique view name theo owner.
- Filter schema parse/sanitize.
- Re-resolve permission/Data Scope khi mở view.
- Export confirm hiển thị row count và scope reminder.
- CSV/Excel synchronous mock path.
- Outcome thu hẹp filter/background khi vượt limit.
- Print-friendly/PDF UX contract nếu được dùng; infrastructure thật thuộc REP-4.

### Completion gate

- Effective scope không nằm trong `FilterJson`.
- Owner-only update được enforce tại service.
- Share cần permission theo `REP-FR-09`/`REP-BR-09`; action code production là
  `BA-OPEN-02`.
- Export re-resolve `report.export`.
- Saved View cũ/out-of-scope không làm mở rộng quyền.
- File mock chỉ chứa dữ liệu của effective query.
- Duplicate name, invalid schema và row-limit path có test.
- Confirm dialog đạt responsive checkpoints.

### Detailed spec

`docs/superpowers/specs/2026-07-30-rep-phase-3-saved-view-export-design.md`

## 11. REP-4 — Real Integration, Performance And Cutover

### Primary responsibility

Thay mock bằng adapter thật, xác minh query/performance/security và cut over production.

### SRS ownership

- `REP-FR-10` — Tối ưu query.
- Production integration gate cho `REP-FR-01` đến `REP-FR-09`.
- `REP-BR-01`, `REP-BR-02`, `REP-BR-04`, `REP-BR-06`, `REP-BR-08`.

### Integration inputs

| Module/source | Contract cần có |
| --- | --- |
| ADM | REP action catalog, effective Data Scope, Support Team identity và deny-by-default adapter |
| TKT | Ticket snapshot fields, assigned Team/Assignee, Ticket/Activity queries và detail route |
| SLA | Ticket SLA snapshot và SLA events |
| MDM | Customer, Project và Severity dimension mapping |
| FRM/TKT resolution | RootCause/Form Summary mapping |
| SharePoint | Internal field names, lookup/person payload, index và pagination |

### Sub-gates

#### REP-4A — Adapter readiness

- ADM authorization adapter.
- SharePoint report read repository.
- Saved View repository.
- Export adapter.
- Internal field mapping được xác minh.

#### REP-4B — Query and performance

- Default 30 ngày.
- Indexed filters.
- Select tối thiểu.
- Pagination qua continuation/`nextLink`.
- Không OData `ne` trên list lớn.
- Không `$top >= 5000`.
- Không full client aggregation.
- `TSS_ReportSummary`/background strategy cho dữ liệu lớn.

#### REP-4C — Security and consistency

- Mock và real adapter cùng vượt contract suite.
- Data Scope leakage tests.
- KPI ↔ drill-down ↔ export consistency.
- Saved View re-scope.
- Cross-module permission denied paths.

#### REP-4D — Cutover

- Production composition không còn mock REP dependency.
- Một dashboard route.
- Safe error/retry evidence đủ để xác minh các NFR hiện có.
- Rollback path trở lại runtime trước cutover được xác định.

### Completion gate

- Không còn mock adapter trên production REP path.
- Không có query ngoài effective Data Scope.
- KPI, drill-down và export nhất quán.
- Query plan đáp ứng index/pagination/no-full-scan.
- Saved View và export dùng SharePoint contract đã xác minh.
- Production-like tests và responsive regression pass.

### Detailed spec

`docs/superpowers/specs/2026-07-30-rep-phase-4-integration-cutover-design.md`

Nếu REP-4 không thể giữ trong một implementation plan có review gate rõ ràng, 4A–4D phải trở thành các plan riêng; không gộp thành một task dài.

## 12. Dependency And Parallelization Rules

| Workstream | Có thể bắt đầu sau | Điều kiện gắn UI/runtime |
| --- | --- | --- |
| REP-1 | REP-0 | REP-0 mock runtime/contracts |
| REP-2A | REP-0 | Filter shell REP-1 cho UI; service/policy có thể làm trước |
| REP-2B | REP-0 | Filter shell REP-1 và drill-down contract REP-2A cho UI hoàn chỉnh |
| REP-2C | REP-0 | Filter shell REP-1 và drill-down contract REP-2A cho UI hoàn chỉnh |
| REP-3 | REP-0 | Filter shell REP-1 cho Save/Export actions |
| REP-4 | REP-0; adapter skeleton có thể làm sớm | Các feature mock đạt gate và module nguồn có contract thật |

REP-2A/B/C và REP-3 không sửa cùng một UI shell file song song. Shared UI integration được thực hiện qua public components/slots hoặc một integration task có owner duy nhất.

## 13. Traceability Matrix

| Requirement | Primary phase | Integration verification |
| --- | --- | --- |
| REP-FR-01 | REP-1 | REP-4 |
| REP-FR-02 | REP-1 | REP-4 |
| REP-FR-03 | REP-2A | REP-4 |
| REP-FR-04 | REP-2A | REP-4 |
| REP-FR-05 | REP-2B | REP-4 |
| REP-FR-06 | REP-2C | REP-4 |
| REP-FR-07 | REP-2C | REP-4 |
| REP-FR-08 | REP-3 | REP-4 |
| REP-FR-09 | REP-3 | REP-4 |
| REP-FR-10 | REP-4 | REP-4 |

Mỗi FR có đúng một phase chịu trách nhiệm delivery chính. REP-4 xác minh integration nhưng không được âm thầm viết lại business behavior của phase nguồn.

## 14. Common Quality Gates

Mọi phase có UI phải kiểm tra:

- mobile `<= 768px`;
- tablet `769–1024px`;
- desktop `>= 1025px`;
- loading, empty, error và retry;
- keyboard/focus/accessible name;
- stale response khi đổi filter nhanh.

Mọi phase có data query phải kiểm tra:

- permission trước repository;
- filter AND effective scope;
- default 30 ngày/timezone;
- không trả raw source model;
- deterministic fixture và contract tests;
- denied path không gọi data repository.

## 15. Documentation And Planning Chain

Thứ tự cho từng phase/workstream:

1. Brainstorm và duyệt design.
2. Ghi design spec riêng.
3. User review design spec.
4. Viết implementation plan riêng.
5. Thực thi bằng test-driven tasks.
6. Verify code/test/layout.
7. Ghi history/knowledge chỉ khi người dùng yêu cầu hoặc kết quả cần lưu bền vững.

Roadmap này không thay thế design spec chi tiết và không phải implementation plan.

## 16. Recommended Execution Order

1. Duyệt hợp nhất roadmap và design REP-0 đến REP-4.
2. Regenerate REP-0 implementation plan từ bản audit đã duyệt rồi thực thi
   contract foundation.
3. Sau khi REP-0 contract tồn tại, có thể triển khai song song REP-1 và các
   slice service/policy độc lập của REP-2A, REP-2B, REP-2C, REP-3.
4. Tích hợp UI theo một owner/task tuần tự để tránh conflict shared shell.
5. Chuẩn bị REP-4A adapter skeleton/contract tests khi source contract sẵn
   sàng; không bind production route.
6. Thực hiện REP-4B rồi REP-4C trên adapter đã xác minh.
7. Chỉ thực hiện REP-4D khi toàn bộ integration/security/performance gate đạt.

## 17. Risks And Controls

| Rủi ro | Kiểm soát |
| --- | --- |
| REP-2 trở thành một plan quá lớn | Tách 2A/2B/2C với spec và gate riêng |
| Workstream sửa contract tùy ý | REP-0 là owner contract; contract change có review riêng |
| Parallel UI gây conflict | Shared shell có một integration owner và component slots ổn định |
| Mock che giấu mapping sai | Real adapter chạy cùng reusable contract suite |
| REP-4 trở thành “big bang” | Chia 4A–4D thành sub-gates/plan riêng khi cần |
| KPI/report khác filter hoặc timezone | Mọi consumer dùng cùng immutable `ReportQuery` |
| Integration làm chậm toàn REP | Chỉ production completion bị khóa; mock development tiếp tục độc lập |

## 18. Handoff

Roadmap và design REP-0 đến REP-4 đã sẵn sàng ở trạng thái draft hợp nhất.
Không viết hoặc thực thi plan REP-0/1/2/3/4 trước khi người dùng duyệt bộ
design BA-locked. Sau khi duyệt, invoke writing-plans, regenerate REP-0 plan và
tạo các plan còn lại với BA Trace/STOP cho từng task.
