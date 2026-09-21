import type { IBusinessCalendarRepository } from "../models/IBusinessCalendar";
import type {
  ICalendarException,
  ICalendarExceptionRepository,
} from "../models/ICalendarException";
import type {
  ISlaAdministrationDataSource,
  ISlaAdministrationSnapshot,
  ISlaRecalculationCatalog,
} from "../models/ISlaAdministrationDataSource";
import type { ISlaProjectSlaMapping } from "../models/ISlaMapping";
import type {
  ISlaProjectOption,
  ISlaProjectServicePeriod,
} from "../models/ISlaProjectCatalog";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPublishCommand,
  SlaWarningRecipientTarget,
  ISlaWarningPolicyDefinition,
} from "../models/ISlaPolicyAdministration";
import type {
  ISlaNotificationOutboxRecord,
  ISlaNotificationRepository,
  ISlaRecipientContext,
  ISlaRecipientIdentity,
} from "../models/ISlaNotification";
import type { ITicketSlaAggregate } from "../models/ITicketSlaLifecycle";
import type { IAuditVersionViewModel } from "@core/audit/models/IAuditVersion";
import SlaPolicyAdministrationService from "../services/SlaPolicyAdministrationService";
import SlaNotificationOutboxProcessor from "../services/SlaNotificationOutboxProcessor";
import SlaNotificationPowerAutomateTransport from "../services/SlaNotificationPowerAutomateTransport";
import ProjectSlaMappingSynchronizationService from "../services/ProjectSlaMappingSynchronizationService";
import type { ISlaProjectMappingSynchronizationResult } from "../models/ISlaProjectMappingSynchronization";

export interface ISlaPolicyAdministrationRepository {
  getAll(): Promise<readonly ISlaPolicyAdministrationRecord[]>;
  getById(id: number): Promise<ISlaPolicyAdministrationRecord | undefined>;
  getVersionsByCode(
    code: string,
  ): Promise<readonly ISlaPolicyAdministrationRecord[]>;
  existsByCode(code: string): Promise<boolean>;
  publish(
    policy: ISlaPolicyAdministrationRecord,
  ): Promise<ISlaPolicyAdministrationRecord>;
  updateDraft(
    policy: ISlaPolicyAdministrationRecord,
  ): Promise<ISlaPolicyAdministrationRecord>;
  updatePolicySeverity?(
    policy: ISlaPolicyAdministrationRecord,
    severity: string,
  ): Promise<ISlaPolicyAdministrationRecord>;
  archive(id: number): Promise<void>;
}

export interface ISlaWarningPolicyRepository {
  getAll(): Promise<readonly ISlaWarningPolicyDefinition[]>;
  save(
    warning: ISlaWarningPolicyDefinition,
  ): Promise<ISlaWarningPolicyDefinition>;
}

export interface ISlaProjectMappingAdministrationRepository {
  getAll(): Promise<readonly ISlaProjectSlaMapping[]>;
  /** Optional MDM default SLA lookup for runtime resolution fallback. */
  getProjectDefaultSlaDefinitionId?(projectId: number): Promise<number | undefined>;
  /** Optional contract dates used by the Ticket SLA resolver. */
  getProjectServicePeriod?(projectId: number): Promise<ISlaProjectServicePeriod | undefined>;
  /** Optional for older host compositions that do not render the mapping form. */
  getProjectOptions?(): Promise<readonly ISlaProjectOption[]>;
  save(mapping: ISlaProjectSlaMapping): Promise<ISlaProjectSlaMapping>;
}

/**
 * TKT/ADM/MDM-facing workspace port. A production implementation hydrates the
 * selected Ticket SLA and obtains recalculation/recipient context from the
 * owning module gateways instead of reading their SharePoint Lists directly.
 */
