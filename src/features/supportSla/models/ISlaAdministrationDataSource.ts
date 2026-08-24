import type { IBusinessCalendar } from "./IBusinessCalendar";
import type { ISlaProjectSlaMapping } from "./ISlaMapping";
import type { ISlaProjectOption } from "./ISlaProjectCatalog";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPublishCommand,
  ISlaRecipientPermissionSetReference,
  ISlaWarningPolicyDefinition,
} from "./ISlaPolicyAdministration";
import type {
  ISlaNotificationOutboxRecord,
  ISlaRecipientContext,
  ISlaNotificationDispatchResult,
} from "./ISlaNotification";
import type { ITicketSlaAggregate } from "./ITicketSlaLifecycle";
import type { IAuditVersionViewModel } from "@core/audit/models/IAuditVersion";

export interface ISlaAdministrationSnapshot {
  policies: readonly ISlaPolicyAdministrationRecord[];
  warnings: readonly ISlaWarningPolicyDefinition[];
  calendars: readonly IBusinessCalendar[];
  mappings: readonly ISlaProjectSlaMapping[];
  ticketSla: ITicketSlaAggregate;
  ticketSlas?: readonly ITicketSlaAggregate[];
  notificationLogs: readonly ISlaNotificationOutboxRecord[];
  recipientPermissionSets: readonly ISlaRecipientPermissionSetReference[];
}

export interface ISlaRecalculationCatalog {
  policies: readonly ISlaPolicyAdministrationRecord[];
  mappings: readonly ISlaProjectSlaMapping[];
}

/**
 * Stable data boundary used by the SLA administration UI.
 *
 * Mock and SharePoint implementations must obey the same contract so the
 * Page/ViewModel/domain services remain unchanged when the runtime is rewired.
 */
export interface ISlaAdministrationDataSource {
  load(): Promise<ISlaAdministrationSnapshot>;
  /** Reads the configured TSS_Severity lookup (Level is the display value). */
  loadSeverities?(): Promise<readonly string[]>;
  loadPolicies(): Promise<readonly ISlaPolicyAdministrationRecord[]>;
  loadPolicyHistory(
    policyId: number,
  ): Promise<readonly IAuditVersionViewModel[]>;
  publishPolicy(
    policy: ISlaPolicyAdministrationRecord,
  ): Promise<ISlaPolicyAdministrationRecord>;
  updatePolicySeverity?(
    policy: ISlaPolicyAdministrationRecord,
    severity: string,
  ): Promise<ISlaPolicyAdministrationRecord>;
  publishPolicyCommand(
    command: ISlaPublishCommand,
  ): Promise<ISlaPolicyAdministrationRecord>;
  archivePolicy(id: number): Promise<void>;
  saveWarning(
    warning: ISlaWarningPolicyDefinition,
  ): Promise<ISlaWarningPolicyDefinition>;
  saveCalendar(calendar: IBusinessCalendar): Promise<IBusinessCalendar>;
  saveMapping(
    mapping: ISlaProjectSlaMapping,
  ): Promise<ISlaProjectSlaMapping>;
  getProjectOptions?(): Promise<readonly ISlaProjectOption[]>;
  saveTicketSla(aggregate: ITicketSlaAggregate): Promise<ITicketSlaAggregate>;
  /** Optional maintenance command for terminal Tickets with missing SLA side effects. */
  recoverClosedTicketSla?(ticketId: number, actor?: string): Promise<ITicketSlaAggregate>;
  getRecalculationCatalog(): Promise<ISlaRecalculationCatalog>;
  getNotificationRecipients(
    ticketId: number,
    permissionSetIds: readonly number[],
  ): Promise<ISlaRecipientContext>;
  appendNotificationIfAbsent(
    record: ISlaNotificationOutboxRecord,
  ): Promise<{ record: ISlaNotificationOutboxRecord; created: boolean }>;
  saveNotification(
    record: ISlaNotificationOutboxRecord,
  ): Promise<ISlaNotificationOutboxRecord>;
  getNotificationLogs(): Promise<readonly ISlaNotificationOutboxRecord[]>;
  /** Dispatches due notification outbox records through the configured transport. */
  dispatchNotificationQueue?(
    asOf: Date,
    batchSize?: number,
  ): Promise<ISlaNotificationDispatchResult>;
  /** Dispatches only explicitly authorized notification records for a manual run. */
  dispatchNotificationsByIds?(
    ids: readonly number[],
    asOf: Date,
  ): Promise<ISlaNotificationDispatchResult>;
}
