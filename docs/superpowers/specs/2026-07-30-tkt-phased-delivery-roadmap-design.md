# TKT — Phased Delivery Roadmap Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** Draft from the user-approved design; awaiting consolidated document review<br>
> **Execution status:** Implementation planning is blocked until this document set is reviewed<br>
> **Authority:** BA-locked<br>
> **Module:** TKT — Vòng đời Ticket

## 1. Executive Summary

TKT được triển khai theo hướng contract-first và capability-first. Code hiện
tại dưới `src/features/tickets/` là Mock UI/source nền để tham khảo bố cục,
route và cách tổ chức; nó không phải contract nghiệp vụ hoặc schema cần giữ
tương thích.

Roadmap được chốt như sau:

```text
TKT-0 Contract foundation
  → {
      TKT-1 Search/Queues,
      TKT-2 Create/Snapshot,
      TKT-3 Triage/Assignment,
      TKT-4 Worklog/SLA milestones,
      TKT-5A Workflow core
    }
  → { TKT-5B Resolve/Approval, TKT-5C Escalate/Reopen/Cancel }
  → Mock Integration Gate
  → { TKT-6A, TKT-6B, TKT-6C, TKT-6D }
  → TKT-6E E2E and cutover
```

Sau TKT-0, năm capability có thể phát triển song song bằng port, fixture và
mock đã khóa. TKT-5B và TKT-5C chỉ phụ thuộc TKT-5A. TKT-6 là điểm hội tụ để
thay mock bằng SharePoint và adapter thật của ADM, MDM, SLA, FRM, INT và
notification.

Roadmap không thêm chức năng ngoài tài liệu BA. Khoảng trống không có đúng một
cách triển khai phải mang mã `TKT-BA-OPEN-*`; model triển khai chỉ được dựng
seam/mock hoặc dừng tại production gate, không được tự chọn đáp án.

## 2. Sources And Precedence

1. [`AGENTS.md`](../../../AGENTS.md).
2. [`TKT trong SRS hợp nhất`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-tkt).
3. [`TKT — SharePoint Lists theo SRS`](../../../.docs/documents/tss-tkt-sharepoint-lists-srs-v2.md).
4. [`TKT feature index`](../../../.docs/features/tkt/README.md).
5. [`Kiến trúc code chuẩn cho một feature`](../../../.docs/knowledge/architecture/feature-code-architecture.md).
6. Các phase design liên kết ở mục 15 của tài liệu này.

Thứ tự ưu tiên khi có xung đột:

```text
SRS/Data Contract
  > AGENTS.md và kiến trúc repository
  > bộ TKT design đã duyệt
  > code Mock UI hiện tại
```

Mock, test cũ, tên TypeScript cũ hoặc SharePoint mapper cũ không được dùng để
lấp khoảng trống của BA.

## 3. Authority Labels

Mọi behavior trong implementation plan sau này phải có một trong các nhãn:

| Nhãn | Ý nghĩa | Có được tạo behavior sản phẩm không? |
| --- | --- | --- |
| `BA` | Viết trực tiếp trong TKT-FR/BR/FL/SC, Data Contract hoặc NFR hợp nhất | Có, đúng ngữ nghĩa BA |
| `BA-DERIVED` | Nằm trong phần “Nghiệm thu — Suy ra” hoặc state machine “Suy ra” của SRS | Có, nhưng runtime config chính thức vẫn thắng |
| `TECH-MIN` | Cấu trúc kỹ thuật tối thiểu: interface, mapper, policy, adapter, fixture, test seam | Không; không được thêm field/action/workflow/màn hình |
| `BA-OPEN` | BA chưa xác định đủ để chỉ còn một cách triển khai | Không; production task liên quan phải dừng |

`TECH-MIN` không được biến thành yêu cầu người dùng. Fixture của một
`BA-OPEN` chỉ mô tả input/output để phát triển UI và contract; nó không phải
thuật toán production.

## 4. Approved Delivery Decision