export interface ISlaTicketAdministrationWorkspace {
  load(): Promise<ITicketSlaAggregate>;
  loadAll?(): Promise<readonly ITicketSlaAggregate[]>;
  save(aggregate: ITicketSlaAggregate): Promise<ITicketSlaAggregate>;
  /** Repairs terminal Tickets whose SLA snapshot/events were only partially persisted. */
  recoverClosedTicketSla?(ticketId: number, actor?: string): Promise<ITicketSlaAggregate>;
  getRecalculationCatalog(): Promise<ISlaRecalculationCatalog>;
  getNotificationRecipients(
    ticketId: number,
    targets: readonly SlaWarningRecipientTarget[],
  ): Promise<ISlaRecipientContext>;
  resolveNotificationRecipientIdentities?(
    emails: readonly string[],
  ): Promise<readonly ISlaRecipientIdentity[]>;
}

export interface ISharePointSlaAdministrationRepositories {
  policies: ISlaPolicyAdministrationRepository;
  warnings: ISlaWarningPolicyRepository;
  calendars: IBusinessCalendarRepository;
  calendarExceptions: ICalendarExceptionRepository;
  mappings: ISlaProjectMappingAdministrationRepository;
  ticketWorkspace: ISlaTicketAdministrationWorkspace;
  notifications: ISlaNotificationRepository;
  policyHistory: {
    getPolicyHistory(
      policyId: number,
    ): Promise<readonly IAuditVersionViewModel[]>;
  };
  severities?: { list(): Promise<readonly { level: string }[]> };
}

/**
 * Production datasource composition for SharePoint repository adapters.
 *
 * Field/query/payload mapping stays inside each repository. This class only
 * coordinates their public ports and therefore does not need to change when
 * the UI switches from mock to SharePoint.
 */
