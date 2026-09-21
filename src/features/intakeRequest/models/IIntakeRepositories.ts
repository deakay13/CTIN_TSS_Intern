import type {
  IIntakeFilter,
  IIntakeRequest,
  IIntakeAttachment,
  IIntakeIntegrationLog,
  IIntakeMessage,
  INotificationLog,
  IQuickIntakePayload,
  IIntakeConvertPayload,
  IIntakeRejectPayload,
} from "./IIntakeRequest";

export interface IIntakeQueryRepository {
  getIntakeRequests(filter?: IIntakeFilter): Promise<readonly IIntakeRequest[]>;
  getIntakeById(id: number): Promise<IIntakeRequest | undefined>;
  getIntakesByIds(ids: readonly number[]): Promise<readonly IIntakeRequest[]>;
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

/** Ứng viên message có thể là email cha mà một reply đang trỏ tới (InReplyTo/References). */
export interface IIntakeMessageReplyCandidate {
  intakeId: number;
  internetMessageId: string;
  intakeStatus: string;
}

export interface ICreateIntakeMessageRecord {
  intakeId: number;
  internetMessageId?: string;
  idempotencyKey?: string;
  inReplyTo?: string;
  references?: readonly string[];
  sequenceNo: number;
  isPrimary: boolean;
  subject: string;
  senderEmail: string;
  senderName: string;
  emailCcRecipients?: readonly string[];
  bodyOriginal: string;
  mailboxAddress?: string;
  graphImmutableId?: string;
  currentProviderMessageId?: string;
  receivedAt: string;
  correlationId?: string;
}

export interface IIntakeMessageRepository {
  listByIntakeId(intakeId: number): Promise<readonly IIntakeMessage[]>;
  getByIdempotencyKey(idempotencyKey: string): Promise<IIntakeMessage | undefined>;
  /** Tìm message ứng viên mà một InternetMessageId (InReplyTo hoặc References) đang trỏ tới. */
  findCandidatesByReplyReference(internetMessageIds: readonly string[]): Promise<readonly IIntakeMessageReplyCandidate[]>;
  create(input: ICreateIntakeMessageRecord): Promise<IIntakeMessage>;
}