| Phương án | Quyết định |
| --- | --- |
| Làm tuần tự theo FL-01 → FL-05 | Không chọn vì khóa các nhóm độc lập sau create flow |
| Contract-first rồi chia capability | **Được chọn** để query, create, triage, activity và workflow core chạy song song |
| Chia theo tầng Models → Repository → Service → UI | Không chọn vì chỉ phát hiện lệch contract khi tích hợp cuối |

TKT-0 là prerequisite duy nhất cho wave capability đầu. Dependency thật được
thay bằng public port và mock. Khả năng phát triển độc lập không đồng nghĩa
production-ready; production readiness chỉ được công nhận tại TKT-6E.

## 5. Current Mock Baseline

### 5.1 Có thể tái sử dụng có chọn lọc

- Route `/tickets`, `/tickets/:ticketId`, `/tickets/new` nếu không xung đột
  Screen Contract.
- Component shell, page layout và responsive pattern sau khi kiểm tra ba
  breakpoint của dự án.
- Cách tổ chức `Page/Component → ViewModel → Service → Repository`.
- Test harness, Fluent UI v8 component và React 17 pattern tương thích.

### 5.2 Không phải nguồn sự thật

- `ITicket` hiện tại dùng `ticketNumber`, `summary`, `source`, `region`,
  `requesterEmail` và SLA JSON nhúng.
- Status hiện tại gồm `Triaged`, `InProgress`, `PendingCustomer`,
  `PendingVendor`, `PendingChange` và thiếu `Pending Approval`.
- Source hiện tại có `Phone`, `Teams`, `Zalo` và thiếu `Manual`.
- Workflow hiện tại hard-code transition và action PascalCase.
- Ticket repository hiện chỉ hỗ trợ `getById/update`; queue mock tải toàn bộ rồi
  lọc trên client.
- Triage hiện yêu cầu SLA policy vô điều kiện, trong khi BA chỉ yêu cầu SLA
  snapshot nếu được cấu hình.
- Assign hiện chỉ lưu assignee, thiếu Team, Collaborator và history contract.
- Resolve/Close hiện thiếu Dynamic Form, versioned response và approval.
- Escalation hiện bắt đầu từ L2, trái phạm vi BA có L1.
- Email template hiện hard-code trong TKT thay vì dùng contract/template được
  BA xác nhận.
- Runtime hiện chỉ cho phép `mock`; `sharepoint` bị từ chối vì adapter chưa đủ.

Không thực hiện migration dữ liệu mock. Khi code cũ xung đột BA, implementation
plan phải thay thế hoặc retire có kiểm soát, không thêm alias nghiệp vụ để giữ
tương thích giả.

## 6. Phase Map And BA Ownership

| Phase | BA ownership chính | Development dependency | Production dependency |
| --- | --- | --- | --- |
| TKT-0 | Contract, vocabulary, ports, fixtures, traceability | Không | Không |
| TKT-1 | TKT-FR-10, TKT-SC-01 | TKT-0 | ADM Data Scope, SharePoint query |
| TKT-2 | TKT-FR-01–02, BR-01–02, FL-01 | TKT-0 | ADM, MDM, SLA, SharePoint consistency |
| TKT-3 | TKT-FR-03–04, BR-02/04, FL-02 | TKT-0; mock transition port | ADM routing/RBAC, MDM, workflow integration |
| TKT-4 | TKT-FR-06–07, BR-07–08, FL-03 | TKT-0; Ticket fixture | SLA, Document Library, SharePoint Activity |
| TKT-5A | TKT-FR-05, BR-03–04/06, state machine | TKT-0 | ADM actions, runtime transition config |
| TKT-5B | TKT-FR-08, BR-05–06, FL-04, SC-03 | TKT-5A; FRM mock | FRM, SLA, notification |
| TKT-5C | TKT-FR-09, BR-03/09, FL-05 | TKT-5A | ADM/routing, SLA, notification |
| TKT-6 | Real adapters, NFR, E2E, cutover | Mock Integration Gate | Tất cả dependency production |

Một requirement chỉ có một phase owner. Phase khác được gọi public contract
nhưng không sao chép policy hoặc định nghĩa lại behavior.

## 7. Parallel Waves

