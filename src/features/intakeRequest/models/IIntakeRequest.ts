import type { TicketSeverity, TicketSource } from "@features/supportCore";
import type { IIntakeEmailExclusionMatchView } from "../contracts/IIntakeEmailExclusionGateway";

export type IntakeRequestStatus =
  | "New"
  | "InReview"
  | "Confirmed"
  | "Rejected"
  | "Duplicate"
  | "Completed"
  | "Archived"
  // INT-EMAIL-02 additive statuses
  | "NeedsReview"  // Requires manual Intake-employee review
  | "Routed";      // Reliable ExistingTicketReply – linked to Ticket via TKT port

export type IntakeRequestFilterStatus =
  | IntakeRequestStatus
  | "All"
  | "ConfirmedPending"
  | "TicketCreated"
  | "ExcludedSender"
  | "Unreplied";

export type IntakeNotificationType = "urgent" | "incomplete" | "unreplied";

export interface IIntakeNotificationItem {
  id: string;
  intakeId: number;
  intakeCode: string;
  source: TicketSource;
  subject: string;
  receivedAt?: string;
  type: IntakeNotificationType;
  description: string;
  missingFields?: readonly string[];
  rawItem: IIntakeRequest;
}

export interface IIntakeNotificationSummary {
  totalPending: number;
  activeAlerts: readonly IIntakeNotificationItem[];
  activeNotifications: readonly IIntakeNotificationItem[];
  unrepliedNotifications: readonly IIntakeNotificationItem[];
}

export interface IIntakeAttachment {
  id: number;
  intakeId?: number; // IntakeId (Lookup, Required, Indexed -> TSS_IntakeRequests)
  fileName: string;
  fileUrl: string; // FileUrl (URL, Required)
  imageUrl?: string; // Image (Picture)
  fileSize?: number;
  fileType?: string;
}

/**
 * Một email cụ thể trong lịch sử trao đổi của một Intake (TSS_IntakeMessages).
 * SequenceNo=1/isPrimary=true là email đầu tiên, luôn hiển thị mặc định trên UI;
 * các message còn lại là lịch sử reply, chỉ hiển thị khi người dùng mở rộng.
 */
export interface IIntakeMessage {
  id: number;
  intakeId: number; // IntakeId (Lookup, Required, Indexed -> TSS_IntakeRequests)
  internetMessageId?: string; // InternetMessageId (Text, Indexed)
  idempotencyKey?: string; // IdempotencyKey (Text, Indexed)
  inReplyTo?: string; // InReplyTo (Text, Indexed)
  references?: readonly string[]; // ReferencesJson (Note) parsed thành mảng
  sequenceNo: number; // SequenceNo (Number, Indexed)
  isPrimary: boolean; // IsPrimary (Boolean, Indexed)
  subject: string;
  senderEmail: string;
  senderName: string;
  emailCcRecipients?: readonly string[]; // CcRecipientsJson (Note) parsed thành mảng
  bodyOriginal: string;
  mailboxAddress?: string;
  graphImmutableId?: string;
  currentProviderMessageId?: string;
  receivedAt: string; // Chuẩn ISO 8601
  correlationId?: string;
}

/**
 * Interface đối tượng Tiếp nhận Yêu cầu (Intake Request)
 * Đã map đầy đủ 19 trường dữ liệu chuẩn theo danh sách SharePoint TSS_IntakeRequests
 */
