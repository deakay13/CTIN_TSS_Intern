import type { ISlaWarningPolicyDefinition, SlaWarningAction } from "./ISlaPolicyAdministration";
import type { ITicketSlaAggregate, ITicketSlaReadModel } from "./ITicketSlaLifecycle";
import type { ISlaProjectionCalendar, TicketSlaTarget } from "./ITicketSla";

export const SLA_NOTIFICATION_CHANNELS = ["Email", "Teams"] as const;
export type SlaNotificationChannel = (typeof SLA_NOTIFICATION_CHANNELS)[number];
export const SLA_NOTIFICATION_STATUSES = ["Pending", "Sent", "Failed", "DeadLetter"] as const;
export type SlaNotificationStatus = (typeof SLA_NOTIFICATION_STATUSES)[number];

export interface ISlaRecipientContext {
  assignee?: string;
  teamLead?: string;
  l1?: readonly string[];
  l2?: readonly string[];
  l3?: readonly string[];
  leadership?: readonly string[];
}

export interface ISlaNotificationOutboxRecord {
  id?: number;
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

export interface ISlaNotificationRepository {
  appendIfAbsent(record: ISlaNotificationOutboxRecord): Promise<{ record: ISlaNotificationOutboxRecord; created: boolean }>;
  getAll(): Promise<readonly ISlaNotificationOutboxRecord[]>;
  getDue(asOf: Date, batchSize: number): Promise<readonly ISlaNotificationOutboxRecord[]>;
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