### Wave 0 — Contract freeze

- Chỉ TKT-0 sửa public contract TKT.
- Contract tests và deterministic fixtures phải chạy trước khi mở workstream.
- Mọi thay đổi sau freeze phải quay lại review TKT-0 và cập nhật consumer.

### Wave 1 — Independent capabilities

Chạy song song:

- TKT-1 query/list;
- TKT-2 creation;
- TKT-3 triage/assignment;
- TKT-4 activity/milestone;
- TKT-5A transition engine.

TKT-3 sử dụng mock transition port, không chờ implementation TKT-5A.

### Wave 2 — Workflow outcomes

- TKT-5B và TKT-5C chạy song song sau khi TKT-5A contract/test ổn định.
- Không workstream nào tự sửa transition table để đáp ứng flow cục bộ.

### Mock Integration Gate

Gate không thêm feature. Nó kiểm tra một runtime mock duy nhất đi qua:

- create;
- triage và assign/reassign;
- start work, Worklog, milestone, wait/resume;
- resolve có/không approval, approve/reject, close;
- escalate, reopen và cancel;
- My Tickets/Team Queue theo scope.

Mọi mutation phải để lại Activity/Audit/intent theo contract và không còn
legacy status/channel trên đường chạy mới.

### Wave 3 — Production adapters

TKT-6A đến TKT-6D có thể chia song song theo ownership. TKT-6E chỉ bắt đầu khi
adapter contract suite đã qua và production-blocking BA-OPEN đã được giải
quyết.

## 8. Global Execution Rules

Một team/model nhận phase phải:

1. Đọc roadmap, TKT-0 và đúng phase spec được giao.
2. Đọc source hiện tại trước khi sửa; không ghi đè thay đổi ngoài scope.
3. Chỉ dùng public contract đã khóa; không import implementation nội bộ của
   ADM, MDM, SLA, FRM, INT hoặc phase TKT khác.
4. Dùng fixture/mock cho dependency chưa sẵn sàng.
5. Không sửa composition root/runtime chung trong branch capability, trừ task
   integration được ghi rõ.
6. Không thêm action code, field, Choice, transition, notification channel,
   default, format hoặc fallback chưa có BA.
7. Gắn `STOP` khi task chạm production-blocking `TKT-BA-OPEN`.
8. Không tuyên bố production-ready khi chỉ chạy mock.
9. Có BA Trace, test evidence và danh sách STOP trong handoff.
10. Không tự stage, commit, push hoặc tạo PR.

## 9. Architecture And Ownership

Mọi phase tuân theo:

```text
Page/Component
  → ViewModel
  → use-case Service
  → Repository/External Port
```

- Component không gọi repository hoặc SharePoint.
- ViewModel không chứa OData, mapping hoặc workflow rule.
- Service điều phối một use case và gọi policy thuần.
- Repository chỉ query, mapping và persistence.
- Action/RBAC/transition policy không nằm trong repository.
- Mapper, query builder và serializer được tách khi có trách nhiệm độc lập.
- File khoảng 250 dòng hoặc trộn nhiều nhóm trách nhiệm phải được review tách
  theo trách nhiệm.
- Không tạo folder/index/abstraction rỗng để chuẩn bị trước.
- Chỉ export public contract cần cho consumer qua `src/features/tickets/index.ts`.

Logical ownership:

| Phase | Sở hữu | Không được sửa đơn phương |
| --- | --- | --- |
| TKT-0 | Canonical constants, public models/ports, fixtures contract | UI/use case cụ thể |
| TKT-1 | Query service, queue VM/UI | Create/workflow/activity |
| TKT-2 | Creation policy/service/form | Queue/triage/workflow |
| TKT-3 | Triage/assignment policy/service/UI | Transition implementation |
| TKT-4 | Activity/milestone policy/service/UI | Ticket mutation ngoài contract |
| TKT-5A | Transition/authorization/concurrency policy | Query/create/activity UI |
| TKT-5B | Resolution/approval/close | Exception actions |
| TKT-5C | Escalate/reopen/cancel | Resolution/approval |
| TKT-6 | Persistence/external adapters, composition, E2E | BA behavior đã khóa |

