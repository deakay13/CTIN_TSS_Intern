import type {
  IIntakeFilter,
  IIntakeRequest,
  IIntakeAttachment,
  IIntakeIntegrationLog,
  INotificationLog,
  IQuickIntakePayload,
  IIntakeConvertPayload,
  IIntakeRejectPayload,
} from "./IIntakeRequest";

export interface IIntakeRequestRepository {
  getIntakeRequests(filter?: IIntakeFilter): Promise<readonly IIntakeRequest[]>;
  getIntakeById(id: number): Promise<IIntakeRequest | undefined>;
  submitQuickIntake(payload: IQuickIntakePayload): Promise<IIntakeRequest>;
  convertIntakeToTicket(payload: IIntakeConvertPayload): Promise<void>;
  autoConvertIntake(payload: IIntakeConvertPayload): Promise<void>;
  rejectIntakeRequest(payload: IIntakeRejectPayload): Promise<void>;
  acknowledgeIntake(id: number): Promise<void>;
  updateIntakeRequest(id: number, payload: import("./IIntakeRequest").IIntakeUpdatePayload): Promise<void>;
}

export interface IIntakeAttachmentRepository {
  getAttachmentsForIntake(intakeId: number): Promise<readonly IIntakeAttachment[]>;
}

export interface IIntakeLogRepository {
  getNotificationLogs(intakeId?: number): Promise<readonly INotificationLog[]>;
  getIntegrationLogs(): Promise<readonly IIntakeIntegrationLog[]>;
  retryIntegrationSync(channelId: number): Promise<void>;
}