export interface IIntakeRequest {
  id: number;
  recordOrigin?: "bridge" | "sharepoint";
  bridgeIntakeId?: number;
  intakeCode: string; // IntakeCode (Text, Required, Unique, Indexed)
  requestNumber: string; // Đồng bộ alias với intakeCode
  sourceType: TicketSource;
  source: TicketSource; // Đồng bộ alias với sourceType
  sourceMessageId?: string; // ID của tin nhắn gốc (ví dụ Zalo message id)
  suggestedSerial?: string; // Serial thiết bị nghi ngờ
  suggestedSerialRawId?: number; // Numeric ID for mapping
  suggestedDeviceId?: number | string; // ID thiết bị gợi ý
  suggestedDeviceRawId?: number; // Numeric ID for mapping
  suggestedCustomerId?: number | string; // SuggestedCustomerId (Lookup, Indexed)
  suggestedCustomerRawId?: number; // Numeric ID for mapping
  suggestedCustomerCode?: string; // Verified CustomerCode from expanded lookup
  suggestedProjectId?: number | string; // SuggestedProjectId (Lookup, Indexed)
  suggestedProjectRawId?: number; // Numeric ID for mapping
  suggestedProjectCode?: string; // Verified ProjectCode from expanded lookup
  ticketType?: string; // TicketType (Choice, Indexed)
  priorityProposal?: string; // Giá trị Priority do Rule Engine đề xuất (P1..P4)
  sourceReferenceUrl?: string; // Link đến bài viết/chat
  contentHash?: string; // ContentHash (Text, Indexed)

  senderName: string;
  senderEmail: string;
  /** To recipients captured from the received email; undefined means it was not captured or could not be read. */
  emailToRecipients?: readonly string[];
  /** CC from the received email; undefined means it was not captured or could not be read. */
  emailCcRecipients?: readonly string[];
  senderPhone?: string;

  subject: string;
  bodyOriginal: string; // Nội dung nguyên bản chưa sanitize
  content: string; // Nội dung đã sanitize an toàn để hiển thị

  receivedAt: string; // Chuẩn ISO 8601
  status: IntakeRequestStatus; // Enum status

  severityId?: number | string; // Severity Lookup ID
  severityCode?: string; // Cột SeverityCode trong bảng TSS_Severity (SVRT-01..04)
  level?: string; // Cột Level trong bảng TSS_Severity

  confirmedTicketId?: number | string; // Link tới ticket sau khi convert
  convertedTicketId?: string | number; // Link tới ticket sau khi convert
  /** Lookup tới yêu cầu gốc khi trạng thái là Trùng lặp. */
  duplicateOfIntakeId?: number;
  /** IntakeCode của yêu cầu gốc, lấy từ Lookup DuplicateOfIntake. */
  duplicateOfIntakeCode?: string;
  rejectionReason?: string; // Lý do từ chối
  rejectExplanation?: string; // Diễn giải chi tiết khi từ chối / báo trùng lặp (Cột RejectExplanation trên SharePoint)
  note?: string; // Ghi chú thêm
  
  isReplied?: boolean; // Cờ đánh dấu đã gửi email phản hồi

  // -------------------------------------------------------------------------
  // INT-EMAIL-02: Email classification projection fields (optional, email-only)
  // Read from SharePoint; never written by UI components.
  // Source: TSS_IntakeRequests columns added by the email migration.
  // -------------------------------------------------------------------------
  /** IntakeIdempotencyKey – primary deduplication key for inbound email */
  intakeIdempotencyKey?: string;
  /** Classification result: NewCase | ExistingTicketReply | NeedsReview | Duplicate | LoopSuppressed */
  emailClassification?: string;
  /** Safe reason code (e.g. INT_EMAIL_REPLY_SIGNAL_NO_MATCH) – no body/header values */
  classificationReason?: string;
  /** Classification workflow status: Pending | Processed | Failed */
  classificationStatus?: string;
  /** Current Exchange folder (Inbox | TSS-NeedsReview) */
  mailboxFolder?: string;
  /** Mailbox move status: NotRequired | Pending | Succeeded | Failed */
  moveStatus?: string;
  /** Lookup ID of matched Ticket (only after resolver/review validation) */
  matchedTicketId?: number;
  /** Thread key projection (no cross-repo lookup) */
  matchedThreadKey?: string;

  attachments?: readonly IIntakeAttachment[];
  /** Lịch sử email của Intake này (TSS_IntakeMessages), lazy-loaded khi mở chi tiết. */
  messages?: readonly IIntakeMessage[];
  alerts?: readonly string[]; // Các cảnh báo như "Có từ khóa khẩn cấp"
  /** Dynamic UI projection; never persisted to TSS_IntakeRequests. */
  emailExclusionMatch?: IIntakeEmailExclusionMatchView;
}


/**
 * Filter object dùng cho repository
 */
