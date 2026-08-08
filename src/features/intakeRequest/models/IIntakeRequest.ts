import type { TicketSeverity, TicketSource } from "@features/supportCore";

export type IntakeRequestStatus =
  | "New"
  | "InReview"
  | "Confirmed"
  | "Rejected"
  | "Duplicate"
  | "Completed"
  | "Archived";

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
 * Interface đối tượng Tiếp nhận Yêu cầu (Intake Request)
 * Đã map đầy đủ 19 trường dữ liệu chuẩn theo danh sách SharePoint TSS_IntakeRequests
 */
export interface IIntakeRequest {
  id: number;
  intakeCode: string; // IntakeCode (Text, Required, Unique, Indexed)
  requestNumber: string; // Đồng bộ alias với intakeCode
  sourceType: TicketSource; // SourceType (Choice, Required, Indexed)
  source: TicketSource; // Đồng bộ alias với sourceType
  sourceMessageId?: string; // SourceMessageId (Text, Unique, Indexed)
  contentHash?: string; // ContentHash (Text, Indexed)
  senderName: string; // SenderName (Text)
  senderEmail: string; // SenderEmail (Text, Indexed)
  subject: string; // Subject (Text, Required, Indexed)
  bodyOriginal: string; // BodyOriginal (Multiple lines, Required)
  content: string; // Đồng bộ alias với bodyOriginal
  receivedAt: Date | string; // ReceivedAt (DateTime, Required, Indexed)
  status: IntakeRequestStatus; // Status (Choice, Required, Indexed)
  suggestedCustomerId?: number | string; // SuggestedCustomerId (Lookup, Indexed)
  suggestedProjectId?: number | string; // SuggestedProjectId (Lookup, Indexed)
  suggestedSerial?: string; // SuggestedSerial (Text, Indexed)
  confirmedTicketId?: number | string; // ConfirmedTicketId (Lookup, Unique, Indexed)
  convertedTicketId?: string; // Alias đại diện mã Ticket đã chuyển đổi
  rejectionReason?: string; // RejectionReason (Multiple lines)
  rejectReason?: string; // Alias đồng bộ với rejectionReason
  severityId?: number | string; // Severity Lookup ID
  severityCode?: string; // Cột SeverityCode trong bảng TSS_Severity (SVRT-01..04)
  level?: string; // Cột Level trong bảng TSS_Severity (Critical, High, Medium, Low)
  severity?: TicketSeverity; // SeverityEnum hiển thị màu sắc
  ticketType?: string; // TicketType (Choice, Indexed)
  note?: string; // Note (Multiple lines)
  notes?: string; // Alias đồng bộ với note
  sourceReferenceUrl?: string; // SourceReferenceUrl (URL)
  attachments?: readonly IIntakeAttachment[];
  alerts?: readonly string[];
  masterTicketNumber?: string;
}

export interface IIntakeFilter {
  id?: number;
  source?: TicketSource | "All";
  severity?: TicketSeverity | "All";
  status?: IntakeRequestStatus | "All";
  keyword?: string;
  fromDate?: string;
  toDate?: string;
}

export interface IIntakeUpdatePayload {
  intakeId: number;
  subject: string;
  content: string;
  source: TicketSource;
  severity: TicketSeverity;
  senderName: string;
  senderEmail?: string;
  sourceReferenceUrl?: string;
  note?: string;
}

export interface IQuickIntakePayload {
  source: TicketSource;
  senderName: string;
  senderEmail?: string;
  subject: string;
  content: string;
  severity?: TicketSeverity;
  sourceMessageId?: string;
  suggestedSerial?: string;
  sourceReferenceUrl?: string;
  note?: string;
  attachments?: readonly { fileName: string; fileUrl: string; imageUrl?: string; isImage?: boolean; file?: File }[];
}

export interface IIntakeConvertPayload {
  intakeId: number;
  category: string;
  assignee: string;
  priority: TicketSeverity;
  slaHours: number;
  note?: string;
  confirmedTicketId?: number;
}

export interface IIntakeRejectPayload {
  intakeId: number;
  type: "Reject" | "Duplicate";
  reason: string;
  masterTicketNumber?: string;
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
  id: number;
  channel: string; // Channel (Choice, Required, Indexed)
  status: "Success" | "Failed" | "Pending" | string; // Status (Choice, Required, Indexed)
  ticketId?: number; // TicketID (Lookup, Required, Indexed)
  intakeId?: number; // IntakeID (Lookup, Required, Indexed)
  created?: string;
}