## 10. Canonical BA Vocabulary

### Status

`New`, `Triage`, `Assigned`, `In Progress`, `Waiting`, `Resolved`,
`Pending Approval`, `Closed`, `Cancelled`.

### Channel

`Manual`, `Email`, `Chat`, `Hotline`, `Portal`.

### SLA milestone

`First Response`, `Onsite`, `Workaround`, `Resolved`, `Closed`.

### Participant role

`Assignee`, `Collaborator`, `Approver`.

### Escalation level

`L1`, `L2`, `L3`, `Lãnh đạo`. Tên kỹ thuật nội bộ có thể là stable key nhưng
UI/adapter phải map theo contract được BA xác nhận; không được bỏ L1.

### Permission

- `ticket.create` là action code được TKT-FR-01 nêu trực tiếp.
- `ticket.assign` xuất hiện như ví dụ trong tài liệu ADM và code mới hiện tại,
  nhưng production mapping vẫn cần xác nhận.
- Không suy ra `ticket.triage`, `ticket.resolve`, `ticket.close` hoặc action code
  khác từ tên thao tác.

## 11. Cross-Module Boundary

| Module | TKT được nhận | TKT không được làm thay |
| --- | --- | --- |
| ADM | permission result, Data Scope, routing suggestion | role/rule/scope storage |
| MDM | Customer/Project/Device/Severity/service reference và snapshot input | master data CRUD/policy |
| SLA | policy snapshot, deadlines, milestones/events/outcome | SLA policy engine/config UI |
| FRM | versioned closure form, validation result, approval/template contract | form designer/template lifecycle |
| INT | confirmed intake command và correlation/idempotency data | ingest email/chat/hotline |
| Notification | delivery result qua adapter được duyệt | tự chọn Email/Teams/Telegram/template |

TKT có thể sinh `NotificationIntent`, nhưng transport thật chỉ được nối tại
TKT-6 sau khi BA/config xác nhận. Telegram không thuộc phạm vi hiện tại.

## 12. Error, Retry And Concurrency Principles

- Validation/forbidden/not-found/stale phải dừng trước persistence khi có thể.
- UI giữ dữ liệu nhập khi lỗi tạm thời theo TKT-SC-02.
- Stale status/assignment không được last-write-wins; yêu cầu reload.
- Create phải retry mà không sinh Ticket hoặc TicketCode trùng.
- Activity là append-only; correction không sửa bản gốc.
- Milestone giữ giá trị đầu tiên; correction cần permission/audit.
- Multi-write failure không được trả success giả.
- Notification transport failure sau business mutation không rollback Ticket;
  phải ghi integration result và retry theo NFR.
- Lỗi chưa ghi được notification intent/outbox là lỗi consistency khác với lỗi
  transport gửi intent đã persist; TKT-6C phải kiểm thử hai trường hợp riêng.
- Cách transaction/compensation/outbox production là TKT-6 và có BA-OPEN
  tương ứng; capability phase chỉ định nghĩa observable result và test seam.

## 13. Global NFR Applied To TKT

| Nhóm NFR | Yêu cầu TKT phải giữ |
| --- | --- |
| Hiệu năng | Ticket list `≤5 giây` với filter mặc định và tối thiểu `50` người dùng đồng thời; indexed columns, select tối thiểu, pagination, không full scan hoặc deep lookup/user expansion |
| Bảo mật | Microsoft 365/TSS Site access; RBAC action + Data Scope; mọi write recheck permission tại service; không lưu secret hoặc log dữ liệu nhạy cảm |
| Toàn vẹn | Ticket snapshot Customer/Project/SLA/Device; không Close thiếu Summary/form; thay đổi quan trọng audit actor/time/action/entity/before-after phù hợp |
| Usability | Ổn định trên SharePoint Page và Teams desktop; responsive mobile/tablet; My Tickets/Team Queue/SLA Risk trong tối đa ba bước; loading/success/error rõ; giữ form khi lỗi tạm |
| Reliability | Query lỗi không hỏng toàn trang và có retry; notification lỗi không rollback Ticket; multi-list write có compensation/idempotency |
| Integration | SPFx không chạy background; integration có timeout/correlation/retry; không tự đọc private Teams chat |
| Logging | Ticket/assignment/status/SLA/approval audit; notification/integration log có correlation/channel/status/retry count/lỗi rút gọn; không log nội dung khách hàng/token |
| Maintainability | Tách UI/data/RBAC/SLA/form/notification; list/endpoint/action/transition/SLA/template không hard-code trong component; schema change có version/migration script/tài liệu |

