import {
  InMemoryBusinessCalendarRepository,
  InMemoryCalendarExceptionRepository,
  InMemorySlaNotificationRepository,
  ProjectSlaMappingSynchronizationService,
  SlaPolicyAdministrationService,
  SlaTicketIntegrationService,
  createSlaFeaturePersistence,
  normalizeSlaCode,
  SlaCodeAlreadyExistsError,
  type IBusinessCalendar,
  type ICalendarException,
  type ISlaAdministrationDataSource,
  type ISlaAdministrationSnapshot,
  type ISlaPolicyAdministrationRecord,
  type ISlaPublishCommand,
  type ISlaPolicyCatalog,
  type ISlaProjectSlaMapping,
  type ISlaProjectOption,
  type ISlaProjectMappingSynchronizationResult,
  type ISlaRecalculationCatalog,
  type ISlaNotificationOutboxRecord,
  type ISlaRecipientContext,
  type ISlaWarningPolicyDefinition,
  type SlaWarningRecipientTarget,
  type ITicketSlaAggregate,
} from "@features/supportSla";
import type {
  IAuditFieldChange,
  IAuditVersionViewModel,
} from "@core/audit/models/IAuditVersion";

const SEED_POLICY: ISlaPolicyAdministrationRecord = {
  id: 1,
  code: "SLA-CRIT",
  name: "Critical 24x7",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  resolutionMinutes: 480,
  effectiveFrom: "2026-01-01T00:00:00.000Z",
  revisionLabel: "1.0",
  version: 1,
  etag: '"1"',
  status: "Published",
};

const SEED_WARNING: ISlaWarningPolicyDefinition = {
  id: 1,
  slaDefinitionId: 1,
  milestone: "Response",
  thresholdMinutes: 10,
  action: "Warn",
  recipientTargets: ["Assignee", "TeamLead"],
  notificationChannels: ["Email"],
  isActive: true,
  warningKey: "1:Response:10:Warn",
};

const SEED_CALENDAR_EXCEPTIONS: readonly ICalendarException[] = [
  {
    id: 1,
    code: "VN-2026-04-30",
    name: "Ngày Giải phóng miền Nam",
    dayType: "Holiday",
    date: "2026-04-30",
    endDate: "2026-04-30",
    status: "Published",
  },
  {
    id: 2,
    code: "VN-2026-05-02-WORK",
    name: "Làm bù ngày nghỉ lễ",
    dayType: "SpecialWorkday",
    date: "2026-05-02",
    endDate: "2026-05-02",
    status: "Published",
  },
];

const SEED_CALENDAR: IBusinessCalendar = {
  id: 1,
  code: "VN-BUSINESS",
  name: "Giờ hành chính Việt Nam",
  timeZone: "Asia/Ho_Chi_Minh",
  workingPeriods: [{
    weekday: "Monday",
    startMinuteOfDay: 480,
    endMinuteOfDay: 1020,
  }],
  holidays: [{ date: "2026-04-30", name: "Ngày Giải phóng miền Nam" }],
  specialWorkdays: [{ date: "2026-05-02", name: "Làm bù ngày nghỉ lễ" }],
  exceptions: SEED_CALENDAR_EXCEPTIONS,
  status: "Published",
  isActive: true,
};

const SEED_MAPPING: ISlaProjectSlaMapping = {
  id: 1,
  projectId: 1,
  severity: "Critical",
  slaDefinitionId: 1,
  priority: 10,
  effectiveFrom: "2026-01-01",
};

const SEED_PROJECT: ISlaProjectOption = {
  id: 1,
  code: "1",
  name: "Project 1",
  customerId: 1,
  customerCode: "CUS-01",
  customerName: "Khách hàng 01",
  serviceStartDate: "2026-01-01",
  serviceEndDate: "2026-12-31",
};

const RECALC_POLICY: ISlaPolicyAdministrationRecord = {
  ...SEED_POLICY,
  id: 2,
  name: "Critical 24x7 v2",
  responseMinutes: 20,
  resolutionMinutes: 360,
  effectiveFrom: "2026-07-01T00:00:00.000Z",
  revisionLabel: "2.0",
  version: 2,
  etag: '"2"',
};

const RECALC_MAPPING: ISlaProjectSlaMapping = {
  ...SEED_MAPPING,
  id: 2,
  slaDefinitionId: 2,
  effectiveFrom: "2026-07-01",
};

/**
 * Mock adapter for the same contract a SharePoint-backed adapter will
 * implement. No mock seed is exposed to Page/ViewModel/domain services.
 */
