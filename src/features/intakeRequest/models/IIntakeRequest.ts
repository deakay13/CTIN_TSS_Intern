import type { TicketSeverity, TicketSource } from "@features/supportCore";

export type IntakeRequestStatus =
  | "New"
  | "Processing"
  | "Acknowledged"
  | "Converted"
  | "Rejected"
  | "Duplicate"
  | "Completed"
  | "Archived";

export interface IIntakeAttachment {
  id: number;
  fileName: string;
  fileUrl: string;
  fileSize?: number;
}

export interface IIntakeRequest {
  id: number;
  requestNumber: string;
  source: TicketSource;
  senderName: string;
  senderEmail: string;
  senderPhone?: string;
  subject: string;
  content: string;
  receivedAt: Date | string;
  severity?: TicketSeverity;
  status: IntakeRequestStatus;
  attachments?: readonly IIntakeAttachment[];
  alerts?: readonly string[];
  notes?: string;
  rejectReason?: string;
  masterTicketNumber?: string;
  convertedTicketId?: string;
}

export interface IIntakeFilter {
  source?: TicketSource | "All";
  severity?: TicketSeverity | "All";
  status?: IntakeRequestStatus | "All";
  keyword?: string;
  fromDate?: string;
  toDate?: string;
}

export interface IQuickIntakePayload {
  source: TicketSource;
  senderName: string;
  senderPhone?: string;
  senderEmail?: string;
  subject: string;
  content: string;
  severity?: TicketSeverity;
}

export interface IIntakeConvertPayload {
  intakeId: number;
  category: string;
  assignee: string;
  priority: TicketSeverity;
  slaHours: number;
  note?: string;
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
