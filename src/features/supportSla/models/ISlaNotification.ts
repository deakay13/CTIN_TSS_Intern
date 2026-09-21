import type {
  ISlaWarningPolicyDefinition,
  SlaWarningAction,
  SlaWarningRecipientTarget,
} from "./ISlaPolicyAdministration";
import type {
  ITicketSlaAggregate,
  ITicketSlaReadModel,
  TicketSlaLifecycleState,
} from "./ITicketSlaLifecycle";
import type { ISlaProjectionCalendar, TicketSlaTarget } from "./ITicketSla";
import type { TicketSeverity } from "@features/supportCore";

export const SLA_NOTIFICATION_CHANNELS = ["Email", "Teams"] as const;
export type SlaNotificationChannel = (typeof SLA_NOTIFICATION_CHANNELS)[number];
export const SLA_NOTIFICATION_STATUSES = ["Pending", "Processing", "Sent", "Failed", "DeadLetter"] as const;
export type SlaNotificationStatus = (typeof SLA_NOTIFICATION_STATUSES)[number];

export type SlaNotificationPreviewItemStatus = "New" | "Existing" | "Blocked";

export interface ISlaRecipientIdentity {
  email: string;
  displayName?: string;
}

export interface ISlaRecipientContext {
  /** Recipient emails resolved from the current Ticket context. */
  targets: Readonly<Partial<Record<SlaWarningRecipientTarget, readonly string[]>>>;
  /** Optional display identities for preview screens. Email remains the source of truth for delivery. */
  identities?: Readonly<Partial<Record<SlaWarningRecipientTarget, readonly ISlaRecipientIdentity[]>>>;
}

export interface ISlaNotificationOutboxRecord {
  id?: number;
  /** SharePoint item ETag used to claim one delivery attempt atomically. */
  etag?: string;
  idempotencyKey: string;
  ticketSlaId?: number;
  ticketId: number;
  ticketCode: string;
  projectId: number;
  policyId: number;
  policyRevisionLabel?: string;
  /** @deprecated Compatibility projection for the current outbox schema. */
  policyVersion: number;
  warningRuleId: number;
  target: TicketSlaTarget;
  action: SlaWarningAction;
  channel: SlaNotificationChannel;
  recipients: readonly string[];
  status: SlaNotificationStatus;
  retryCount: number;
  maxRetries: number;
  nextAttemptAt?: Date;
  sentAt?: Date;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISlaNotificationEvaluationIssue {
  warningRuleId: number;
  code: "MISSING_TARGET" | "MISSING_RECIPIENT";
  message: string;
}

export interface ISlaNotificationEvaluation {
  candidates: readonly ISlaNotificationOutboxRecord[];
  issues: readonly ISlaNotificationEvaluationIssue[];
}

export interface ISlaNotificationPreviewItem {
  idempotencyKey: string;
  ticketSlaId?: number;
  ticketId: number;
  ticketCode: string;
  projectId: number;
  projectCode?: string;
  projectName?: string;
  severity: TicketSeverity;
  state: TicketSlaLifecycleState;
  policyCode?: string;
  warningRuleId: number;
  milestone?: string;
  target?: TicketSlaTarget;
  action?: SlaWarningAction;
  channel?: SlaNotificationChannel;
  recipientTargets: readonly SlaWarningRecipientTarget[];
  assignees: readonly ISlaRecipientIdentity[];
  recipients: readonly string[];
  /** Display identities for the preview; recipients remains the delivery source of truth. */
  recipientIdentities: readonly ISlaRecipientIdentity[];
  status: SlaNotificationPreviewItemStatus;
  issueCode?: ISlaNotificationEvaluationIssue["code"];
  issue?: string;
}

export interface ISlaNotificationPreview {
  asOf: Date;
  totalTickets: number;
  evaluatedTickets: number;
  skippedTickets: number;
  failedTickets: number;
  items: readonly ISlaNotificationPreviewItem[];
  issues: readonly ISlaNotificationEvaluationIssue[];
}

export interface ISlaNotificationDispatchResult {
  attempted: number;
  sent: number;
  failed: number;
  deadLettered: number;
}

export interface ISlaNotificationRepository {
  appendIfAbsent(record: ISlaNotificationOutboxRecord): Promise<{ record: ISlaNotificationOutboxRecord; created: boolean }>;
  getAll(): Promise<readonly ISlaNotificationOutboxRecord[]>;
  getDue(asOf: Date, batchSize: number): Promise<readonly ISlaNotificationOutboxRecord[]>;
  getByIds(ids: readonly number[]): Promise<readonly ISlaNotificationOutboxRecord[]>;
  claim(record: ISlaNotificationOutboxRecord, leaseUntil: Date): Promise<ISlaNotificationOutboxRecord | undefined>;
  save(record: ISlaNotificationOutboxRecord): Promise<ISlaNotificationOutboxRecord>;
}

export interface ISlaNotificationEvaluationInput {
  aggregate: ITicketSlaAggregate;
  readModel: ITicketSlaReadModel;
  rules: readonly ISlaWarningPolicyDefinition[];
  recipients: ISlaRecipientContext;
  asOf: Date;
  channel?: SlaNotificationChannel;
  maxRetries?: number;
}

export interface ISlaNextActionInput {
  aggregate: ITicketSlaAggregate;
  rules: readonly ISlaWarningPolicyDefinition[];
  asOf: Date;
  calendar?: ISlaProjectionCalendar;
  completedKeys?: readonly string[];
}

export interface ISlaRetryPolicy {
  maxRetries: number;
  baseDelayMinutes: number;
  maxDelayMinutes: number;
}
