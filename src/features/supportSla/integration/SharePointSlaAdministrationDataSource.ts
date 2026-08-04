import type { IBusinessCalendarRepository } from "../models/IBusinessCalendar";
import type {
  ISlaAdministrationDataSource,
  ISlaAdministrationSnapshot,
  ISlaRecalculationCatalog,
} from "../models/ISlaAdministrationDataSource";
import type { ISlaProjectSlaMapping } from "../models/ISlaMapping";
import type { ISlaProjectOption } from "../models/ISlaProjectCatalog";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPublishCommand,
  ISlaWarningPolicyDefinition,
} from "../models/ISlaPolicyAdministration";
import type {
  ISlaNotificationOutboxRecord,
  ISlaNotificationRepository,
  ISlaRecipientContext,
} from "../models/ISlaNotification";
import type { ITicketSlaAggregate } from "../models/ITicketSlaLifecycle";
import SlaPolicyAdministrationService from "../services/SlaPolicyAdministrationService";

export interface ISlaPolicyAdministrationRepository {
  getAll(): Promise<readonly ISlaPolicyAdministrationRecord[]>;
  getById(id: number): Promise<ISlaPolicyAdministrationRecord | undefined>;
  getVersionsByCode(
    code: string,
  ): Promise<readonly ISlaPolicyAdministrationRecord[]>;
  getLatestVersionByCode(
    code: string,
  ): Promise<ISlaPolicyAdministrationRecord | undefined>;
  existsByCode(code: string): Promise<boolean>;
  existsByVersionKey(versionKey: string): Promise<boolean>;
  publish(
    policy: ISlaPolicyAdministrationRecord,
  ): Promise<ISlaPolicyAdministrationRecord>;
  updateDraft(
    policy: ISlaPolicyAdministrationRecord,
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
  getProjectOptions(): Promise<readonly ISlaProjectOption[]>;
  save(mapping: ISlaProjectSlaMapping): Promise<ISlaProjectSlaMapping>;
}

/**
 * TKT/ADM/MDM-facing workspace port. A production implementation hydrates the
 * selected Ticket SLA and obtains recalculation/recipient context from the
 * owning module gateways instead of reading their SharePoint Lists directly.
 */
export interface ISlaTicketAdministrationWorkspace {
  load(): Promise<ITicketSlaAggregate>;
  save(aggregate: ITicketSlaAggregate): Promise<ITicketSlaAggregate>;
  getRecalculationCatalog(): Promise<ISlaRecalculationCatalog>;
  getNotificationRecipients(): Promise<ISlaRecipientContext>;
}

export interface ISharePointSlaAdministrationRepositories {
  policies: ISlaPolicyAdministrationRepository;
  warnings: ISlaWarningPolicyRepository;
  calendars: IBusinessCalendarRepository;
  mappings: ISlaProjectMappingAdministrationRepository;
  ticketWorkspace: ISlaTicketAdministrationWorkspace;
  notifications: ISlaNotificationRepository;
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

  public constructor(
    private readonly repositories: ISharePointSlaAdministrationRepositories,
  ) {}

  public async load(): Promise<ISlaAdministrationSnapshot> {
    const [
      policies,
      warnings,
      calendars,
      mappings,
      ticketSla,
      notificationLogs,
    ] = await Promise.all([
      this.repositories.policies.getAll(),
      this.repositories.warnings.getAll(),
      this.repositories.calendars.getAll(),
      this.repositories.mappings.getAll(),
      this.repositories.ticketWorkspace.load(),
      this.repositories.notifications.getAll(),
    ]);
    return {
      policies,
      warnings,
      calendars,
      mappings,
      ticketSla,
      notificationLogs,
    };
  }

  public loadPolicies(): Promise<readonly ISlaPolicyAdministrationRecord[]> {
    return this.repositories.policies.getAll();
  }

  public publishPolicy(
    policy: ISlaPolicyAdministrationRecord,
  ): Promise<ISlaPolicyAdministrationRecord> {
    return this.repositories.policies.publish(policy);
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

  public saveMapping(
    mapping: ISlaProjectSlaMapping,
  ): Promise<ISlaProjectSlaMapping> {
    return this.repositories.mappings.save(mapping);
  }

  public getProjectOptions(): Promise<readonly ISlaProjectOption[]> {
    return this.repositories.mappings.getProjectOptions();
  }

  public saveTicketSla(
    aggregate: ITicketSlaAggregate,
  ): Promise<ITicketSlaAggregate> {
    return this.repositories.ticketWorkspace.save(aggregate);
  }

  public getRecalculationCatalog(): Promise<ISlaRecalculationCatalog> {
    return this.repositories.ticketWorkspace.getRecalculationCatalog();
  }

  public getNotificationRecipients(): Promise<ISlaRecipientContext> {
    return this.repositories.ticketWorkspace.getNotificationRecipients();
  }

  public async appendNotificationIfAbsent(
    record: ISlaNotificationOutboxRecord,
  ): Promise<ISlaNotificationOutboxRecord> {
    const result = await this.repositories.notifications.appendIfAbsent(record);
    return result.record;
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
}