export default class SharePointSlaAdministrationDataSource
implements ISlaAdministrationDataSource {
  private readonly policyService = new SlaPolicyAdministrationService();
  private readonly mappingSynchronizationService =
    new ProjectSlaMappingSynchronizationService();
  private readonly notificationProcessor = new SlaNotificationOutboxProcessor();
  private readonly notificationTransport = new SlaNotificationPowerAutomateTransport();

  public constructor(
    private readonly repositories: ISharePointSlaAdministrationRepositories,
  ) {}

  public async load(): Promise<ISlaAdministrationSnapshot> {
    const startedAt = Date.now();
    const ticketSlasPromise = this.repositories.ticketWorkspace.loadAll
      ? this.repositories.ticketWorkspace.loadAll()
      : this.repositories.ticketWorkspace.load().then((item) => [item]);
    const [
      policies,
      warnings,
      calendars,
      calendarExceptions,
      mappings,
      ticketSlas,
      notificationLogs,
    ] = await Promise.all([
      this.loadPart("policies", this.repositories.policies.getAll()),
      this.loadPart("warnings", this.repositories.warnings.getAll()),
      this.loadPart("calendars", this.repositories.calendars.getAll()),
      this.loadPart("calendarExceptions", this.repositories.calendarExceptions.getAll()),
      this.loadPart("mappings", this.repositories.mappings.getAll()),
      this.loadPart("ticketWorkspace", ticketSlasPromise),
      this.loadPart("notifications", this.repositories.notifications.getAll()),
    ]);
    const snapshot = {
      policies,
      warnings,
      calendars,
      calendarExceptions,
      mappings,
      ticketSla: ticketSlas[0] || emptyTicketSla(),
      ticketSlas,
      notificationLogs,
    };
    console.info("[SLA_ADMIN_QUERY_TELEMETRY]", JSON.stringify({
      timestamp: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      rbacRequestCount: 0,
      ticketSharePointCount: ticketSlas.length,
      ticketScopeFilteredCount: 0,
      fallbackSlaCount: ticketSlas.filter((item) => !item.snapshot.projection).length,
      policyCount: policies.length,
      warningCount: warnings.length,
      calendarCount: calendars.length,
      calendarExceptionCount: calendarExceptions.length,
      mappingCount: mappings.length,
      notificationCount: notificationLogs.length,
    }));
    return snapshot;
  }

  private async loadPart<T>(source: string, request: Promise<T>): Promise<T> {
    try {
      return await request;
    } catch (caught) {
      const error = caught instanceof Error
        ? caught
        : new Error(String(caught));
      const statusMatch = error.message.match(/\b([45]\d{2})\b/);
      const responseStart = error.message.indexOf("{");
      let sharePointResponse: unknown;
      if (responseStart >= 0) {
        try {
          sharePointResponse = JSON.parse(error.message.slice(responseStart));
        } catch {
          sharePointResponse = error.message.slice(responseStart);
        }
      }
      const missingFieldMatch = error.message.match(
        /field or property '([^']+)' does not exist/i,
      );
      console.error("[SLA_ADMIN_LOAD_FAILED]", JSON.stringify({
        timestamp: new Date().toISOString(),
        operation: "SLA_ADMIN_LOAD",
        source,
        schemaIssue: missingFieldMatch
          ? {
            list: source === "ticketWorkspace"
              ? "TSS_TicketSLA"
              : source === "calendars"
                ? "TSS_BusinessCalendarPeriods"
                : undefined,
            field: missingFieldMatch[1],
            action: "Verify the SharePoint internal field name and list before retrying.",
          }
          : undefined,
        httpStatus: statusMatch ? Number(statusMatch[1]) : undefined,
        error: {
          name: error.name,
          message: error.message,
          stack: error.stack,
        },
        sharePointResponse,
      }, null, 2));
      throw caught;
    }
  }

  public loadPolicies(): Promise<readonly ISlaPolicyAdministrationRecord[]> {
    return this.repositories.policies.getAll();
  }

  public loadPolicyHistory(
    policyId: number,
  ): Promise<readonly IAuditVersionViewModel[]> {
    return this.repositories.policyHistory.getPolicyHistory(policyId);
  }

  public async loadSeverities(): Promise<readonly string[]> {
    if (!this.repositories.severities) return [];
    return (await this.repositories.severities.list())
      .map((item) => item.level.trim())
      .filter(Boolean);
  }

  public publishPolicy(
    policy: ISlaPolicyAdministrationRecord,
  ): Promise<ISlaPolicyAdministrationRecord> {
    return this.repositories.policies.publish(policy);
  }

  public updatePolicySeverity(
    policy: ISlaPolicyAdministrationRecord,
    severity: string,
  ): Promise<ISlaPolicyAdministrationRecord> {
    return this.repositories.policies.updatePolicySeverity!(policy, severity);
  }

  public updateDraft(
    policy: ISlaPolicyAdministrationRecord,
  ): Promise<ISlaPolicyAdministrationRecord> {
    return this.repositories.policies.updateDraft(policy);
  }

  public publishPolicyCommand(
    command: ISlaPublishCommand,
  ): Promise<ISlaPolicyAdministrationRecord> {
    return this.policyService.execute(command, this.repositories.policies);
  }

  public archivePolicy(id: number): Promise<void> {
    return this.repositories.policies.archive(id);
  }

  public saveWarning(
    warning: ISlaWarningPolicyDefinition,
  ): Promise<ISlaWarningPolicyDefinition> {
    return this.repositories.warnings.save(warning);
  }

  public saveCalendar(
    calendar: Parameters<IBusinessCalendarRepository["save"]>[0],
  ): ReturnType<IBusinessCalendarRepository["save"]> {
    return this.repositories.calendars.save(calendar);
  }

  public saveCalendarException(
    exception: ICalendarException,
  ): Promise<ICalendarException> {
    return this.repositories.calendarExceptions.save(exception);
  }

  public saveMapping(
    mapping: ISlaProjectSlaMapping,
  ): Promise<ISlaProjectSlaMapping> {
    return this.repositories.mappings.save(mapping);
  }

  public getProjectOptions(): Promise<readonly ISlaProjectOption[]> {
    return this.repositories.mappings.getProjectOptions
      ? this.repositories.mappings.getProjectOptions()
      : Promise.resolve([]);
  }

  public async synchronizeProjectMappings(
    mappingIds: readonly number[],
  ): Promise<ISlaProjectMappingSynchronizationResult> {
    if (!this.repositories.mappings.getProjectOptions) {
      throw new Error("Đồng bộ liên kết dự án chưa được cấu hình.");
    }
    const requestedIds = new Set(mappingIds);
    const [mappings, projects, policies, calendars] = await Promise.all([
      this.repositories.mappings.getAll(),
      this.repositories.mappings.getProjectOptions(),
      this.repositories.policies.getAll(),
      this.repositories.calendars.getAll(),
    ]);
    return this.mappingSynchronizationService.synchronize({
      mappings: mappings.filter((mapping) => requestedIds.has(mapping.id)),
      projects,
      policies,
      calendars,
    });
  }

  public saveTicketSla(
    aggregate: ITicketSlaAggregate,
  ): Promise<ITicketSlaAggregate> {
    return this.repositories.ticketWorkspace.save(aggregate);
  }

  public recoverClosedTicketSla(
    ticketId: number,
    actor?: string,
  ): Promise<ITicketSlaAggregate> {
    if (!this.repositories.ticketWorkspace.recoverClosedTicketSla) {
      return Promise.reject(new Error("SLA closed-ticket recovery is not configured."));
    }
    return this.repositories.ticketWorkspace.recoverClosedTicketSla(ticketId, actor);
  }

  public getRecalculationCatalog(): Promise<ISlaRecalculationCatalog> {
    return this.repositories.ticketWorkspace.getRecalculationCatalog();
  }

  public getNotificationRecipients(
    ticketId: number,
    targets: readonly SlaWarningRecipientTarget[],
  ): Promise<ISlaRecipientContext> {
    return this.repositories.ticketWorkspace.getNotificationRecipients(ticketId, targets);
  }

  public resolveNotificationRecipientIdentities(
    emails: readonly string[],
  ): Promise<readonly ISlaRecipientIdentity[]> {
    return this.repositories.ticketWorkspace.resolveNotificationRecipientIdentities
      ? this.repositories.ticketWorkspace.resolveNotificationRecipientIdentities(emails)
      : Promise.resolve(emails
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean)
        .map((email) => ({ email })));
  }

  public async appendNotificationIfAbsent(
    record: ISlaNotificationOutboxRecord,
  ): Promise<{ record: ISlaNotificationOutboxRecord; created: boolean }> {
    return this.repositories.notifications.appendIfAbsent(record);
  }

  public saveNotification(
    record: ISlaNotificationOutboxRecord,
  ): Promise<ISlaNotificationOutboxRecord> {
    return this.repositories.notifications.save(record);
  }

  public getNotificationLogs():
  Promise<readonly ISlaNotificationOutboxRecord[]> {
    return this.repositories.notifications.getAll();
  }

  public dispatchNotificationQueue(
    asOf: Date,
    batchSize = 100,
  ) {
    return this.notificationProcessor.dispatchDue(
      this.repositories.notifications,
      this.notificationTransport,
      asOf,
      batchSize,
    );
  }

  public dispatchNotificationsByIds(
    ids: readonly number[],
    asOf: Date,
  ) {
    return this.notificationProcessor.dispatchByIds(
      this.repositories.notifications,
      this.notificationTransport,
      ids,
      asOf,
    );
  }
}

const emptyTicketSla = (): ITicketSlaAggregate => ({
  snapshot: {
    ticketId: 0,
    ticketCode: "",
    projectId: 0,
    severity: "Medium",
    state: "NotConfigured",
    actuals: {},
    pauseHistory: [],
    createdAt: new Date(0),
    updatedAt: new Date(0),
  },
  events: [],
});
