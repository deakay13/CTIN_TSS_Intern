# TKT Customer & Vendor Communication Design

**Ngày:** 2026-08-30

**Trạng thái (cập nhật 2026-09-08):** Giữ thiết kế domain/schema/UI; phần gửi sử dụng **Send email endpoint - Anyone** theo [hướng dẫn hiện hành](../../integrations/power-automate/send-email-anyone.md). Schema/permission đã có xác nhận lịch sử; UAT gửi TKT qua flow chung và inbound cần bằng chứng riêng.

**Phạm vi:** Hai audience email độc lập trên Ticket, Vendor mailbox/profile, message archive, inbound/outbound, RMA link tùy chọn và RBAC

## 1. Kết luận thiết kế

TKT Customer & Vendor Communication là một subsystem mới, không phải mở rộng `TSS_TicketActivities` hoặc `TSS_NotificationLogs` thành kho hội thoại. Subsystem có domain, SharePoint lists, Document Library, service, ViewModel và Power Automate/Graph integration riêng; Ticket Detail chỉ nhận Communication Panel qua seam `renderExtension` hiện có.

Mỗi Ticket có tối đa một Customer thread chính trong MVP và có `0..N` Vendor thread. Mỗi Vendor thread liên kết tối đa một RMA; Vendor thread có thể tồn tại khi chưa có RMA. Customer và Vendor không bao giờ dùng chung recipient set, sender profile hoặc message thread.

Email là communication evidence, không phải business command. Inbound vendor reply chỉ tạo message/thông báo; không tự đổi Ticket, SLA hoặc RMA.

## 2. Nguồn và mức hiệu lực