export default class MockSlaAdministrationDataSource
implements ISlaAdministrationDataSource {
  private policies: ISlaPolicyAdministrationRecord[] = [{ ...SEED_POLICY }];
  private warnings: ISlaWarningPolicyDefinition[] = [{
    ...SEED_WARNING,
    recipientTargets: SEED_WARNING.recipientTargets.slice(),
    notificationChannels: SEED_WARNING.notificationChannels.slice(),
  }];
  private mappings: ISlaProjectSlaMapping[] = [{ ...SEED_MAPPING }];
  private projects: ISlaProjectOption[] = [{ ...SEED_PROJECT }];
  private nextPolicyId = 3;
  private nextWarningId = 2;
  private nextMappingId = 3;
  private readonly calendarRepository =
    new InMemoryBusinessCalendarRepository([SEED_CALENDAR]);
  private readonly calendarExceptionRepository =
    new InMemoryCalendarExceptionRepository(SEED_CALENDAR_EXCEPTIONS);
  private readonly notificationRepository =
    new InMemorySlaNotificationRepository();
  private readonly persistence = createSlaFeaturePersistence({
    dataSource: "Standalone",
  });
  private readonly ticketIntegration = new SlaTicketIntegrationService(
    this.persistence.ticketSlas,
    this.persistence.ticketSlaEvents,
  );
  private readonly policyService = new SlaPolicyAdministrationService();
  private readonly mappingSynchronizationService =
    new ProjectSlaMappingSynchronizationService();
  private readonly policyHistories = new Map<
    number,
    IAuditVersionViewModel[]
  >([[SEED_POLICY.id, [toAuditVersion(SEED_POLICY)]]]);
  private ticketPromise: Promise<ITicketSlaAggregate>;

  public constructor(
    private readonly legacyCatalog?: ISlaPolicyCatalog,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.ticketPromise = this.initializeTicket();
  }

  public async load(): Promise<ISlaAdministrationSnapshot> {
    const [ticketSla, calendars, calendarExceptions, notificationLogs] = await Promise.all([
      this.ticketPromise,
      this.calendarRepository.getAll(),
      this.calendarExceptionRepository.getAll(),
      this.notificationRepository.getAll(),
    ]);
    return {
      policies: this.policies.map((policy) => ({ ...policy })),
      warnings: this.warnings.map((warning) => ({
        ...warning,
        recipientTargets: warning.recipientTargets.slice(),
        notificationChannels: warning.notificationChannels.slice(),
      })),
      calendars,
      calendarExceptions,
      mappings: this.mappings.map((mapping) => ({ ...mapping })),
      ticketSla,
      ticketSlas: [ticketSla],
      notificationLogs,
    };
  }

  public async loadPolicies(): Promise<readonly ISlaPolicyAdministrationRecord[]> {
    return this.policies.map((policy) => ({ ...policy }));
  }

  public async loadPolicyHistory(
    policyId: number,
  ): Promise<readonly IAuditVersionViewModel[]> {
    return (this.policyHistories.get(policyId) || []).map((version) => ({
      ...version,
      fields: { ...version.fields },
      changes: version.changes.map((change) => ({ ...change })),
    }));
  }

  public async publishPolicy(
    policy: ISlaPolicyAdministrationRecord,
  ): Promise<ISlaPolicyAdministrationRecord> {
    const normalizedPolicy = {
      ...policy,
      code: normalizeSlaCode(policy.code),
      revisionLabel: "1.0",
      version: 1,
    };
    if (this.policies.some((item) =>
      normalizeSlaCode(item.code) === normalizedPolicy.code)) {
      throw new SlaCodeAlreadyExistsError(normalizedPolicy.code);
    }
    let id = this.nextPolicyId++;
    if (this.legacyCatalog) {
      const published = await this.legacyCatalog.publish({
        supportProjectId: this.projectForPolicy(normalizedPolicy),
        severity: "Medium",
        calendarType: normalizedPolicy.calendarType,
        businessCalendarId: normalizedPolicy.businessCalendarId,
        responseMinutes: normalizedPolicy.responseMinutes,
        onsiteMinutes: normalizedPolicy.onsiteMinutes,
        workaroundMinutes: normalizedPolicy.workaroundMinutes,
        resolutionMinutes: normalizedPolicy.resolutionMinutes,
        warningPercent: 30,
        riskPercent: 50,
        version: normalizedPolicy.version,
        code: normalizedPolicy.code,
        isActive: true,
      });
      id = published.id;
    }
    const saved = {
      ...normalizedPolicy,
      id,
      etag: `"${normalizedPolicy.revisionLabel}"`,
    };
    this.policies.push(saved);
    this.policyHistories.set(id, [toAuditVersion(saved)]);
    return { ...saved };
  }

  public publishPolicyCommand(
    command: ISlaPublishCommand,
  ): Promise<ISlaPolicyAdministrationRecord> {
    return this.policyService.execute(command, {
      getAll: async () => this.policies.map((item) => ({ ...item })),
      getById: async (id) => {
        const found = this.policies.find((item) => item.id === id);
        return found ? { ...found } : undefined;
      },
      getVersionsByCode: async (code) => {
        const normalizedCode = normalizeSlaCode(code);
        return this.policies
          .filter((item) => normalizeSlaCode(item.code) === normalizedCode)
          .sort((left, right) =>
            right.effectiveFrom.localeCompare(left.effectiveFrom))
          .map((item) => ({ ...item }));
      },
      existsByCode: async (code) => {
        const normalizedCode = normalizeSlaCode(code);
        return this.policies.some((item) =>
          normalizeSlaCode(item.code) === normalizedCode);
      },
      publish: (policy) => this.publishPolicy(policy),
      updateDraft: async (policy) => {
        const index = this.policies.findIndex((item) => item.id === policy.id);
        if (index < 0 || this.policies[index].status === "Archived") {
          throw new Error("Archived SLA không thể cập nhật.");
        }
        if (policy.etag && policy.etag !== this.policies[index].etag) {
          throw new Error(
            "SLA đã được người khác cập nhật. Hãy tải lại dữ liệu trước khi lưu.",
          );
        }
        const revisionLabel = nextRevisionLabel(
          this.policies[index].revisionLabel,
        );
        this.policies[index] = {
          ...policy,
          revisionLabel,
          version: Number.parseInt(revisionLabel, 10),
          etag: `"${revisionLabel}"`,
        };
        this.appendPolicyHistory(this.policies[index]);
        return { ...this.policies[index] };
      },
      archive: (id) => this.archivePolicy(id),
    });
  }

  public async archivePolicy(id: number): Promise<void> {
    const policy = this.policies.find((item) => item.id === id);
    if (!policy) throw new Error(`SLA policy #${id} was not found.`);
    if (this.legacyCatalog) await this.legacyCatalog.retire(id);
    policy.status = "Archived";
    policy.revisionLabel = nextRevisionLabel(policy.revisionLabel);
    policy.version = Number.parseInt(policy.revisionLabel, 10);
    policy.etag = `"${policy.revisionLabel}"`;
    this.appendPolicyHistory(policy);
  }

  public async saveWarning(
    warning: ISlaWarningPolicyDefinition,
  ): Promise<ISlaWarningPolicyDefinition> {
    const saved = {
      ...warning,
      id: warning.id > 0 ? warning.id : this.nextWarningId++,
      recipientTargets: warning.recipientTargets.slice(),
      notificationChannels: warning.notificationChannels.slice(),
    };
    this.warnings = [
      ...this.warnings.filter((item) => item.id !== saved.id),
      saved,
    ];
    return {
      ...saved,
      recipientTargets: saved.recipientTargets.slice(),
      notificationChannels: saved.notificationChannels.slice(),
    };
  }

  public async saveCalendar(
    calendar: IBusinessCalendar,
  ): Promise<IBusinessCalendar> {
    return this.calendarRepository.save(calendar);
  }

  public async saveCalendarException(
    exception: ICalendarException,
  ): Promise<ICalendarException> {
    return this.calendarExceptionRepository.save(exception);
  }

  public async saveMapping(
    mapping: ISlaProjectSlaMapping,
  ): Promise<ISlaProjectSlaMapping> {
    const saved = {
      ...mapping,
      id: mapping.id > 0 ? mapping.id : this.nextMappingId++,
    };
    this.mappings = [
      ...this.mappings.filter((item) => item.id !== saved.id),
      saved,
    ];
    return { ...saved };
  }

  public async getProjectOptions(): Promise<readonly ISlaProjectOption[]> {
    return this.projects.map((project) => ({ ...project }));
  }

  public async synchronizeProjectMappings(
    mappingIds: readonly number[],
  ): Promise<ISlaProjectMappingSynchronizationResult> {
    const requestedIds = new Set(mappingIds);
    const selected = this.mappings.filter((mapping) => requestedIds.has(mapping.id));
    const result = await this.mappingSynchronizationService.synchronize({
      mappings: selected,
      projects: this.projects,
      policies: this.policies,
      calendars: await this.calendarRepository.getAll(),
      asOf: this.now(),
    });
    return result;
  }

  public async saveTicketSla(
    aggregate: ITicketSlaAggregate,
  ): Promise<ITicketSlaAggregate> {
    this.ticketPromise = this.ticketIntegration.persistAggregate(aggregate);
    return this.ticketPromise;
  }

  public async getRecalculationCatalog(): Promise<ISlaRecalculationCatalog> {
    return {
      policies: [{ ...RECALC_POLICY }],
      mappings: [{ ...RECALC_MAPPING }],
    };
  }

  public async getNotificationRecipients(
    _ticketId: number,
    targets: readonly SlaWarningRecipientTarget[],
  ): Promise<ISlaRecipientContext> {
    return {
      targets: targets.reduce<Partial<Record<SlaWarningRecipientTarget, readonly string[]>>>((result, target) => {
        result[target] = target === "Assignee"
          ? ["agent@example.test"]
          : target === "TeamLead"
            ? ["teamlead@example.test"]
            : target === "TicketCreator"
              ? ["creator@example.test"]
              : ["leadership@example.test"];
        return result;
      }, {}),
    };
  }

  public async appendNotificationIfAbsent(
    record: ISlaNotificationOutboxRecord,
  ): Promise<{ record: ISlaNotificationOutboxRecord; created: boolean }> {
    return this.notificationRepository.appendIfAbsent(record);
  }

  public async dispatchNotificationsByIds(
    _ids: readonly number[],
    _asOf: Date,
  ): Promise<import("@features/supportSla").ISlaNotificationDispatchResult> {
    return { attempted: 0, sent: 0, failed: 0, deadLettered: 0 };
  }

  public async saveNotification(
    record: ISlaNotificationOutboxRecord,
  ): Promise<ISlaNotificationOutboxRecord> {
    return this.notificationRepository.save(record);
  }

  public async getNotificationLogs():
  Promise<readonly ISlaNotificationOutboxRecord[]> {
    return this.notificationRepository.getAll();
  }

  private async initializeTicket(): Promise<ITicketSlaAggregate> {
    return this.ticketIntegration.start({
      ticketId: 1001,
      ticketCode: "TSS-202607-1001",
      projectId: 1,
      severity: "Critical",
      openedAt: this.now(),
      actor: "System",
      policies: [SEED_POLICY],
      mappings: [SEED_MAPPING],
    });
  }

  private projectForPolicy(
    policy: ISlaPolicyAdministrationRecord,
  ): number {
    return this.mappings.find((mapping) =>
      mapping.slaDefinitionId === policy.id)?.projectId || 1;
  }

  private appendPolicyHistory(
    policy: ISlaPolicyAdministrationRecord,
  ): void {
    const versions = this.policyHistories.get(policy.id) || [];
    const previous = versions[0];
    this.policyHistories.set(policy.id, [
      toAuditVersion(policy, previous),
      ...versions,
    ]);
  }
}