export interface IIntakeFilter {
  id?: number;
  status?: IntakeRequestFilterStatus;
  level?: string | "All"; // Filter theo level thay vì severity
  source?: string | "All";
  fromDate?: string; // Chuẩn ISO
  toDate?: string; // Chuẩn ISO
  keyword?: string; // Search tiêu đề, người gửi
}

/**
 * Payload dùng cho cập nhật thông tin phiếu (Sửa)
 */
export interface IIntakeUpdatePayload {
  intakeId: number;
  source: TicketSource;
  senderName: string;
  senderEmail?: string;
  senderPhone?: string;
  suggestedCustomerId?: number | string;
  suggestedProjectId?: number | string;
  suggestedDeviceId?: number | string;
  suggestedCustomerRawId?: number;
  suggestedProjectRawId?: number;
  subject: string;
  content: string;
  level?: string;
  suggestedSerial?: string;
  suggestedSerialRawId?: number;
  sourceReferenceUrl?: string;
  note?: string;
  confirmedTicketId?: number;
  attachments?: { fileName: string; fileUrl: string; isImage?: boolean; file?: File }[];
  deletedAttachmentNames?: string[];
}

/**
 * Payload dùng cho việc khởi tạo phiếu tiếp nhận nhanh (Quick Intake)
 */
export interface IQuickIntakePayload {
  source: TicketSource;
  senderName: string;
  senderEmail?: string;
  senderPhone?: string;
  suggestedCustomerId?: number | string;
  suggestedProjectId?: number | string;
  suggestedDeviceId?: number | string;
  subject: string;
  content: string;
  level?: string; // Dùng level thay cho severity
  sourceMessageId?: string;
  contentHash?: string;
  receivedAt?: string;
  suggestedCustomerRawId?: number;
  suggestedProjectRawId?: number;
  suggestedSerial?: string;
  suggestedSerialRawId?: number;
  sourceReferenceUrl?: string;
  note?: string;
  attachments?: {
    fileName: string;
    fileUrl?: string; // Có thể bỏ trống nếu upload file vật lý
    file?: File; // File object cho việc upload
    isImage?: boolean;
  }[];
}

export interface IIntakeConvertPayload {
  intakeId: number;
  category?: string;
  assignee?: string;
  priority?: TicketSeverity;
  slaHours?: number;
  note?: string;
  confirmedTicketId?: number;
}

export interface IIntakeRejectPayload {
  intakeId: number;
  type: "Reject" | "Duplicate";
  reason: string;
  reasonCode?: string;
  note?: string;
  masterIntakeId?: number;
}

export interface IIntakeBulkRejectInput {
  readonly intakeIds: readonly number[];
  readonly reason: string;
}

export interface IIntakeBulkRejectFailure {
  readonly intakeId: number;
  readonly message: string;
}

export interface IIntakeBulkRejectResult {
  readonly requestedCount: number;
  readonly succeededIds: readonly number[];
  readonly failures: readonly IIntakeBulkRejectFailure[];
}

export interface IIntakeIntegrationLog {
  id: number;
  channel: TicketSource;
  channelName: string;
  status: "Success" | "Error" | "Warning";
  lastSyncTime: string;
  endpoint: string;
  recordsProcessed: number;
  errorMessage?: string;
}

/**
 * Interface cho danh sách nhật ký thông báo SharePoint TSS_NotificationLogs
 */
export interface INotificationLog {
  id?: number;
  channel?: string; // Channel (Choice)
  status: "Success" | "Failed" | "Pending" | string; // Status (Choice)
  ticketId?: number; // TicketID (Lookup)
  intakeId?: number; // IntakeID (Lookup)
  sourceModule?: string;
  idempotencyKey?: string;
  entityKey?: string;
  ticketSLAId?: number;
  projectId?: number;
  slaDefinitionId?: number;
  warningRuleId?: number;
  target?: string;
  actionType?: string;
  recipientsJson?: string;
  retryCount?: number;
  maxRetries?: number;
  nextAttemptAt?: string | Date;
  sentAt?: string | Date;
  lastError?: string;
  created?: string;
}