Các con số và behavior trên là `BA`, không phải `BA-OPEN`.

## 14. UI And Responsive Rules

Mọi UI mới hoặc thay đổi phải kiểm tra:

- mobile `<=768px`;
- tablet `769–1024px`;
- desktop `>=1025px`.

Screen ownership:

- TKT-1: TKT-SC-01.
- TKT-3/TKT-4/TKT-5: các phần tương ứng của TKT-SC-02.
- TKT-5B: TKT-SC-03.

Không thêm dashboard, saved view, export, chart, bulk action, realtime,
auto-refresh hoặc notification center vào TKT vì BA không yêu cầu.

## 15. BA-OPEN Registry

| ID | Nội dung chưa khóa | Phase | Production gate |
| --- | --- | --- | --- |
| `TKT-BA-OPEN-001` | Action code chính xác ngoài `ticket.create`, gồm xác nhận production cho `ticket.assign` | 0–6 | Không map ADM action trước xác nhận |
| `TKT-BA-OPEN-002` | Priority dùng cố định P1–P4 hay lấy cấu hình; label/order | 0,1,2,6 | Không hard-code Choice production |
| `TKT-BA-OPEN-003` | Danh sách `ActivityType` chính thức | 0,3–6 | Không tạo Choice set production |
| `TKT-BA-OPEN-004` | Internal field names, lookup/person/date/choice payload, list relation và library path/quyền | 0,6 | Bắt buộc schema discovery |
| `TKT-BA-OPEN-005` | Field lưu Requester, Technology, TicketType, snapshot chi tiết, override reason, SLA outcome, form version/response và concurrency token | 0,2–6 | Không tự thêm cột production |
| `TKT-BA-OPEN-006` | Activity fields còn thiếu: time, duration, actor, attachment/link, correction reference và event metadata | 0,4,6 | Không chốt Activity mapper |
| `TKT-BA-OPEN-007` | Participant fields còn thiếu: Ticket, person, lifecycle/history và uniqueness | 0,3,5B,6 | Không chốt participant persistence |
| `TKT-BA-OPEN-008` | TicketCode format, allocator, sequence/concurrency và nơi lưu idempotency key | 0,2,6 | Không bật allocator thật |
| `TKT-BA-OPEN-009` | Atomicity/recovery cho Ticket + snapshot + SLA và acknowledgement nếu có | 2,6 | Không claim atomic create |
| `TKT-BA-OPEN-010` | Định nghĩa Ticket khách hàng, Project exception, override permission và reason persistence | 2,3,6 | Không cho override production |
| `TKT-BA-OPEN-011` | Runtime transition configuration, action mapping, emergency override và trạng thái được Cancel | 5A–6 | Không hard-code production matrix |
| `TKT-BA-OPEN-012` | Waiting reason model và SLA pause/resume policy | 4,5A,6 | Không thay SLA deadline thật |
| `TKT-BA-OPEN-013` | Assignment concurrency token, participant lifecycle và exact history semantics | 3,6 | Không bật reassign persistence |
| `TKT-BA-OPEN-014` | Milestone correction permission, event schema và cách lưu SLA outcome | 4,5B,6 | Không sửa milestone thật |
| `TKT-BA-OPEN-015` | Approval policy source, approver selection, Reject/Close mapping và Dynamic Form persistence | 5B,6 | Không bật production approval/close |
| `TKT-BA-OPEN-016` | Escalation routing, level key, recipient và side effect lên status/team/assignee/SLA | 5C,6 | Không áp side effect production |
| `TKT-BA-OPEN-017` | Reopen/Cancel SLA behavior và deleted-logic representation | 5C,6 | Không thay SLA/delete flag thật |
| `TKT-BA-OPEN-018` | Default tab/sort/time basis, SLA Risk population, All Tickets visibility và participant membership semantics | 1,6 | Không chốt production query |
| `TKT-BA-OPEN-019` | Notification channel, recipient, template action, dispatch mechanism, retry schedule/limit và deduplication store; NFR đã khóa rằng delivery failure không rollback Ticket | 3–6 | Không nối transport thật trước khi chốt các chi tiết còn lại |
| `TKT-BA-OPEN-020` | INT → TKT create/acknowledgement correlation và idempotent handoff | 2,6 | Không bật intake handoff thật |
| `TKT-BA-OPEN-021` | Attachment allowlist/size, URL metadata và access rule | 4,6 | Không bật upload production |

