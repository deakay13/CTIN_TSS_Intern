# TKT Phase 0 — Contract Foundation Design Spec

> **Date:** 2026-07-30<br>
> **Design status:** Draft from the user-approved design; awaiting consolidated document review<br>
> **Execution status:** Implementation planning is blocked pending document review<br>
> **Authority:** BA-locked<br>
> **Module:** TKT — Vòng đời Ticket

## 1. Purpose

TKT-0 tạo một contract duy nhất để TKT-1, TKT-2, TKT-3, TKT-4 và TKT-5A
phát triển song song mà không tự định nghĩa Ticket, status, dependency hoặc
error behavior khác nhau.

Phase này giao:

- canonical vocabulary;
- BA traceability;
- TKT-owned domain/public contracts;
- external ports;
- deterministic fixtures;
- reusable contract tests;
- current Mock UI audit;
- BA-OPEN registry và production STOP.

TKT-0 không triển khai màn hình nghiệp vụ, SharePoint adapter hoặc integration
thật.

## 2. Sources And Precedence

1. [`TKT trong SRS hợp nhất`](../../../.docs/documents/tss-srs-v2-ai-context.md#module-tkt).
2. [`TKT Data Contract`](../../../.docs/documents/tss-tkt-sharepoint-lists-srs-v2.md).
3. [`TKT phased roadmap`](./2026-07-30-tkt-phased-delivery-roadmap-design.md).
4. [`Kiến trúc feature`](../../../.docs/knowledge/architecture/feature-code-architecture.md).
5. [`AGENTS.md`](../../../AGENTS.md).
6. Current source under `src/features/tickets/`, `src/features/supportMock/`,
   `src/features/supportCore/`, `src/features/supportRuntime/` and associated
   tests.

SRS/Data Contract thắng code mock hiện tại. Một field có trong FR nhưng chưa có
trong Data Contract là `BA-OPEN`, không phải lý do để bỏ requirement hoặc tự
tạo SharePoint column.

## 3. BA Trace

TKT-0 không sở hữu một user flow riêng. Nó phải lập ma trận bao phủ:

- TKT-FR-01 đến TKT-FR-10;
- TKT-BR-01 đến TKT-BR-09;
- TKT-FL-01 đến TKT-FL-05;
- TKT-SC-01 đến TKT-SC-03;
- Data Contract Ticket/Activity/Participant;
- NFR 14.1 đến 14.8 áp dụng cho TKT, gồm list `≤5 giây` với filter mặc
  định/`50` concurrent users, service-layer permission, audit, retry,
  notification failure không rollback Ticket và multi-list
  compensation/idempotency.

Mỗi dòng traceability phải có:

```text
BA ID
→ phase owner
→ observable acceptance
→ test target
→ dependency port
→ BA-OPEN IDs
→ production STOP nếu có
```

Một BA ID chỉ có một phase owner chính. Các phase consumer tham chiếu contract,
không sao chép policy.

## 4. Prerequisites

- SRS hợp nhất và TKT Data Contract có trong repository.
- Người dùng đã xác nhận code cũ chỉ là Mock UI/source nền.
- Không cần ADM/MDM/SLA/FRM/INT production adapter để bắt đầu.
- Không cần bật SharePoint runtime.

Nếu source thay đổi trong lúc lập implementation plan, plan phải đọc lại
worktree và tránh ghi đè thay đổi của người dùng.

## 5. In Scope

### 5.1 Canonical constants

Định nghĩa đúng:

```text
TicketStatus:
  New
  Triage
  Assigned
  In Progress
  Waiting
  Resolved
  Pending Approval
  Closed
  Cancelled

TicketChannel:
  Manual
  Email
  Chat
  Hotline
  Portal

TicketSlaMilestone:
  First Response
  Onsite
  Workaround
  Resolved
  Closed

TicketParticipantRole:
  Assignee
  Collaborator
  Approver

TicketEscalationLevel:
  L1
  L2
  L3
  Lãnh đạo
```

TypeScript stable keys may differ only when an adapter maps explicitly and
không làm thay đổi label/semantics BA. Không thêm alias legacy vào canonical
set.

### 5.2 Ticket aggregate contract

Domain Ticket phải biểu diễn được các facts BA đã yêu cầu, nhưng phải phân
biệt:

- field đã có trong Data Contract;
- field FR yêu cầu nhưng persistence chưa được BA khóa;
- derived/read-only presentation;
- external reference/snapshot.

Các Data Contract fields đã khóa:

- TicketCode, Subject, Description, Channel;
- Customer reference/code;
- Project reference/code;
- Device reference/serial;
- Severity reference;
- Priority, Status;
- Assigned Team, Primary Assignee;
- FirstResponseAt, ResolvedAt, ClosedAt;
- ResolutionSummary.

TKT-0 không tự chọn persistence cho Requester, Technology, TicketType, detailed
snapshots, SLA outcome, Dynamic Form response hoặc concurrency token. Domain
contract có thể giữ capability seam rõ nhãn `BA-OPEN`, nhưng SharePoint mapper
phải dừng đến TKT-6.

### 5.3 Activity contract

Activity domain phải biểu diễn requirement:

- time;
- type;
- content;
- duration;
- attachment/link;
- actor;
- append-only/correction relationship.

Data Contract mới khóa `ActivityType`, `TicketId`, `Content`. Mọi persistence
field còn lại thuộc `TKT-BA-OPEN-006`.

### 5.4 Participant contract

Participant domain phải hỗ trợ role `Assignee`, `Collaborator`, `Approver`.
Data Contract chưa có Ticket/person/lifecycle fields. TKT-0 chỉ định nghĩa
public capability cần cho service và fixture; production schema thuộc
`TKT-BA-OPEN-007`.

### 5.5 Command/result boundary

Contract phải có input/result riêng cho:

- create;
- triage;
- assign/reassign;
- transition;
- add Worklog/Activity;
- record/correct SLA milestone;
- resolve/close;
- approve/reject;
- escalate/reopen/cancel;
- search/query.

Command chỉ chứa input use case; không chứa SharePoint payload hoặc internal
field name. Result phải cho caller phân biệt success, validation, forbidden,
not found, stale/conflict và dependency/persistence failure mà không lộ raw
OData/stack trace.

Error category là `TECH-MIN`; thông báo sản phẩm cụ thể không được tạo ngoài
Screen Contract.

## 6. Public Ports

TKT-0 định nghĩa interface, không triển khai external system:

| Port | Trách nhiệm |
| --- | --- |
| `TicketReadPort` | Read detail và paged query theo effective criteria |
| `TicketWritePort` | Create/update Ticket với expected version khi có |
| `TicketActivityPort` | Append/read Activity, không expose update/delete |
| `TicketParticipantPort` | Đọc/ghi participant theo role contract |
| `TicketCodeAllocator` | Cấp code unique/non-reusable/idempotent |
| `TicketAuthorizationPort` | Capability/permission và Data Scope từ ADM |
| `TicketRoutingPort` | Routing suggestion từ ADM |
| `TicketMasterDataPort` | Customer/Project/Device/Severity/service facts từ MDM |
| `TicketSlaPort` | SLA snapshot/deadline/milestone/event/outcome |
| `TicketClosureFormPort` | Versioned form load/validate/evidence từ FRM |
| `TicketNotificationOutboxPort` | Ghi notification intent, không gửi transport trực tiếp |
| `TicketAttachmentPort` | Upload/link attachment qua Document Library adapter |

Tên cuối phải được implementation plan đối chiếu source để tránh duplicate
interface. Một port chỉ được tạo khi có consumer thực trong phase; không tạo
folder/abstraction rỗng.

INT không cần một TKT-owned `TicketIntakePort` riêng. TKT-2 phải công khai
cùng idempotent create service boundary; adapter INT tại TKT-6B chuyển confirmed
intake vào command đó mà không có đường create thứ hai.

## 7. Port Rules

- Port dùng TKT-owned DTO, không import repository/model nội bộ feature khác.
- ADM/MDM/SLA/FRM/INT adapter mapping nằm ở composition/integration boundary.
- UI và ViewModel không nhận external adapter trực tiếp.
- Repository không gọi Service.
- Authorization phải xảy ra trước repository mutation.
- Data Scope phải đi vào query boundary; không chỉ lọc/ẩn trên client.
- Notification port nhận intent sau khi use case tạo ra kết quả nghiệp vụ;
  transport/channel chưa được chọn.
- Attachment port trả kết quả file riêng để Worklog flow biểu diễn đúng partial
  attachment failure mà không báo success giả.

## 8. Query Contract

TKT-0 phải cung cấp immutable query contract có thể biểu diễn đúng
TKT-FR-10:

- search theo code;
- status;
- SLA;
- Customer;
- Project;
- Device/SN;
- Team;
- Assignee;
- time;
- queue mode: My Tickets, Team Queue, All Tickets, SLA Risk, Pending Approval;
- page size và continuation token;
- effective Data Scope do authorization port resolve.

Không chốt:

- default tab;
- sort/tie-break;
- time field áp dụng;
- SLA Risk predicate;
- All Tickets visibility;
- cách Participating tính trên participant lifecycle.

Các mục trên thuộc `TKT-BA-OPEN-018`. Mock có thể nhận expected rows đã gắn
fact, nhưng không chứa production predicate.

## 9. Workflow Contract

TKT-0 định nghĩa transition request/result và canonical status. Bảng state
machine “Suy ra” trong SRS được dùng làm fixture baseline, không được biến
thành runtime configuration production.

Workflow contract phải:

- nhận current status và requested action/target;
- nhận actor capability/context;
- nhận expected version;
- trả allowed/denied với reason category;
- cho service tạo Activity/Audit/notification/SLA intent;
- không hard-code action code production chưa được xác nhận.

TKT-5A sở hữu policy implementation. TKT-3 dùng mock transition port trong lúc
phát triển song song.

## 10. Snapshot Contract

Create flow cần reference + snapshot Customer/Project/Device và SLA snapshot
nếu được cấu hình. Contract phải giữ:

- source reference identity;
- immutable snapshot payload đã resolve tại thời điểm tạo;
- optionality đúng BA;
- correlation/idempotency identity ở seam.

Exact snapshot fields và SharePoint representation chưa được Data Contract
khóa. Fixture không được làm một JSON shape cụ thể trở thành schema production.

## 11. Notification Intent Contract

Intent chỉ mô tả sự kiện nghiệp vụ cần thông báo:

- stable intent/correlation identity;
- Ticket reference/code;
- triggering event;
- recipient facts do rule/adapter được duyệt cung cấp;
- template reference nếu đã resolve;
- data cần render theo contract.

TKT-0 không:

- viết email subject/body;
- chọn Email, Teams hoặc transport khác;
- thêm Telegram;
- tự chọn recipient;
- tự chọn retry schedule/limit hoặc deduplication store.

NFR đã khóa: notification delivery failure không rollback Ticket và phải có
retry/log phù hợp. Các chi tiết channel/template/recipient/dispatcher/retry
configuration/deduplication thuộc `TKT-BA-OPEN-019`.

## 12. Fixture Pack

Fixtures phải deterministic, không dùng random hoặc current clock trực tiếp.
Clock/identity cần được inject.

Tối thiểu gồm:

- một Ticket ở mỗi canonical status;
- Ticket có/không Customer/Project exception;
- Ticket có/không Device;
- Ticket có/không SLA configuration;
- actor allowed/denied và inside/outside Data Scope;
- active/inactive assignee; assignee inside/outside Team;
- primary assignee/collaborator/approver participants;
- Ticket version hiện tại và stale expected version;
- approval-required và approval-not-required facts;
- Activity timeline với correction giữ bản gốc;
- milestone first value và attempted duplicate/correction;
- attachment success/failure;
- routing suggestion có/không có kết quả;
- external dependency failure tại từng seam;
- paged queue với dữ liệu ngoài scope giống filter của dữ liệu trong scope;
- idempotent create retry.

Fixture tại BA-OPEN dùng explicit fact như `isSlaRisk` hoặc expected
transition/output; không triển khai công thức production bị thiếu.

## 13. Current Source Audit

TKT-0 implementation plan phải lập migration/replacement table tối thiểu:

| Current area | Audit result |
| --- | --- |
| `supportCore` Ticket status/source | Legacy; không được làm canonical TKT v2 |
| `tickets/models/ITicket.ts` | Shape mock cũ; redesign theo BA |
| `ticketSharePointSchema.ts` | Internal names lệch Data Contract; không dùng production |
| `TicketRepository.ts` | Thiếu create/query/paging và dùng legacy mapping |
| `TicketWorkflowService.ts` | Hard-code legacy transition/action/direct feature deps |
| `TicketNumberService.ts` | Format hiện tại không có BA authority |
| `TicketEventRepository.ts` | Event fields vượt Data Contract nhưng chưa có schema approval |
| `TicketNotificationService.ts`/template | Email-only/hard-code; không phải FRM contract |
| `EscalationService.ts` | Thiếu L1 và tự tạo recipient/template behavior |
| `useTicketListVM`/mock data source | Client-side full scan và legacy scope |
| `TssRuntimeFactory` | SharePoint runtime chưa sẵn sàng; giữ blocked |

Phase 0 không xóa code cũ hoặc đổi route. Implementation plan phải chỉ rõ
contract mới sống cùng mock cũ như thế nào cho đến capability cutover, tránh
hai public contract cạnh tranh.

## 14. Suggested Logical File Ownership

Exact paths phải được xác minh khi lập plan. Logical target:

```text
src/features/tickets/
├── constants/          # canonical BA constants
├── models/             # TKT-owned immutable domain/command/query/result
├── repositories/
│   └── interfaces/     # persistence/read ports khi có consumer
├── services/
│   ├── ports/          # external capability ports nếu pattern hiện tại phù hợp
│   └── policies/       # pure policy contracts
└── index.ts            # public exports tối thiểu

test/features/tickets/
├── contracts/
└── fixtures/
```

Không tạo toàn bộ cây nếu chưa có file thực tế. Không chuyển TKT contract vào
`src/core` chỉ vì ADM/SLA cũng liên quan; cross-feature consumer dùng public
export của TKT hoặc adapter ở composition boundary.

## 15. Parallel Change Control

Sau contract freeze:

- TKT-1/2/3/4/5A không sửa canonical constants/public ports đơn phương.
- Nếu thiếu contract, workstream ghi change request kèm BA Trace.
- TKT-0 owner cập nhật contract, contract tests và affected phase docs trước.
- Không thêm optional `any`, index signature hoặc opaque JSON chỉ để tránh
  contract review.
- Không giữ hai status/channel type public cạnh tranh.

## 16. Validation And Error Semantics

Contract phải biểu diễn:

| Category | Observable rule |
| --- | --- |
| Validation | Không gọi mutation port |
| Forbidden | Không gọi read/mutation ngoài phần tối thiểu cần resolve scope |
| Not found | Không tạo side effect |
| Stale/conflict | Không ghi đè; caller phải reload |
| Dependency unavailable | Giữ form data; có thể retry theo UI contract |
| Partial external result | Không báo toàn bộ operation thành công |
| Persistence failure | Không tạo success result giả |
| Notification delivery failure after persisted intent | Không rollback Ticket; ghi integration result và retry |

Không chốt transaction/compensation implementation trong TKT-0.

## 17. Out Of Scope

- TKT page/component/ViewModel production.
- SharePoint/OData mapper/query/payload.
- TicketCode production algorithm.
- ADM/MDM/SLA/FRM/INT integration.
- Email/Teams/Telegram transport.
- Dynamic Form renderer/designer.
- SLA formula/policy engine.
- Route cutover hoặc retirement code mock.
- Data migration.
- Implementation plan của phase khác.

## 18. Test Strategy

### Canonical contract tests

- Status set đúng chín giá trị và không chứa legacy alias.
- Channel set đúng năm giá trị.
- Milestone/participant/escalation sets đúng BA.
- Public type không import internal model của dependency feature.

### Reusable port contract tests

- Paged read giữ continuation và effective scope.
- Write honors expected-version semantics tại seam.
- Activity port không expose update/delete behavior.
- Code allocator mock không tái sử dụng và retry idempotent.
- Notification port chỉ nhận intent, không phụ thuộc transport.

### Fixture tests

- Fixture deterministic.
- Mỗi canonical status có coverage.
- Có inside/outside scope look-alike rows.
- Có stale version, duplicate milestone, activity correction và dependency
  failure.

### Architecture tests

- Không direct import implementation nội bộ dependency feature.
- Không SharePoint internal field name trong Service/Policy.
- Không JSX trong Service/Repository.
- Không route hoặc UI production mới.

## 19. BA-OPEN Gates

TKT-0 phải đăng ký đầy đủ `TKT-BA-OPEN-001` đến
`TKT-BA-OPEN-021` từ roadmap. Đặc biệt:

- không hard-code action code ngoài `ticket.create`;
- không dùng mock Priority/ActivityType làm production Choice;
- không tạo SharePoint field còn thiếu;
- không chốt TicketCode format;
- không chốt transition production;
- không chọn notification transport/template.

## 20. Completion Gate

TKT-0 hoàn tất khi:

- 100% FR/BR/FL/SC/Data Contract có phase owner và test target;
- canonical constants không còn legacy status/channel;
- public domain/query/command/result contracts đủ cho năm wave-1 workstream;
- external ports có reusable mock/contract test;
- deterministic fixtures bao phủ scope, stale, failure và approval variants;
- current code audit chỉ rõ keep/replace/retire, không coi mock là BA;
- mọi khoảng trống có `TKT-BA-OPEN-*` và production STOP;
- không có UI, SharePoint adapter hoặc behavior ngoài scope;
- typecheck/lint/test liên quan pass;
- không thêm dependency hoặc thay build tool.

## 21. Handoff To Later Phases

TKT-0 bàn giao:

- public export surface;
- contract version/change-control note;
- fixture builders;
- reusable mock adapters;
- traceability matrix;
- BA-OPEN registry;
- test commands/evidence.

TKT-1/2/3/4/5A chỉ được lập implementation plan sau khi người dùng review
TKT-0 và roadmap. Plan phải dùng contract được bàn giao, không tự thiết kế lại.
