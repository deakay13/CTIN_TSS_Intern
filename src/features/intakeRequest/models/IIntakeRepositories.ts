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

export interface IIntakeQueryRepository {
  getIntakeRequests(filter?: IIntakeFilter): Promise<readonly IIntakeRequest[]>;
  getIntakeById(id: number): Promise<IIntakeRequest | undefined>;
  checkDuplicateIntake(payload: Partial<IQuickIntakePayload>): Promise<boolean>;
  getSeverityIdByLevel(level: string): Promise<number | undefined>;
  removeBridgeIntake?(intake: IIntakeRequest): Promise<void>;
}

export interface IIntakeCommandRepository {
  createIntake(payload: IQuickIntakePayload, severityId?: number): Promise<number>; // Returns new ID
  ensureSharePointIntake(intake: IIntakeRequest): Promise<number>;
  updateIntake(id: number, payload: Partial<Record<string, unknown>>): Promise<void>;
}

export interface IIntakeAttachmentRepository {
  getAttachmentsForIntake(intakeId: number): Promise<readonly IIntakeAttachment[]>;
  uploadIntakeAttachment(intakeId: number, file: File, fileName: string): Promise<void>;
  deleteIntakeAttachment(intakeId: number, fileName: string): Promise<void>;
}

export interface IIntakeLogRepository {
  getNotificationLogs(intakeId?: number): Promise<readonly INotificationLog[]>;
  getIntegrationLogs(): Promise<readonly IIntakeIntegrationLog[]>;
  retryIntegrationSync(channelId: number): Promise<void>;
  addNotificationLog(payload: Partial<INotificationLog>): Promise<void>;
}