Nếu một quyết định mới làm phát sinh field/action/workflow chưa có, phải thêm
BA-OPEN vào registry trước khi lập task; không chèn quyết định trực tiếp vào
implementation plan.

## 16. Phase Documents

1. [`TKT-0 — Contract Foundation`](./2026-07-30-tkt-phase-0-contract-foundation-design.md)
2. [`TKT-1 — Search And Queue`](./2026-07-30-tkt-phase-1-search-queue-design.md)
3. [`TKT-2 — Create And Snapshot`](./2026-07-30-tkt-phase-2-create-snapshot-design.md)
4. [`TKT-3 — Triage And Assignment`](./2026-07-30-tkt-phase-3-triage-assignment-design.md)
5. [`TKT-4 — Worklog And SLA Milestone`](./2026-07-30-tkt-phase-4-worklog-sla-milestone-design.md)
6. [`TKT-5A — Workflow Core`](./2026-07-30-tkt-phase-5a-workflow-core-design.md)
7. [`TKT-5B — Resolution And Approval`](./2026-07-30-tkt-phase-5b-resolution-approval-design.md)
8. [`TKT-5C — Exception Actions`](./2026-07-30-tkt-phase-5c-exception-actions-design.md)
9. [`TKT-6 — Integration And Cutover`](./2026-07-30-tkt-phase-6-integration-cutover-design.md)

## 17. Merge And Review Gates

1. Review and merge TKT-0 first.
2. TKT-1/2/3/4/5A may merge in any completion order if contract unchanged.
3. Merge TKT-5A before TKT-5B/5C.
4. Run per-phase test and architecture checks before Mock Integration Gate.
5. Pass FL-01–FL-05 mock integration before production adapter cutover.
6. TKT-6 adapter lanes may merge after contract suites pass.
7. TKT-6E is the only production cutover gate.

No Git mutation is part of these design specs. The user decides staging,
commit, push and merge.

## 18. Roadmap Completion Gate

Roadmap design được xem là hoàn tất và đủ điều kiện chuyển sang planning khi:

- đủ roadmap và chín phase design TKT-0/1/2/3/4/5A/5B/5C/6;
- mọi TKT-FR/BR/FL/SC có một phase owner;
- dependency graph và parallel ownership không còn vòng phụ thuộc;
- current mock baseline được phân biệt rõ với BA authority;
- `TKT-BA-OPEN-001` đến `TKT-BA-OPEN-021` có phase/gate tương ứng;
- không design nào thêm field, action, transition, screen, channel hoặc
  business rule ngoài BA;
- local document links và cấu trúc Markdown hợp lệ;
- người dùng đã review bộ tài liệu hợp nhất và cho phép chuyển sang
  implementation planning.

## 19. Handoff To Planning

Implementation planning remains blocked until the user reviews the complete
document set. When planning is authorized, create one implementation plan per
phase/workstream, with:

- exact file paths and symbols verified against current source;
- TDD-sized tasks;
- `BA Trace` for every task;
- failing test, minimal implementation and verification command;
- explicit ownership and merge prerequisite;
- `STOP` for every referenced unresolved BA-OPEN;
- no code or behavior outside the approved phase.