- SRS TKT hiện hành là baseline cho Ticket, Activity, notification, workflow và Data Scope.
- [Phân tích INT và TKT Communication](../../../.docs/analysis/2026-08-28-int-email-intake-and-tkt-communication-analysis.md#7-task-2--tkt-customer--vendor-communication) chứa quyết định nghiệp vụ đã chốt ngày 2026-08-30.
- [RMA Design Spec](2026-08-28-rma-ticket-device-sla-mvp-design.md#45-communication-và-rma-liên-kết-nhưng-độc-lập) và [RMA Implementation Plan](../plans/2026-08-28-rma-ticket-device-sla-mvp.md) định nghĩa consumer boundary cần giữ tương thích.
- [Full SharePoint schema](../../../.docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json) xác nhận AS-IS chưa có Communication lists/library/actions.
- Spec này là TO-BE. TKT SRS hiện chưa định nghĩa full Customer/Vendor conversation; cần addendum/change request trước nghiệm thu chính thức.

## 3. Mục tiêu

- Ticket Detail có hai tab `Khách hàng` và `Hãng`, không trộn recipients/messages.
- Nhân viên được thêm Customer contact vào To/CC với validation, cảnh báo và exact audit.
- Mỗi Vendor có nhiều recipient address và nhiều profile theo scope/priority/effective period.
- CISCO có thể dùng CTIN sender mailbox `noc.hcm@ctin.vn`; HPE, Ciena và vendor khác dùng profile cấu hình tương ứng.
- Inbound/outbound được correlate idempotently vào đúng thread.
- Lưu `.eml` gốc immutable, body HTML/text đã sanitize và attachment tách riêng trong Document Library.
- `TSS_NotificationLogs` chỉ làm outbox/delivery audit; `TSS_TicketActivities` chỉ append summary/link.
- Communication, Ticket, SLA và RMA có vòng đời độc lập.
- Cung cấp public read API trung lập cho RMA nhưng không cho RMA gửi/mutate Communication.

## 4. Ngoài phạm vi MVP

- Không xây mailbox client thay thế Outlook.
- Không hỗ trợ SMS/chat/social channel trong subsystem này.
- Không dùng một thread chung cho Customer và Vendor.
- Không tự đoán sender mailbox từ `TSS_Vendor.VendorEmail`.
- Không cho người dùng nhập CTIN sender mailbox tùy ý.
- Không tự trích xuất SR/mã RMA từ body để cập nhật business data.
- Không tự pause/resume SLA, resolve/close/cancel Ticket hoặc transition RMA.
- Không hard-delete message, `.eml`, body hoặc attachment từ TSS.
- Không sửa `src/core`; shared capability chỉ được dùng qua adapter ở composition.

## 5. Phương án đã cân nhắc

### 5.1. Dùng `TSS_NotificationLogs` làm conversation store

Không chọn. List này phù hợp outbox/delivery audit nhưng thiếu thread membership, inbound message, headers, archive state và full recipient semantics.

### 5.2. Dùng `TSS_TicketActivities` làm email archive

Không chọn. Activity append-only phục vụ operational timeline; full body/recipients/attachments sẽ làm repository, mapper, reporting và Choice schema chịu trách nhiệm không phù hợp.

### 5.3. Communication subsystem riêng + summary Activity — chọn

Communication lists/library là source of truth. Notification Log quản lý delivery. Ticket Activity chỉ append summary và safe link. Một feature độc lập `src/features/ticketCommunication` được compose vào Ticket Detail; `src/features/tickets` không import implementation của Communication.

## 6. Domain model và cardinality

```text
Ticket 1
├── Customer thread 0..1
│   └── Message 0..N
└── Vendor thread 0..N
    ├── Vendor profile 1
    ├── RMA 0..1
    └── Message 0..N
```

Rules:

- Customer `ThreadKey = CUSTOMER:TICKET:<TicketId>`; unique key bảo đảm tối đa một Customer thread.
- Vendor thread dùng server-generated `ThreadKey`; không unique theo Ticket/Vendor vì một Ticket có thể mở nhiều case hãng theo thời gian.
- Customer thread không có `VendorId` hoặc `RmaCaseId`.
- Customer thread dùng sender mailbox cấu hình hệ thống và lưu snapshot vào thread; không cần Vendor profile.
- Vendor thread bắt buộc `VendorId` và `MailboxProfileId`; `RmaCaseId` optional. Mọi thread lưu `SenderMailbox` snapshot để audit không đổi khi profile được sửa sau này.
- Một Vendor thread liên kết tối đa một RMA. RMA lookup vật lý nằm trên Communication thread; không thêm `CommunicationThreadId` vào `TSS_RMACases`.
- Khi thread liên kết RMA, RMA là source of truth của `VendorSrNumber` đã xác minh và `VendorRmaNumber`. Communication chỉ hiển thị projection và không sửa độc lập.
- Đóng Ticket/RMA/thread không tự đóng hai đối tượng còn lại.

## 7. Kiến trúc

```text
Ticket Detail renderExtension
  -> TicketCommunicationPanel
  -> useTicketCommunicationVM
  -> TicketCommunicationService
      -> Permission/Data Scope policy
      -> Recipient/Profile policy
      -> Thread/Message repositories
      -> Archive repository
      -> Notification outbox
      -> Ticket Activity summary port

Power Automate / Graph inbound worker
  -> Normalize message envelope
  -> INT classification/thread correlation boundary
  -> TicketCommunicationInboundService
  -> Message + archive metadata
  -> new-inbound notification

PowerAutomateTicketCommunicationTransport
  -> read stored Message/body/attachments through SharePoint
  -> PowerAutomateEmailService
  -> Send email endpoint - Anyone
  -> TSS records delivery status and Activity summary
```

Office 365 Outlook shared-mailbox trigger binds to a configured mailbox. Vì MVP có thể dùng nhiều CTIN mailbox, triển khai một thin trigger Flow cho mỗi physical mailbox đang active; tất cả gọi chung child flow `TKT-Communication-Ingest`. Không sao chép correlation/archive/business rules vào từng trigger. Một Vendor profile chỉ được activate khi mailbox listener tương ứng có connection owner, quyền và health check hợp lệ.

### 7.1. Feature isolation

- New feature root: `src/features/ticketCommunication`.
- Ticket feature exposes neutral Ticket snapshot/activity interfaces; it does not know Communication repositories or SharePoint internal names.
- Webpart composition creates adapters and injects Communication Panel through `TicketDetailRoutePage.renderExtension`.
- TKT Communication consumes RMA through a neutral link/read port. RMA consumes Communication through the public read API in section 17.
- INT classification can route reliable replies through an inbound port; INT does not import Communication Repository.

### 7.2. Transport gửi hiện hành

Dùng `POWER_AUTOMATE_FLOW_URL` trong cả hai file môi trường để gọi flow **Send email endpoint - Anyone**. Không triển khai OAuth/proxy riêng cho đường gửi này. TSS kiểm tra quyền/recipient và archive trước khi gọi; flow Anyone không tự xác minh actor TSS. Signed URL có trong cấu hình client nên không coi URL này là bí mật server-side hoặc chia sẻ nó trong tài liệu/log.

Payload HTTP là `IEmailNotificationPayload`; contract command của Communication chỉ còn là giao tiếp bên trong ứng dụng. Chi tiết trường, status và giới hạn ở [hướng dẫn gửi](../../integrations/power-automate/send-email-anyone.md).

## 8. Core contracts

```ts
export type TicketCommunicationAudience = "Customer" | "Vendor";
export type TicketCommunicationDirection = "Inbound" | "Outbound";
export type TicketCommunicationThreadStatus = "Draft" | "Active" | "Closed" | "Error";
export type TicketCommunicationDeliveryStatus =
  | "Received"
  | "Pending"
  | "Processing"
  | "Sent"
  | "Failed"
  | "DeadLetter";
export type TicketCommunicationArchiveStatus = "Pending" | "Succeeded" | "Failed";

export interface ITicketCommunicationThread {
  readonly id: number;
  readonly version: string;
  readonly threadKey: string;
  readonly ticketId: number;
  readonly audience: TicketCommunicationAudience;
  readonly vendorId?: number;
  readonly mailboxProfileId?: number;
  readonly senderMailbox: string;
  readonly rmaCaseId?: number;
  readonly vendorSrNumber?: string;
  readonly status: TicketCommunicationThreadStatus;
  readonly lastMessageAt?: string;
  readonly lastInboundAt?: string;
  readonly lastOutboundAt?: string;
  readonly hasNewInbound: boolean;
}

export interface ITicketCommunicationMessage {
  readonly id: number;
  readonly version: string;
  readonly messageKey: string;
  readonly threadId: number;
  readonly threadKey: string;
  readonly ticketId: number;
  readonly direction: TicketCommunicationDirection;
  readonly fromAddress: string;
  readonly to: readonly ICommunicationAddress[];
  readonly cc: readonly ICommunicationAddress[];
  readonly replyTo: readonly ICommunicationAddress[];
  readonly subject: string;
  readonly bodyPreview: string;
  readonly originalEmlUrl?: string;
  readonly bodyContentUrl?: string;
  readonly attachments: readonly ICommunicationAttachmentReference[];
  readonly archiveStatus: TicketCommunicationArchiveStatus;
  readonly deliveryStatus: TicketCommunicationDeliveryStatus;
  readonly internetMessageId?: string;
  readonly graphImmutableId?: string;
  readonly currentProviderMessageId?: string;
  readonly inReplyTo?: string;
  readonly references: readonly string[];
  readonly occurredAt: string;
  readonly correlationId: string;
}

export interface ICommunicationAddress {
  readonly address: string;
  readonly displayName?: string;
  readonly source: "Profile" | "TicketRequester" | "InboundCarryForward" | "Manual";
}

export interface ICommunicationAttachmentReference {
  readonly attachmentKey: string;
  readonly fileName: string;
  readonly contentType?: string;
  readonly size: number;
  readonly url?: string;
  readonly archiveStatus: TicketCommunicationArchiveStatus;
  readonly lastError?: string;
}
```

## 9. Thread service

```ts
export interface IOpenCustomerThreadCommand {
  readonly ticketId: number;
  readonly actorEmail: string;
  readonly operationKey: string;
}

export interface IOpenVendorThreadCommand {
  readonly ticketId: number;
  readonly vendorId: number;
  readonly mailboxProfileId: number;
  readonly actorEmail: string;
  readonly operationKey: string;
  readonly initialVendorSrNumber?: string;
}

export interface ILinkVendorThreadToRmaCommand {
  readonly threadId: number;
  readonly rmaCaseId: number;
  readonly confirmedVendorSrNumber?: string;
  readonly actorEmail: string;
  readonly expectedVersion: string;
  readonly operationKey: string;
}

export interface ITicketCommunicationThreadService {
  openCustomer(command: IOpenCustomerThreadCommand): Promise<ITicketCommunicationThread>;
  openVendor(command: IOpenVendorThreadCommand): Promise<ITicketCommunicationThread>;
  linkVendorToRma(command: ILinkVendorThreadToRmaCommand): Promise<ITicketCommunicationThread>;
  close(input: {
    readonly threadId: number;
    readonly actorEmail: string;
    readonly expectedVersion: string;
    readonly reason: string;
    readonly operationKey: string;
  }): Promise<ITicketCommunicationThread>;
}
```

Service re-evaluates Ticket scope/permission immediately before mutation. Open/link/close uses operation key and ETag. Link RMA additionally checks `ticket.communication.link-rma` and RMA permission through the RMA port; Ticket IDs must match.

## 10. Recipient and mailbox profile policy

Vendor resolution order:

1. Ticket Device → `TSS_Devices.VendorId`.
2. Ticket Project → `TSS_Projects.VendorId`.
3. Manual Vendor selection by authorized actor.

`TSS_Vendor.VendorEmail` is recipient fallback only when policy explicitly permits. It never determines CTIN sender mailbox.

Profile selection sorts active/effective profiles by exact scope match, priority descending and stable profile key. If zero or multiple equal best matches remain, UI requires manual selection and shows reason; it does not silently choose.

Customer recipient policy:

- Default To from Ticket requester/customer contact.
- Sender mailbox lấy từ non-secret Customer communication configuration; MVP mặc định `flow.erp@ctin.vn` và lưu snapshot vào thread.
- Actor may add Customer contacts to To/CC.
- Normalize/dedupe and warn for domains/contacts outside expected Customer context.
- Block Vendor addresses/profile recipients in Customer thread.

Vendor recipient policy:

- To/CC default from selected Vendor profile.
- Block requester/Customer recipients unless an explicit future policy exists; MVP has none.
- Sender mailbox fixed by selected profile and read-only in send form.
- CISCO profile may use `noc.hcm@ctin.vn`; other vendors use configured mailboxes.

Every send preview shows audience, From, To, CC, Reply-To, template and attachments before confirmation.

## 11. Outbound message flow

```ts
export interface ISendTicketCommunicationCommand {
  readonly threadId: number;
  readonly expectedThreadVersion: string;
  readonly actorEmail: string;
  readonly operationKey: string;
  readonly templateKey?: string;
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly subject: string;
  readonly bodyHtml: string;
  readonly attachments: readonly ICommunicationUploadInput[];
}

export interface ITicketCommunicationSendResult {
  readonly messageKey: string;
  readonly deliveryStatus: "Pending" | "Sent" | "Failed";
  readonly warning?: string;
}
```

Order:

1. Load thread/Ticket/profile and re-evaluate permission/Data Scope.
2. Validate audience, recipients, profile, attachment and thread status.
3. Reserve idempotent `MessageKey` and create message `DeliveryStatus=Pending`, `ArchiveStatus=Pending`.
4. Sanitize/persist outbound body and attachments in archive; failures become warning/retry state.
5. Create/reconcile `TSS_NotificationLogs` outbox row with `EntityKey=MessageKey` and exact recipients.
6. Adapter đọc lại Message/archive và gọi service email chung; retry dùng MessageKey và IdempotencyKey cũ.
7. TSS ánh xạ boolean của service thành Sent/Failed. Adapter chưa nhận provider identity hoặc archive `.eml` outbound từ flow chung.
8. Append one `Communication` Ticket Activity summary by a child idempotency key.

Lỗi gửi/archive/Activity không rollback Ticket. Khi kết quả chưa rõ, kiểm tra run history và hộp thư trước khi retry; adapter hiện không đối soát Graph tự động. Tệp archive lỗi bị loại khỏi payload; phải xử lý warning trước khi nghiệm thu đủ tệp.

## 12. Inbound correlation

Reliable mapping priority:

1. Durable `InReplyTo`/`References` match to indexed outbound `InternetMessageId`.
2. Provider/thread identity already mapped to `ThreadKey`.
3. Validated TSS Ticket/thread token nếu một tích hợp đã được xác minh phát hành; adapter Anyone hiện chưa cung cấp token này.

Subject and `ConversationId` alone never attach a message. Ambiguous inbound is handed to INT `NeedsReview`; no Communication message is attached to a Ticket until an authorized/deterministic decision exists.

Inbound order:

1. Normalize envelope and compute idempotency key.
2. Resolve thread with the policy above.
3. Create message metadata idempotently with `DeliveryStatus=Received`.
4. Archive `.eml`, sanitized body and attachments; keep message if any artifact fails.
5. Update thread last timestamps and `HasNewInbound=true` with ETag/retry.
6. Enqueue internal notification to assignee/team according to policy.
7. Append Communication Activity summary.

No inbound step calls Ticket workflow, SLA service or RMA transition service.

## 13. Archive design

Document Library: `TSS_TicketCommunicationArchive`.

Path:

```text
ticket/<TicketCode>/thread/<ThreadKey>/message/<MessageKey>/
├── original.eml
├── body.html or body.txt
└── attachments/<AttachmentKey>-<sanitized-file-name>
```

- `.eml` is immutable/read-only source evidence.
- UI renders only extracted/sanitized body; never raw HTML directly from `.eml`.
- List rows store metadata/URLs, not binary or large body.
- File name is sanitized; server-generated keys prevent path collision/traversal.
- Malware/allowlist/size policy runs before publishing attachment link.
- Archive retry is idempotent per artifact key. A failed artifact does not delete message or Completed Activity.
- Application does not implement hard delete/retention timer in MVP; Microsoft 365/SharePoint policy remains authoritative.

## 14. SharePoint Data Contract TO-BE

### 14.1. `TSS_TicketCommunicationThreads`

| Internal name | Type | Required | Unique | Indexed | Ghi chú |
| --- | --- | --- | --- | --- | --- |
| `ThreadKey` | Text | Yes | Yes | Yes | Durable business key |
| `TicketId` | Lookup → `TSS_Tickets` | Yes | No | Yes | Ticket owner |
| `Audience` | Choice | Yes | No | Yes | Customer/Vendor |
| `VendorId` | Lookup → `TSS_Vendor` | Vendor only | No | Yes | Null for Customer |
| `MailboxProfileId` | Lookup → profiles | Vendor only | No | Yes | Null for Customer |
| `SenderMailbox` | Text | Yes | No | Yes | Immutable snapshot used by thread |
| `ExternalConversationId` | Text | No | No | Yes | Provider signal |
| `RmaCaseId` | Lookup → `TSS_RMACases` | No | No | Yes | Vendor only |
| `VendorSrNumber` | Text | No | No | Yes | Editable only before RMA link |
| `Status` | Choice | Yes | No | Yes | Draft/Active/Closed/Error |
| `LastMessageAt` | DateTime | No | No | Yes | UTC |
| `LastInboundAt` | DateTime | No | No | Yes | UTC |
| `LastOutboundAt` | DateTime | No | No | Yes | UTC |
| `HasNewInbound` | Boolean | Yes | No | Yes | Default false |
| `IdempotencyKey` | Text | Yes | Yes | Yes | Open-thread operation |

### 14.2. `TSS_TicketCommunicationMessages`

| Internal name | Type | Required | Unique | Indexed | Ghi chú |
| --- | --- | --- | --- | --- | --- |
| `MessageKey` | Text | Yes | Yes | Yes | Durable key |
| `ThreadId` | Lookup → threads | Yes | No | Yes | Parent |
| `TicketId` | Lookup → tickets | Yes | No | Yes | Query/permission scope |
| `Direction` | Choice | Yes | No | Yes | Inbound/Outbound |
| `FromAddress` | Text | Yes | No | Yes | Normalized |
| `ToRecipientsJson` | Note plain text | Yes | No | No | Exact recipient array |
| `CcRecipientsJson` | Note plain text | No | No | No | Exact recipient array |
| `ReplyToJson` | Note plain text | No | No | No | Exact recipient array |
| `Subject` | Text | Yes | No | Yes | Preview/search field |
| `BodyPreview` | Note plain text | No | No | No | Sanitized/truncated |
| `OriginalEmlUrl` | URL | No | No | No | Permission checked at view |
| `BodyContentUrl` | URL | No | No | No | Sanitized artifact |
| `AttachmentsJson` | Note plain text | No | No | No | Metadata/reference only |
| `ArchiveStatus` | Choice | Yes | No | Yes | Pending/Succeeded/Failed |
| `ArchiveRetryCount` | Number integer | No | No | No | Default 0 |
| `ArchiveLastError` | Note plain text | No | No | No | Safe error |
| `DeliveryStatus` | Choice | Yes | No | Yes | Domain values |
| `NotificationLogId` | Lookup → logs | No | No | Yes | Outbound only |
| `InternetMessageId` | Text | No | No | Yes | Correlation |
| `GraphImmutableId` | Text | No | No | Yes | Provider locator |
| `CurrentProviderMessageId` | Text | No | No | Yes | Current locator |
| `InReplyTo` | Note plain text | No | No | No | Header |
| `ReferencesJson` | Note plain text | No | No | No | Header array |
| `SentAt` | DateTime | No | No | Yes | Outbound |
| `ReceivedAt` | DateTime | No | No | Yes | Inbound |
| `ActorEmail` | Text | No | No | Yes | Outbound actor snapshot |
| `CorrelationId` | Text | Yes | No | Yes | Trace |
| `IdempotencyKey` | Text | Yes | Yes | Yes | Retry identity |

### 14.3. `TSS_VendorCommunicationProfiles`

| Internal name | Type | Required | Unique | Indexed | Ghi chú |
| --- | --- | --- | --- | --- | --- |
| `ProfileKey` | Text | Yes | Yes | Yes | Durable key |
| `ProfileName` | Text | Yes | No | Yes | User-facing |
| `VendorId` | Lookup → `TSS_Vendor` | Yes | No | Yes | Vendor |
| `ToRecipientsJson` | Note plain text | Yes | No | No | Một hoặc nhiều To |
| `CcRecipientsJson` | Note plain text | No | No | No | Default CC |
| `SenderMailbox` | Text | Yes | No | Yes | CTIN shared mailbox |
| `ReplyToJson` | Note plain text | No | No | No | Reply-To |
| `ScopeType` | Choice | Yes | No | Yes | Global/Region/Project/Service |
| `ScopeKey` | Text | No | No | Yes | Required except Global |
| `TemplateKey` | Text | No | No | Yes | FRM template reference |
| `Priority` | Number integer | Yes | No | Yes | Higher wins |
| `IsActive` | Boolean | Yes | No | Yes | Default true |
| `EffectiveFrom` | DateTime | No | No | Yes | UTC |
| `EffectiveTo` | DateTime | No | No | Yes | UTC |

JSON recipients are validated on write. Profile contains no password, token, connection ID or secret.

### 14.4. Existing lists

- `TSS_TicketActivities.ActivityType` adds Choice `Communication`; source mapper/query/timeline/reporting must accept it.
- `TSS_NotificationLogs` remains delivery outbox. `EntityKey=MessageKey`, `RecipientsJson` stores exact To/CC/From/profile and status uses current physical values.
- `TSS_IntegrationLogs` holds safe correlation/error only.
- No new Communication field is added to `TSS_Tickets` or `TSS_RMACases`.

## 15. Repository design

- `SharePointCommunicationThreadRepository`: indexed query by Ticket/RMA/thread key; create/update with unique key and ETag.
- `SharePointCommunicationMessageRepository`: cursor/page query by thread/time; indexed correlation lookup; idempotent create/delivery update.
- `SharePointVendorCommunicationProfileRepository`: active/effective scoped query; no full list query without bounded paging.
- `SharePointCommunicationArchiveRepository`: file path, metadata, retry and permission-safe URL resolution.
- Mapper and serializer are separate from repositories. Lookup writes use `FieldNameId`; Person writes use `ensureUser` only when required.
- No OData `ne`, no `$top >= 5000`, and child properties are selected/expanded for lookup/person reads.

## 16. RBAC and Data Scope

TO-BE actions:

- `ticket.communication.view`.
- `ticket.communication.customer.send`.
- `ticket.communication.vendor.send`.
- `ticket.communication.vendor.open-case`.
- `ticket.communication.retry`.
- `ticket.communication.link-rma`.
- `ticket.communication.configure-profile`.

Recommended policy:

- Assigned Support Engineer in Ticket scope: view, send Customer/Vendor, open Vendor case and retry own failed message.
- Same-team participant in scope: view only by default.
- Team Lead in scope: view, send and retry team messages.
- ADM/Integration Admin: configure profile/mailbox; this does not grant access to arbitrary Ticket messages outside Data Scope.
- Link RMA requires both `ticket.communication.link-rma` and the RMA permission required by the RMA public port.
- `rma.read` never implies Communication view; Communication permission never implies RMA mutation.

Service enforces permission/Data Scope. Forbidden result contains no subject, recipient count, body preview, file URL or thread-existence metadata.

## 17. RMA integration contract

TKT exports a structural read API at composition boundary matching the approved RMA consumer:

```ts
export interface ITicketCommunicationReadApi {
  getVendorThreadByRmaCaseId(input: {
    readonly rmaCaseId: number;
    readonly ticketId: number;
    readonly actorEmail: string;
  }): Promise<
    | {
        readonly state: "Available";
        readonly thread?: {
          readonly threadKey: string;
          readonly ticketId: number;
          readonly rmaCaseId: number;
          readonly vendorId?: number;
          readonly status: "Draft" | "Active" | "Closed" | "Error";
          readonly lastMessageAt?: string;
          readonly lastInboundAt?: string;
          readonly lastOutboundAt?: string;
          readonly hasNewInbound: boolean;
          readonly openThreadUrl: string;
        };
      }
    | { readonly state: "Forbidden" | "Unavailable" }
  >;
  listVendorEvidence(input: {
    readonly rmaCaseId: number;
    readonly ticketId: number;
    readonly actorEmail: string;
  }): Promise<readonly {
    readonly threadKey: string;
    readonly messageKey: string;
    readonly attachmentKey?: string;
    readonly label: string;
    readonly occurredAt: string;
    readonly url: string;
  }[]>;
}
```

- API validates `rmaCaseId + ticketId`, Communication permission and Ticket Data Scope.
- URL is current authorized URL for UI use; RMA stores only stable descriptor/reference, never Communication URL/binary.
- API has no send/reply/archive/delete/link mutation.
- Closing/archive changes do not mutate Completed RMA Event.

RMA link command is the opposite direction and goes through a neutral `IRmaCommunicationLinkPort`; TKT does not import RMA Repository.

## 18. UI contract

Communication Panel is injected through `renderExtension(ticket)` and contains:

- Tab `Khách hàng`: one thread, requester/customer recipients, send/reply history.
- Tab `Hãng`: list of Vendor threads with Vendor, mailbox, SR, RMA badge/link, last reply and new-inbound indicator.
- Thread view: direction, From/To/CC, subject, time, sanitized body, archive warning, attachment links and delivery status.
- Compose form: visible From/To/CC/Reply-To, template, subject/body, attachment, validation summary and confirmation.
- Profile selector shown only when policy returns zero/multiple valid profiles; sender mailbox remains read-only.

Each tab/thread has independent loading, retryable error, empty, forbidden and sending states. Failure in Vendor tab does not erase Customer tab draft. Selected thread/draft survives retry.

Responsive:

- Mobile `<=768px`: tab + stacked thread cards; compose full-width; recipient chips wrap.
- Tablet `769–1024px`: thread list + drawer/stacked detail.
- Desktop `>=1025px`: split list/detail with bounded body and attachment region.

Icon-only actions have accessible names; focus remains visible; status uses text/icon, not color only.

## 19. Ticket Activity và notification

Activity summary examples:

- `Đã gửi email khách hàng`.
- `Đã nhận phản hồi khách hàng`.
- `Đã gửi email hãng CISCO`.
- `Đã nhận phản hồi hãng CISCO`.

`LinksJson` contains stable thread/message route descriptor, not raw body or unvalidated arbitrary URL. Activity is append-only and idempotent per message/direction summary.

New inbound notification targets current assignee/team according to Ticket notification policy. It only signals `Có phản hồi mới`; notification click opens Communication thread after access check. Notification does not invoke Ticket/RMA/SLA workflow.

## 20. Error model

- `TKT_COMM_THREAD_NOT_FOUND`.
- `TKT_COMM_PROFILE_NOT_FOUND`.
- `TKT_COMM_PROFILE_AMBIGUOUS`.
- `TKT_COMM_RECIPIENT_INVALID`.
- `TKT_COMM_AUDIENCE_MIXED`.
- `TKT_COMM_PERMISSION_DENIED`.
- `TKT_COMM_CONCURRENCY_CONFLICT`.
- `TKT_COMM_DUPLICATE_OPERATION`.
- `TKT_COMM_DELIVERY_FAILED`.
- `TKT_COMM_DELIVERY_UNCERTAIN`.
- `TKT_COMM_ARCHIVE_WARNING`.
- `TKT_COMM_INBOUND_AMBIGUOUS`.
- `TKT_COMM_RMA_MISMATCH`.

Raw connector/Graph/SharePoint errors are sanitized before UI/log. Delivery/archive warnings do not rollback Ticket or hide message metadata already persisted.

## 21. Observability

- Metrics by audience/profile: opened thread, inbound/outbound, sent/failed/dead-letter, archive failed, ambiguous inbound, retry, RMA link.
- Correlation: Flow run → Message idempotency key → MessageKey → NotificationLog → Activity child key.
- Alert: connection permission 403, profile with inactive mailbox, dead-letter/backlog, archive failures, inbound ambiguity spike, public API forbidden/unavailable anomaly.
- Do not log body, attachment binary, token, full protected endpoint or cross-scope recipient data.

## 22. Migration và cutover

1. Xác minh live schema, Permission Sets, vendor/device/project fields and mailbox ownership.
2. Nạp `migrate-tkt-communication-schema.js` và `audit-tkt-communication-schema.js` vào browser console của đúng site; chạy `migrateTicketCommunicationSchema()` dry-run và review exact lists/fields/lookups/indexes, archive folder và additive Activity Choice.
3. Sau approval, chạy migration với confirmation `APPLY_20260902_TKT_COMMUNICATION_V1`, rồi `auditTicketCommunicationSchema()` và dry-run lại để xác nhận no-op. [Hướng dẫn tạo thủ công](../../../.docs/knowledge/sharepoint/TKT/communication/manual-create-tkt-communication-schema.md) vẫn là phương án thay thế.
4. Seed permission actions without automatic user assignment.
5. Seed Vendor profiles only from owner-approved mailbox/recipient mapping; no guessed production address.
6. Deploy feature code with panel disabled/unavailable by default.
7. Xác minh flow **Send email endpoint - Anyone**, `POWER_AUTOMATE_FLOW_URL` ở hai môi trường và connection gửi; không import ZIP outbound riêng.
8. Deploy/verify one thin inbound trigger per active physical shared mailbox, all calling the shared ingest child flow.
9. Pilot Customer thread on test Ticket/profile.
10. Pilot Vendor profiles for CISCO, HPE and Ciena with explicit UAT recipients.
11. Enable inbound correlation/archive and then RMA read API/link integration.
12. Run hardening/UAT; widen access only after permission/data-leak checks pass.

**Cập nhật 2026-09-08:** Migration schema được người vận hành xác nhận ngày 2026-09-03; permission assignment hai site được người dùng xác nhận ngày 2026-09-05. Source gửi đã dùng flow chung; việc nhận thư TKT qua flow mới ở từng môi trường cần UAT riêng.

Rollback is non-destructive: disable panel/worker/profile, retain lists/files/logs, and keep Ticket/RMA core usable. Do not delete messages or rewrite completed Activities/RMA Events.

## 23. Tiêu chí nghiệm thu

- AC-COMM-01: Customer and Vendor messages never appear in the same thread or recipient set.
- AC-COMM-02: one Ticket supports one Customer thread and multiple Vendor threads.
- AC-COMM-03: employee-added Customer recipients are validated, warned and audited exactly.
- AC-COMM-04: Vendor profile resolves multiple To/CC and correct CTIN sender mailbox; no sender free text.
- AC-COMM-05: CISCO/HPE/Ciena each use approved profile configuration without hard-coded component logic.
- AC-COMM-06: retry dùng identity Message cũ; cần kiểm thử deduplication của flow chung trước khi xác nhận chỉ có một external delivery.
- AC-COMM-07: inbound reply maps only by durable evidence; ambiguous email goes INT NeedsReview.
- AC-COMM-08: `.eml`, sanitized body and attachment are archived; artifact failure keeps message with retry warning.
- AC-COMM-09: Ticket timeline stores summary/link only, not full body/recipient archive.
- AC-COMM-10: forbidden/cross-scope actor sees no message/thread metadata or file URL.
- AC-COMM-11: inbound vendor email never changes Ticket, SLA or RMA automatically.
- AC-COMM-12: closing Ticket/RMA/thread does not close the others.
- AC-COMM-13: Vendor thread can exist without RMA and link at most one RMA.
- AC-COMM-14: linked RMA shows verified SR/RMA source of truth without duplicate editable value.
- AC-COMM-15: RMA public read API matches section 17 and exposes no mutation.
- AC-COMM-16 (quyết định 2026-09-08): outbound dùng signed URL trong cấu hình client; không ghi URL này/token/body/binary vào tài liệu/log chia sẻ. Quyền TSS vẫn kiểm tra trong ứng dụng.
- AC-COMM-17: loading/error/empty/forbidden/send states and three responsive checkpoints pass.
- AC-COMM-18: existing Ticket workflow, Intake reply, notification, timeline, RMA and reporting regressions pass.

## 24. Test strategy

- Domain: cardinality, audience isolation, profile resolution, recipient normalization, RMA link and lifecycle independence.
- Repository: internal fields, lookup payloads, paging, ETag, unique operation, JSON corruption and permission-safe URL resolution.
- Service: each permission/action, duplicate/concurrent send, uncertain delivery reconciliation, archive warning and activity idempotency.
- Inbound: header mapping, reused subject/conversation, auto-reply/loop, ambiguous route, archive partial failure.
- UI: two tabs, thread switching, draft preservation, validation summary, forbidden state, accessibility/responsive.
- Integration: payload shared flow, To/CC, attachment, connection gửi, HTTP lỗi/timeout, Notification/Activity chain và RMA read API. Provider identity/MIME và inbound phải kiểm thử riêng khi được triển khai.
- Regression: full Ticket focused tests, reporting Activity mapping, INT email routing, RMA isolation and production build.

## 25. Rủi ro còn lại

- Mailbox/profile production mapping requires owner approval; documents do not prove Send As/Full Access.
- HTTP 2xx/Sent trong TSS không chứng minh thư đã vào Inbox; mất response có thể cần kiểm tra run history/hộp thư. Deduplication, Reply-To và provider identity phía flow chung cần xác minh riêng.
- Raw `.eml` and attachment may contain sensitive data; access/retention/DLP remain Microsoft 365 governance concerns.
- `TSS_TicketActivities.ActivityType` expansion affects Ticket timeline/reporting consumers and needs regression.
- RMA lists may not exist before RMA deployment; `RmaCaseId` lookup and public API stay feature-gated until dependency ready.
- TKT SRS lacks this subsystem; official acceptance requires change control.

## 26. Tài liệu tham chiếu

### Nội bộ

- [SRS TKT](../../../.docs/documents/tss-srs-v2-ai-context.md#module-tkt).
- [TKT SharePoint Lists theo SRS](../../../.docs/documents/tss-tkt-sharepoint-lists-srs-v2.md).
- [Phân tích INT/TKT email](../../../.docs/analysis/2026-08-28-int-email-intake-and-tkt-communication-analysis.md).
- [RMA Design Spec](2026-08-28-rma-ticket-device-sla-mvp-design.md).

### Microsoft Learn

- [Office 365 Outlook connector](https://learn.microsoft.com/en-us/connectors/office365/).
- [Outlook immutable identifiers](https://learn.microsoft.com/en-us/graph/outlook-immutable-id).
- [Get MIME content](https://learn.microsoft.com/en-us/graph/outlook-get-mime-message).
- [Message delta query](https://learn.microsoft.com/en-us/graph/delta-query-messages).
- Cấu hình gửi TKT hiện hành: [Send email endpoint - Anyone](../../integrations/power-automate/send-email-anyone.md).
- [Power Automate environment variables](https://learn.microsoft.com/en-us/power-automate/environment-variables).