const nextRevisionLabel = (current: string): string => {
  const major = Number.parseInt(current.split(".")[0], 10);
  return `${Number.isInteger(major) && major > 0 ? major + 1 : 1}.0`;
};

const toAuditVersion = (
  policy: ISlaPolicyAdministrationRecord,
  previous?: IAuditVersionViewModel,
): IAuditVersionViewModel => {
  const fields: Record<string, string | null> = {
    SlaCode: policy.code,
    CalendarId: policy.businessCalendarId
      ? String(policy.businessCalendarId)
      : null,
    Description: policy.description || null,
    ResponseMinutes: String(policy.responseMinutes),
    OnsiteHours: policy.onsiteMinutes === undefined
      ? null
      : String(policy.onsiteMinutes / 60),
    WorkaroundHours: policy.workaroundMinutes === undefined
      ? null
      : String(policy.workaroundMinutes / 60),
    ResolutionDays: policy.resolutionMinutes === undefined
      ? null
      : String(policy.resolutionMinutes / 480),
    EffectiveFrom: policy.effectiveFrom,
    EffectiveTo: policy.effectiveTo || null,
    Status: policy.status,
  };
  const changes: IAuditFieldChange[] = Object.keys(fields)
    .filter((fieldName) =>
      (previous?.fields[fieldName] || null) !== fields[fieldName])
    .map((fieldName) => ({
      fieldName,
      fieldLabel: fieldName,
      oldValue: previous?.fields[fieldName] || null,
      newValue: fields[fieldName],
    }));
  return {
    versionLabel: policy.revisionLabel,
    created: new Date(),
    createdByName: "Mock SLA Admin",
    createdByEmail: "sla-admin@example.test",
    fields,
    changes,
  };
};
