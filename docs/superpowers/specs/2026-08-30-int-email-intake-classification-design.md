# INT Email Intake & Classification Design

**Ngày:** 2026-08-30

**Trạng thái (rà soát 2026-09-08):** Thiết kế MVP đã được chốt; source mới triển khai một phần contracts/policy/projection và hiển thị NeedsReview. Có script migration/audit cục bộ nhưng chưa có bằng chứng apply INT trên tenant. Runtime phân loại, manual review, CC và các Flow chưa hoàn tất; **chưa Done**. Theo dõi phần đã làm, lỗi còn mở và các Task 0–11 tại [kế hoạch triển khai](../plans/2026-08-30-int-email-intake-classification.md#trạng-thái-thực-tế--rà-soát-ngày-2026-09-08).

> **Lệch với thực tế đã deploy (phát hiện 2026-09-16, đọc trực tiếp export flow `TSS - Intake Email Ingestion`, `clientLastModifiedTime: 2026-09-15`):** mailbox trigger inbound thực tế là **`c_htkt@ctin.vn`** (`triggers.When_a_new_email_arrives_(V3).inputs.parameters.to`), không phải `flow.erp@ctin.vn` như phần *Phạm vi*/kiến trúc bên dưới mô tả — `flow.erp@ctin.vn` trong export chỉ xuất hiện với vai trò connection owner ghi vào SharePoint. Đồng thời dedup theo `SourceMessageId` **chưa được implement**: filter `Get_items` là chuỗi rỗng cố định (`SourceMessageId eq ''`, không nội suy `internetMessageId`) và `Create_item`/`Update_item` không ghi giá trị nào vào cột này — mọi email đến, kể cả reply, đều tạo Intake mới. Chi tiết theo dõi tại [kế hoạch triển khai](../plans/2026-08-30-int-email-intake-classification.md#trạng-thái-thực-tế--rà-soát-ngày-2026-09-08). Các đoạn `flow.erp@ctin.vn` bên dưới vẫn giữ nguyên vì mô tả **thiết kế TO-BE** (đích cần đạt), không phải hiện trạng; phần outbound sender (`flow.erp@ctin.vn` gửi reply, §6/§12) chưa có bằng chứng lệch.

**Phạm vi:** Shared Mailbox `flow.erp@ctin.vn` (TO-BE — xem cảnh báo lệch thực tế ở trên), ba yêu cầu INT-EMAIL-01 đến INT-EMAIL-03, Intake Queue và outbound reply của INT

## 1. Kết luận thiết kế

MVP dùng Power Automate làm worker nền cho Exchange Shared Mailbox, SharePoint làm durable ledger/queue và SPFx làm UI review. Office 365 Outlook connector xử lý trigger và thao tác mailbox phổ biến; Microsoft Graph chỉ dùng tại integration boundary cho header, immutable ID, MIME hoặc reconciliation khi connector không cung cấp đủ dữ liệu.

Ba yêu cầu được triển khai trong cùng subsystem nhưng giữ ba trách nhiệm tách biệt:

1. `EmailEnvelopeNormalizer` chuẩn hóa identity, From/To/CC/Reply-To, header và attachment metadata.
2. `EmailClassificationPolicy` quyết định `NewCase`, `ExistingTicketReply`, `NeedsReview`, `Duplicate` hoặc `LoopSuppressed` bằng rule xác định.
3. `IntakeReviewService` cho người có quyền xử lý trường hợp `NeedsReview`; email outbound dùng CC của chính email inbound đang trả lời.

Không dùng subject hoặc `ConversationId` làm bằng chứng duy nhất. Không tự tạo Ticket từ email. Không move hoặc xóa email trước khi SharePoint đã có durable record.

## 2. Nguồn và mức hiệu lực

- SRS INT hiện hành là baseline: `INT-FR-01`, `INT-FR-03`, `INT-FR-05` đến `INT-FR-10`, `INT-BR-01` đến `INT-BR-09` và `INT-FL-01` đến `INT-FL-05`.
- [Phân tích INT và TKT Communication](../../../.docs/analysis/2026-08-28-int-email-intake-and-tkt-communication-analysis.md) chứa quyết định nghiệp vụ đã chốt ngày 2026-08-29/30.
- [Full SharePoint schema](../../../.docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json) là inventory AS-IS; lần rà soát 2026-09-08 đọc snapshot có `checkedAt=2026-09-06T08:04:12.514Z`, chưa có `MatchedTicketId`/`IntakeIdempotencyKey` trên Intake. Không sửa snapshot để giả lập tenant migration và không coi snapshot là audit tenant thời gian thực.
- Spec này là thiết kế TO-BE. Các field, Choice và permission mới phải được BA/Owner phản ánh vào SRS/addendum trước nghiệm thu chính thức.
- Spec cũ `.docs/superpowers/specs/2026-08-10-intake-email-flow-design.md` chỉ là note ban đầu cho ingest cơ bản và được thay thế về mặt thiết kế bởi tài liệu này.

## 3. Mục tiêu

- Nhận email từ `flow.erp@ctin.vn` idempotently và không bỏ mất metadata khi attachment/archive lỗi.
- Carry-forward CC của email inbound đang được nhân viên trả lời và luôn bổ sung system CC `flow.erp@ctin.vn`.
- Phân biệt reply đáng tin cậy với yêu cầu mới trong conversation cũ.
- Đưa trường hợp nghi ngờ vào tab `Chờ xem xét`, không tự gắn Ticket.
- Ghi Intake thành công trước khi move vào Exchange folder `TSS-NeedsReview`.
- Có reconciliation định kỳ để phát hiện email trong Inbox/folder review chưa có Intake.
- Giữ SRS rule: chỉ người có quyền mới Confirm/convert Intake thành Ticket.
- Có correlation, idempotency, audit exact recipient và retry không gửi/tạo trùng.

## 4. Ngoài phạm vi MVP

- Không thay thế Microsoft Defender, anti-malware, anti-phishing hoặc Exchange transport rule.
- Không tự động hay bulk-release Defender Quarantine.
- Không dùng AI/ML hoặc confidence threshold để phân loại.
- Không auto-delete email hoặc tự đặt retention/legal hold.
- Không tự pause/resume SLA, đổi Ticket status hoặc tạo RMA từ email.
- Không hard-code token, connection secret hoặc SAS/signature của Power Automate trong SPFx bundle.
- Không triển khai full Customer/Vendor conversation archive; phần đó thuộc TKT Customer & Vendor Communication.

## 5. Phương án đã cân nhắc

### 5.1. Chỉ dùng Office 365 Outlook connector

Ưu điểm là nhanh và dễ vận hành. Nhược điểm là trigger có thể bỏ qua mail lớn/protected/attachment lỗi, có thể chạy hai lần với Dynamic Delivery, provider message ID có thể đổi khi move và connector không luôn cung cấp đủ internet headers/MIME.

### 5.2. Chỉ dùng Microsoft Graph worker riêng

Cho phép immutable ID, delta query, MIME và kiểm soát tốt hơn, nhưng yêu cầu app registration, consent, backend/secret rotation và vận hành hạ tầng mới.

### 5.3. Hybrid Power Automate + Graph enrichment — chọn

Power Automate solution-aware flow là orchestrator chính. Connector xử lý trigger và mailbox action thông thường. Graph được gọi tại child flow/protected worker khi cần header, immutable ID, `.eml` hoặc delta reconciliation. Mọi kết quả đi qua cùng SharePoint idempotency key và Data Contract.

Phương án này phù hợp khả năng vận hành hiện có, đồng thời không coi mailbox trigger là nguồn duy nhất bảo đảm delivery.

## 6. Kiến trúc và ranh giới

```text
Exchange Shared Mailbox flow.erp@ctin.vn
  -> INT-Email-Main Power Automate Flow
      -> Normalize EmailEnvelope
      -> Exact duplicate check
      -> Create durable Intake ledger row
      -> Deterministic classification
      -> Optional TKT thread resolver port
      -> Update classification/routing state
      -> Move to TSS-NeedsReview only after durable write
      -> Archive attachment metadata/file
      -> Integration log

INT-Email-Reconciliation scheduled Flow
  -> Inbox delta/window scan + TSS-NeedsReview scan
  -> same idempotency key / same ingest child flow

SPFx Intake Queue
  -> Query/ViewModel
  -> NeedsReview tab
  -> IntakeReviewService
  -> Ticket creation/link port
  -> ETag-safe SharePoint commands

SPFx outbound reply
  -> IntakeEmailReplyService
  -> OAuth/protected email command transport
  -> Power Automate send from flow.erp@ctin.vn
  -> Notification delivery audit
```

### 6.1. Layer ownership

- Power Automate owns background trigger, connector retry, mailbox move and scheduled reconciliation.
- INT domain owns envelope/classification/review contracts and CC policy.
- Repository owns SharePoint query, mapping and ETag-safe persistence.
- ViewModel owns UI state only; không suy luận permission/classification trong React.
- TKT is exposed to INT only through a neutral existing-thread resolver/link port; INT does not import TKT Repository.
- `src/core` remains unchanged. Composition may adapt the existing email service only in non-production test mode; production uses an authenticated feature-local transport.

### 6.2. Protected outbound boundary

Power Automate HTTP trigger phải yêu cầu Microsoft Entra ID authentication với `Any user in my tenant` hoặc `Specific users/service principals in my tenant`. URL endpoint không được chứa SAS/signature được xem như secret trong generated client config. SPFx gọi qua `AadHttpClient` hoặc tenant-approved API proxy; nếu OAuth trigger chưa có tại tenant/region thì production deployment bị chặn cho đến khi có proxy được Security phê duyệt.

Connection reference, mailbox address, folder name, SharePoint site/list/library và non-secret endpoint được quản lý trong Power Platform Solution environment variables. Password, token và client secret không nằm trong `.env`/`.env.staging` hoặc Power Automate run log.

## 7. Domain contract

```ts
export type IntakeEmailClassification =
  | "NewCase"
  | "ExistingTicketReply"
  | "NeedsReview"
  | "Duplicate"
  | "LoopSuppressed";

export type IntakeEmailClassificationStatus =
  | "Pending"
  | "Processed"
  | "Failed";

export type IntakeMailboxMoveStatus =
  | "NotRequired"
  | "Pending"
  | "Succeeded"
  | "Failed";

export type IntakeEmailReviewDisposition =
  | "CreateNewTicket"
  | "LinkExistingTicket"
  | "Duplicate"
  | "RejectSpam";

export interface IEmailAddressSnapshot {
  readonly address: string;
  readonly displayName?: string;
}

export interface IIntakeEmailEnvelope {
  readonly mailboxAddress: "flow.erp@ctin.vn";
  readonly internetMessageId: string;
  readonly graphImmutableId?: string;
  readonly currentProviderMessageId?: string;
  readonly conversationId?: string;
  readonly conversationIndex?: string;
  readonly inReplyTo?: string;
  readonly references: readonly string[];
  readonly from: IEmailAddressSnapshot;
  readonly to: readonly IEmailAddressSnapshot[];
  readonly cc: readonly IEmailAddressSnapshot[];
  readonly replyTo: readonly IEmailAddressSnapshot[];
  readonly subject: string;
  readonly bodyPreview: string;
  readonly receivedAt: string;
  readonly sourceFolder: string;
  readonly messageWebUrl?: string;
  readonly attachments: readonly IIntakeEmailAttachmentMetadata[];
  readonly contentHash: string;
  readonly correlationId: string;
  readonly idempotencyKey: string;
}

export interface IIntakeEmailAttachmentMetadata {
  readonly sourceAttachmentId: string;
  readonly fileName: string;
  readonly contentType?: string;
  readonly size: number;
  readonly isInline: boolean;
}

export interface IExistingTicketReplyMatch {
  readonly ticketId: number;
  readonly threadKey: string;
  readonly matchedBy: "DurableMessageReference" | "ValidatedTicketToken";
}

export interface IIntakeExistingThreadResolver {
  resolve(envelope: IIntakeEmailEnvelope): Promise<IExistingTicketReplyMatch | undefined>;
}
```

Rules:

- Address normalize bằng trim + lowercase domain/local comparison; giữ display name chỉ để hiển thị.
- `internetMessageId` bắt buộc cho email khi provider trả được. Nếu thiếu, dùng fallback hash bền vững và bắt buộc `NeedsReview`.
- `idempotencyKey = email:<normalized-mailbox>:<normalized-internet-message-id>`; fallback là `email-fallback:<mailbox>:<content-hash>`.
- Graph immutable ID là provider locator, không thay thế InternetMessageId nghiệp vụ.
- Không nhận `matchedTicketId`, classification hoặc review decision trực tiếp từ client mà không service validation.

## 8. Classification decision table

| Thứ tự | Điều kiện | Kết quả | Side effect được phép |
| --- | --- | --- | --- |
| 1 | Envelope thiếu sender/recipient/identity cần thiết hoặc policy execution lỗi | `NeedsReview`, status kỹ thuật `Failed` | Lưu Intake + warning; không map Ticket |
| 2 | Sender là mailbox hệ thống/known loop và không có durable reply match | `LoopSuppressed` | Ghi Integration Log; không gửi reply |
| 3 | Idempotency key đã tồn tại | `Duplicate` | Trả `AlreadyProcessed`; không tạo record/message mới |
| 4 | Resolver trả durable message reference hoặc validated Ticket token, header không xung đột | `ExistingTicketReply` | Route qua neutral TKT port; không đổi Ticket/RMA/SLA |
| 5 | Subject/conversation gợi ý reply nhưng không có durable match, header xung đột, email thiếu key, attachment/body protected hoặc rule spam nghiệp vụ | `NeedsReview` | Hiển thị queue và move folder sau durable write |
| 6 | Không có reliable reply mapping và không có review signal | `NewCase` | Intake `New`; chờ người dùng Confirm/convert |

`ConversationId`, subject prefix và lịch sử người gửi chỉ là signal. Chúng không đủ để kết luận `ExistingTicketReply`.

Khi TKT Communication chưa được triển khai hoặc resolver `Unavailable`, trường hợp có dấu hiệu reply đi `NeedsReview` với reason `CommunicationResolverUnavailable`; không tự hạ xuống `NewCase` hoặc tự gắn Ticket.

### 8.1. Bước tiền xử lý mới — Intake-level reply match (bổ sung 2026-09-16)

Bảng quyết định 6 hàng ở trên chỉ có `ExistingTicketReply` cho reply trỏ tới một **Ticket đã convert** (qua `IIntakeExistingThreadResolver`). Trước khi có bổ sung này, một reply trỏ tới Intake **chưa convert** không có nhánh nào khớp và luôn rơi vào hàng 6 (`NewCase`) — đây chính là nguyên nhân gốc khiến mỗi email trao đổi qua lại tạo ra một Intake card mới trên UI "Yêu cầu tiếp nhận", trước khi khách hàng kịp được convert thành Ticket.

`IntakeReplyMatchPolicy.matchIntakeReply` ([src](../../../src/features/intakeRequest/email/policies/IntakeReplyMatchPolicy.ts)) lấp khoảng trống này bằng một bước chạy **trước** `classifyEmail`, không phải một nhánh mới trong bảng 6 hàng:

1. Idempotency check (giữ nguyên, không đổi).
2. `matchIntakeReply(...)` so khớp `InReplyTo`/`References` của email đến với `InternetMessageId` đã lưu trong `TSS_IntakeMessages` — chỉ xét các Intake **chưa convert** (Status khác `Confirmed`/`Routed`); reply vào Intake đã convert vẫn là việc của `IIntakeExistingThreadResolver`, không phải policy này.
   - **Có match** → append một row mới vào `TSS_IntakeMessages` dưới Intake đó (`SequenceNo` tăng dần, `IsPrimary=false`); **không gọi `classifyEmail`** cho email này, không đổi `TSS_IntakeRequests.Status`.
   - **Không match** → rơi xuống `classifyEmail` đúng như bảng 6 hàng hiện tại; nếu kết quả là `NewCase`, tạo cả `TSS_IntakeRequests` mới lẫn row `TSS_IntakeMessages` đầu tiên của nó (`SequenceNo=1`, `IsPrimary=true`).

Cùng bất biến với bảng 6 hàng: không dùng subject hay khoảng cách thời gian/người gửi làm bằng chứng; chỉ định danh `InReplyTo`/`References` mới được tính. Nếu ứng viên khớp trải trên nhiều Intake khác nhau, coi là không match (fail closed) thay vì đoán.

Power Automate không chạy được TypeScript này trực tiếp — flow tự truy vấn OData trên `TSS_IntakeMessages` để lấy input cho bước 2 (xem tài liệu handoff [docs/integrations/power-automate/intake-email-ingestion/README.md](../../../docs/integrations/power-automate/intake-email-ingestion/README.md)).

## 9. Trạng thái Intake

Choice `TSS_IntakeRequests.Status` TO-BE:

- `New`: New-case candidate chờ review/convert.
- `NeedsReview`: cần quyết định thủ công.
- `InReview`: actor đang xử lý.
- `Routed`: reliable existing-ticket reply đã được TKT port nhận idempotently.
- `Confirmed`: Intake đã convert thành Ticket mới.
- `Rejected`: review disposition Reject/Spam.
- `Duplicate`: liên kết original Intake/Ticket.
- `Archived`: đóng hiển thị theo nghiệp vụ, không xóa dữ liệu.

`Completed` trong model hiện tại không dùng cho email classification mới; migration/code phải chuẩn hóa sang `Routed` hoặc `Archived` để tránh một trạng thái mơ hồ.

## 10. Safe ingest và mailbox move

Thứ tự bắt buộc:

1. Trigger Inbox, lấy metadata tối thiểu với `Include Attachments = No`.
2. Lấy attachment từng file sau khi durable envelope đã có; không chờ toàn bộ binary tại trigger.
3. Normalize và exact duplicate check.
4. Create/upsert Intake bằng unique `IntakeIdempotencyKey`.
5. Classify và update record bằng ETag/known version.
6. Nếu `NeedsReview`, đặt `MoveStatus = Pending` rồi move vào `TSS-NeedsReview`.
7. Move thành công cập nhật provider ID/web link/folder; move lỗi giữ record hiển thị cùng retry.
8. Nếu SharePoint create thất bại, không move và không delete; ghi Integration Log bằng `SourceMessageId` khi có.

Power Automate retry và reconciliation phải gọi cùng ingest child flow. Unique conflict được map thành `AlreadyProcessed`, không phải incident.

## 11. Reconciliation

Scheduled Flow chạy theo cửa sổ thời gian cấu hình và scan riêng Inbox với `TSS-NeedsReview`. Nếu dùng Graph, delta token là opaque state lưu ngoài SPFx client; mỗi folder có token riêng.

- Message chưa có idempotency key tương ứng được đưa lại qua ingest child flow với reason `RecoveredByReconciliation`.
- Message chỉ đọc được metadata vẫn tạo `NeedsReview` nếu có source key bền vững.
- Không dựa vào thao tác move message để kích hoạt lại trigger cũ.
- Flow ghi last successful checkpoint, correlation, counts và failed message references; không log body hoặc token.
- Alert vận hành phát sinh khi reconciliation không chạy, delta token invalid hoặc số mail chưa xử lý vượt threshold cấu hình.

## 12. CC carry-forward và outbound reply

```ts
export interface IIntakeReplyRecipientSet {
  readonly to: readonly IEmailAddressSnapshot[];
  readonly cc: readonly IEmailAddressSnapshot[];
  readonly senderMailbox: "flow.erp@ctin.vn";
}

export interface IIntakeEmailReplySendInput {
  readonly operationKey: string;
  readonly context: IIntakeEmailReplyContext;
  readonly selectedTemplateKey: string;
  readonly recipients: IIntakeReplyRecipientSet;
  readonly subject: string;
  readonly body: string;
}
```

Policy:

- `To` mặc định là requester/sender hợp lệ của email inbound hiện tại.
- `CC` lấy từ `CcRecipientsJson` của inbound email đang được trả lời và luôn bổ sung `flow.erp@ctin.vn`.
- Loại địa chỉ trùng `To` và trùng nhau; system CC chỉ xuất hiện một lần nếu chưa nằm trong `To`.
- Inbound không có CC thì outbound vẫn thêm `flow.erp@ctin.vn`.
- MVP hiển thị danh sách CC đã phân giải ở chế độ chỉ đọc trước khi gửi; thay đổi recipient phải đi qua policy và được audit.
- Không thêm Customer/Vendor recipient vào cùng một reply.
- VM sinh `operationKey` một lần khi mở draft; validation/network retry giữ nguyên key.
- Delivery log lưu exact To/CC cuối cùng, sender mailbox, template key và message operation key. `TSS_NotificationLogs.Status` dùng `Pending/Processing/Sent/Failed/DeadLetter`, không dùng `Success`.
- Email send thành công nhưng update `IsReply` thất bại trả `sent_with_tracking_error`; UI cảnh báo không gửi lại và cung cấp refresh/reconcile.

## 13. SharePoint Data Contract TO-BE

### 13.1. `TSS_IntakeRequests`

Giữ nguyên các field SRS/AS-IS và bổ sung:

| Internal name | Type | Required | Unique | Indexed | Ghi chú |
| --- | --- | --- | --- | --- | --- |
| `MailboxAddress` | Text | Email only | No | Yes | `flow.erp@ctin.vn` cho MVP |
| `GraphImmutableId` | Text | No | No | Yes | Provider locator bền qua move trong cùng mailbox |
| `CurrentProviderMessageId` | Text | No | No | Yes | Cập nhật sau move |
| `MessageWebUrl` | URL | No | No | No | Chỉ mở sau access check |
| `ConversationId` | Text | No | No | Yes | Signal, không phải business key |
| `ConversationIndex` | Note plain text | No | No | No | Provider metadata |
| `InReplyTo` | Note plain text | No | No | No | Internet Message-ID cha |
| `ReferencesJson` | Note plain text | No | No | No | JSON array đã normalize |
| `ToRecipientsJson` | Note plain text | Email only | No | No | JSON array |
| `CcRecipientsJson` | Note plain text | No | No | No | JSON array |
| `ReplyToJson` | Note plain text | No | No | No | JSON array |
| `IntakeIdempotencyKey` | Text | Yes | Yes | Yes | Backfill trước khi required/unique |
| `Classification` | Choice | Email only | No | Yes | 5 giá trị domain |
| `ClassificationReason` | Note plain text | No | No | No | Safe reason, không body |
| `ClassificationStatus` | Choice | Email only | No | Yes | Pending/Processed/Failed |
| `MatchedTicketId` | Lookup → `TSS_Tickets` | No | No | Yes | Chỉ sau resolver/review hợp lệ |
| `MatchedThreadKey` | Text | No | No | Yes | Projection, không lookup chéo repository |
| `MailboxFolder` | Text | No | No | Yes | Inbox/TSS-NeedsReview |
| `MoveStatus` | Choice | Email only | No | Yes | NotRequired/Pending/Succeeded/Failed |
| `MoveRetryCount` | Number integer | No | No | No | Default 0 |
| `MoveLastError` | Note plain text | No | No | No | Rút gọn/sanitize |
| `MovedAt` | DateTime | No | No | Yes | UTC |
| `ReviewDisposition` | Choice | No | No | Yes | 4 manual outcomes |
| `ReviewReason` | Note plain text | No | No | No | Bắt buộc cho Duplicate/RejectSpam |
| `ReviewedAt` | DateTime | No | No | Yes | UTC |
| `ReviewedBy` | Person | No | No | Yes | Ghi bằng `ReviewedById` sau `ensureUser` |

Choice `Status` bổ sung `NeedsReview`, `Routed`, `Archived`; loại bỏ việc tạo mới `Completed` sau cutover nhưng không xóa dữ liệu legacy trước khi migrate.

### 13.2. `TSS_IntegrationLogs`

- `TicketId` và `IntakeId` đổi thành optional.
- Bổ sung `SourceMessageId` Text optional/indexed.
- Mỗi row phải có `CorrelationId` và ít nhất một trong `TicketId`, `IntakeId`, `SourceMessageId`.
- Giữ lỗi rút gọn; không lưu body, recipients đầy đủ, token hoặc flow URL.

### 13.3. Attachment target

- Tạo metadata list `TSS_IntakeAttachments` theo SRS với `IntakeId`, `FileUrl`, `FileName`, `ContentType`, `FileSize`, `SourceAttachmentId`, `ArchiveStatus`, `RetryCount`, `LastError`, `IdempotencyKey` unique/indexed.
- Tạo Document Library `TSS_IntakeFiles`; file path `email/<IntakeCode>/<SourceAttachmentId>/<sanitized-file-name>`.
- List item không chứa binary. File bị block/fail không làm mất Intake; metadata giữ warning/retry state.
- Native attachments hiện tại là AS-IS; migration không tự xóa hoặc di chuyển file legacy.

## 14. Repository và query design

Không tiếp tục nhồi email responsibilities vào `IntakeRequestRepository` đang vượt ngưỡng review mềm và có blast radius cao.

- `IntakeEmailQueryRepository`: lấy envelope/review item bằng indexed filter; page size tối đa 100 và follow `nextLink` khi cần.
- `IntakeEmailCommandRepository`: create idempotent, ETag update classification/move/review và lookup by operation key.
- `IntakeEmailMapper`: map internal field name sang domain; JSON parse fail tạo finding an toàn thay vì crash toàn page.
- `IntakeEmailFilterBuilder`: chỉ cho allowlisted indexed fields; không dùng OData `ne`, không `$top >= 5000`.
- Existing `IntakeRequestRepository` chỉ nhận projection fields cần cho danh sách cũ; thay đổi phải backward-compatible.

## 15. Manual review service

```ts
export interface IIntakeEmailReviewCommand {
  readonly intakeId: number;
  readonly expectedVersion: string;
  readonly operationKey: string;
  readonly disposition: IntakeEmailReviewDisposition;
  readonly reason?: string;
  readonly targetTicketId?: number;
}

export interface IIntakeEmailReviewService {
  decide(command: IIntakeEmailReviewCommand): Promise<{
    readonly status: "New" | "Routed" | "Duplicate" | "Rejected";
    readonly ticketId?: number;
  }>;
  retryMove(input: {
    readonly intakeId: number;
    readonly expectedVersion: string;
    readonly operationKey: string;
  }): Promise<void>;
}
```

Validation:

- Mọi action cần `intake.review`; create/convert còn cần `intake.confirm`, `intake.convert`, `ticket.create` theo action.
- `LinkExistingTicket` bắt buộc Ticket tồn tại, actor có scope, email chưa routed và TKT port chấp nhận idempotently.
- `Duplicate` bắt buộc original Intake/Ticket và reason.
- `RejectSpam` bắt buộc reason; không xóa email/file.
- ETag stale trả conflict và giữ draft; operation key retry trả kết quả hiện hữu.
- Không chuyển item ra khỏi tab trước khi SharePoint command Completed.

## 16. UI contract

Intake Queue bổ sung tab `Chờ xem xét` với count badge và indexed filter `Status eq 'NeedsReview'`.

Mỗi row/card hiển thị:

- Sender, subject, received time.
- To/CC normalized.
- classification reason và warning attachment.
- mailbox folder và move status.
- matched Ticket/thread khi actor có quyền tương ứng.
- review actor/time/disposition sau khi hoàn tất.

Actions do ViewModel cung cấp: `Tạo Ticket mới`, `Gắn Ticket hiện hữu`, `Duplicate`, `Reject/Spam`, `Thử move lại`, `Xử lý lại`. UI có loading, retryable error, empty state, validation summary, confirmation cho consequential action và visible focus.

Responsive checkpoints:

- Mobile `<=768px`: card/stack, action menu, dialog full-width; không horizontal page scroll.
- Tablet `769–1024px`: compact table + drawer/panel.
- Desktop `>=1025px`: table, filter bar và detail side panel.

Không dùng màu làm tín hiệu duy nhất. `MoveStatus=Failed` phải có text/icon và retry label.

## 17. RBAC và quyền Microsoft 365

- TSS dùng permission set `INT_PROCESSOR` hiện có; phải có assignment active trước UAT.
- Action tối thiểu: `intake.read`, `intake.review`, `intake.confirm`, `intake.convert`, `intake.reject`, `intake.mark_duplicate`, `intake.attachment.manage`, `intake.acknowledge`, `intake.retry`.
- Data Scope/Authorized Queue áp dụng cho query và command; không chỉ ẩn nút.
- `INT_PROCESSOR` không cấp Exchange Full Access, Send As/Send on Behalf, Power Automate connection hoặc Defender Quarantine permission.
- Connection owner cần quyền đọc/move mailbox; outbound identity cần quyền gửi phù hợp.
- Defender release do Microsoft 365/Exchange/Security role và quarantine policy quyết định.

## 18. Defender Quarantine boundary

`TSS-NeedsReview` là Exchange folder nghiệp vụ sau delivery, không phải Defender Quarantine.

Email bị Defender giữ trước mailbox không thể xuất hiện trong TSS. Runbook yêu cầu người có quyền lọc recipient `flow.erp@ctin.vn`, review và release/request release. Email được redeliver về mailbox rồi main/reconciliation Flow xử lý như email mới. MVP không tự release và không coi Power Automate là malware scanner.

## 19. Error model

Stable error codes:

- `INT_EMAIL_DUPLICATE` — operation đã xử lý; caller đọc record hiện hữu.
- `INT_EMAIL_IDENTITY_MISSING` — thiếu key bền vững; route `NeedsReview` nếu có thể.
- `INT_EMAIL_CLASSIFICATION_FAILED` — policy lỗi; giữ Intake và reason an toàn.
- `INT_EMAIL_THREAD_UNAVAILABLE` — resolver không sẵn sàng; route `NeedsReview`.
- `INT_EMAIL_MOVE_FAILED` — Intake còn hiển thị; retry move.
- `INT_EMAIL_PERMISSION_DENIED` — không thực hiện/lộ cross-scope metadata.
- `INT_EMAIL_CONCURRENCY_CONFLICT` — reload trước quyết định lại.
- `INT_EMAIL_SEND_FAILED` — delivery row Failed, Ticket/Intake không rollback.
- `INT_EMAIL_ARCHIVE_WARNING` — file lỗi nhưng Intake metadata vẫn tồn tại.

Flow scopes dùng Try/Catch/Finally, retry policy có giới hạn và correlation nhất quán. Không trả raw connector error/body ra UI.

## 20. Observability

- Metrics: triggered, created, already processed, NeedsReview, routed, move failed, attachment failed, reconciliation recovered, send failed/dead-letter.
- Correlation chain: Flow run → Intake idempotency key → Intake ID → Notification/Integration Log → optional Ticket/thread.
- Alert: main Flow disabled, reconciliation stale, mailbox permission 403, dead-letter tăng, move backlog hoặc SharePoint unique/index drift.
- Run history bật Secure Inputs/Outputs ở action chứa recipient/body/attachment.
- Log không chứa body, attachment binary, auth header, token hoặc full protected endpoint.

## 21. Migration và cutover

1. Xác minh live schema/permission/mailbox trước thay đổi.
2. Thêm field/Choice/index dạng additive; backfill `IntakeIdempotencyKey` bằng `legacy:<ID>` khi thiếu source key.
3. Chỉ sau backfill/audit mới bật required/unique.
4. Deploy code đọc được cả old/new row; feature flag tab/flow off mặc định.
5. Deploy Power Platform Solution, connection references và environment variables.
6. Chạy main Flow pilot với mailbox test; reconciliation ở report-only trước.
7. Gán `INT_PROCESSOR` cho UAT users và xác minh Microsoft 365 permissions riêng.
8. Bật write/classification; theo dõi duplicate/move/archive.
9. Không xóa field/status/file legacy trong MVP.

## 22. Tiêu chí nghiệm thu

- AC-INT-01: cùng InternetMessageId từ main/reconciliation chỉ tạo một Intake.
- AC-INT-02: email mới trong conversation cũ không tự nối Ticket cũ.
- AC-INT-03: reply chỉ routed khi có durable reference/validated token; resolver unavailable đi NeedsReview.
- AC-INT-04: mail nghi ngờ hiện trong `Chờ xem xét` trước khi move folder.
- AC-INT-05: SharePoint create lỗi giữ email Inbox; move lỗi giữ Intake và có retry.
- AC-INT-06: reconciliation phục hồi email bị trigger bỏ sót mà không tạo trùng.
- AC-INT-07: outbound prefill đúng inbound CC, loại trùng, thêm một lần `flow.erp@ctin.vn` và audit exact To/CC cuối cùng.
- AC-INT-08: inbound không CC thì outbound vẫn gửi với `flow.erp@ctin.vn` trong CC.
- AC-INT-09: manual review action kiểm tra permission, Data Scope, ETag và idempotency.
- AC-INT-10: attachment lỗi không làm mất Intake; binary chỉ ở Document Library.
- AC-INT-11: không acknowledgement tự động trước Ticket confirm/convert.
- AC-INT-12: không token/SAS/body/binary trong SPFx config hoặc operational log.
- AC-INT-13: Defender Quarantine không được mô tả/triển khai như Outlook folder.
- AC-INT-14: mobile/tablet/desktop có loading/error/empty/confirmation và không mất action.
- AC-INT-15: source hiện tại cho Chat/Hotline/Manual và Intake conversion không regression.

## 23. Test strategy

- Unit: normalize address, idempotency key, classification decision table, CC exclusion, review validation, mapper malformed JSON.
- Repository: exact `$select/$expand`, indexed filters, ETag/412, unique conflict reconciliation, optional Integration Log lookups.
- Service: permission/Data Scope, each disposition, retry same operation key, sent-with-tracking-error.
- UI: states/actions, forbidden metadata, draft preservation, responsive checkpoints and accessibility.
- Power Automate/UAT fixtures: new case, reliable reply, reused conversation, missing Message-ID, loop/auto-reply, protected mail, Dynamic Delivery duplicate, attachment fail, move fail, concurrent main/reconciliation.
- Security: unauthenticated outbound endpoint rejected, cross-scope Intake hidden, logs/run history redact body/token.
- Regression: existing Intake tests, TKT intake conversion, FRM template, notification logs and production build.

## 24. Rủi ro còn lại

- Outlook connector có thể bỏ qua email lớn/protected/invalid; reconciliation và Defender/message-trace runbook giảm rủi ro nhưng không chứng minh zero-loss trước Exchange delivery.
- Delta query là per-folder; phải giữ checkpoint riêng cho Inbox và `TSS-NeedsReview`.
- Graph immutable ID đổi khi item chuyển sang archive mailbox hoặc export/reimport.
- Live schema có thể khác snapshot; migration phải dry-run/audit.
- OAuth authentication cho Power Automate HTTP trigger có thể chưa khả dụng ở tenant/region; khi đó cần approved proxy trước production, không quay về SAS URL trong browser.
- SRS chưa chứa toàn bộ Choice/field/policy mới; UAT chính thức cần change control.

## 25. Tài liệu tham chiếu

### Nội bộ

- [SRS INT](../../../.docs/documents/tss-srs-v2-ai-context.md#module-int).
- [INT SharePoint Lists theo SRS](../../../.docs/documents/tss-int-sharepoint-lists-srs-v2.md).
- [Phân tích INT/TKT email](../../../.docs/analysis/2026-08-28-int-email-intake-and-tkt-communication-analysis.md).
- [Permission audit](../../../.docs/knowledge/sharepoint/ADM/permission/tss-permission-audit-20260827170627Z.json).

### Microsoft Learn

- [Office 365 Outlook connector](https://learn.microsoft.com/en-us/connectors/office365/).
- [Outlook immutable identifiers](https://learn.microsoft.com/en-us/graph/outlook-immutable-id).
- [Message delta query](https://learn.microsoft.com/en-us/graph/delta-query-messages).
- [Get MIME content](https://learn.microsoft.com/en-us/graph/outlook-get-mime-message).
- [OAuth authentication for HTTP request triggers](https://learn.microsoft.com/en-us/power-automate/oauth-authentication).
- [Secure data in cloud flows](https://learn.microsoft.com/en-us/power-automate/guidance/coding-guidelines/use-secure-inputs-outputs-triggers).
- [Shared mailbox quarantine](https://learn.microsoft.com/en-us/defender-office-365/quarantine-shared-mailbox-messages).

