import {
  InMemoryBusinessCalendarRepository,
  InMemorySlaNotificationRepository,
  SlaPolicyAdministrationService,
  SlaTicketIntegrationService,
  buildSlaCodeVersion,
  createSlaFeaturePersistence,
  normalizeSlaCode,
  SlaCodeVersionConflictError,
  type IBusinessCalendar,
  type ISlaAdministrationDataSource,
  type ISlaAdministrationSnapshot,
  type ISlaPolicyAdministrationRecord,
  type ISlaPublishCommand,
  type ISlaPolicyCatalog,
  type ISlaProjectSlaMapping,
  type ISlaRecalculationCatalog,
  type ISlaNotificationOutboxRecord,
  type ISlaRecipientContext,
  type ISlaWarningPolicyDefinition,
  type ITicketSlaAggregate,
} from "@features/supportSla";

const SEED_POLICY: ISlaPolicyAdministrationRecord = {
  id: 1,
  code: "SLA-CRIT",
  name: "Critical 24x7",
  severity: "Critical",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  resolutionMinutes: 480,
  effectiveFrom: "2026-01-01",
  priority: 10,
  isDefault: false,
  version: 1,
  status: "Published",
};

const SEED_WARNING: ISlaWarningPolicyDefinition = {
  id: 1,
  slaDefinitionId: 1,
  milestone: "Response",
  thresholdPercent: 50,
  action: "Warn",
  recipients: ["Assignee", "Team Lead"],
  isActive: true,
};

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
  holidays: [],
  isActive: true,
};

const SEED_MAPPING: ISlaProjectSlaMapping = {
  id: 1,
  projectId: 1,
  severity: "Critical",
  slaDefinitionId: 1,
  priority: 10,
  effectiveFrom: "2026-01-01",
  isDefault: false,
};

const RECALC_POLICY: ISlaPolicyAdministrationRecord = {
  ...SEED_POLICY,
  id: 2,
  name: "Critical 24x7 v2",
  responseMinutes: 20,
  resolutionMinutes: 360,
  effectiveFrom: "2026-07-01",
  version: 2,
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
    recipients: SEED_WARNING.recipients.slice(),
  }];
  private mappings: ISlaProjectSlaMapping[] = [{ ...SEED_MAPPING }];
  private nextPolicyId = 3;
  private nextWarningId = 2;
  private nextMappingId = 3;
  private readonly calendarRepository =
    new InMemoryBusinessCalendarRepository([SEED_CALENDAR]);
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
  private ticketPromise: Promise<ITicketSlaAggregate>;

  public constructor(
    private readonly legacyCatalog?: ISlaPolicyCatalog,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.ticketPromise = this.initializeTicket();
  }

  public async load(): Promise<ISlaAdministrationSnapshot> {
    const [ticketSla, calendars, notificationLogs] = await Promise.all([
      this.ticketPromise,
      this.calendarRepository.getAll(),
      this.notificationRepository.getAll(),
    ]);
    return {
      policies: this.policies.map((policy) => ({ ...policy })),
      warnings: this.warnings.map((warning) => ({
        ...warning,
        recipients: warning.recipients.slice(),
      })),
      calendars,
      mappings: this.mappings.map((mapping) => ({ ...mapping })),
      ticketSla,
      ticketSlas: [ticketSla],
      notificationLogs,
    };
  }

  public async loadPolicies(): Promise<readonly ISlaPolicyAdministrationRecord[]> {
    return this.policies.map((policy) => ({ ...policy }));
  }

  public async publishPolicy(
    policy: ISlaPolicyAdministrationRecord,
  ): Promise<ISlaPolicyAdministrationRecord> {
    const normalizedPolicy = {
      ...policy,
      code: normalizeSlaCode(policy.code),
    };
    const versionKey = buildSlaCodeVersion(
      normalizedPolicy.code,
      normalizedPolicy.version,
    );
    if (this.hasVersionKey(versionKey)) {
      throw new SlaCodeVersionConflictError(versionKey);
    }
    const predecessor = this.policies
      .filter((item) =>
        normalizeSlaCode(item.code) === normalizedPolicy.code &&
        item.status === "Published")
      .sort((left, right) => right.version - left.version)[0];
    let id = this.nextPolicyId++;
    if (this.legacyCatalog) {
      const published = await this.legacyCatalog.publish({
        supportProjectId: this.projectForPolicy(normalizedPolicy),
        severity: normalizedPolicy.severity,
        calendarType: normalizedPolicy.calendarType,
        businessCalendarId: normalizedPolicy.businessCalendarId,
        responseMinutes: normalizedPolicy.responseMinutes,
        onsiteMinutes: normalizedPolicy.onsiteMinutes,
        workaroundMinutes: normalizedPolicy.workaroundMinutes,
        resolutionMinutes: normalizedPolicy.resolutionMinutes,
        updateMinutes: normalizedPolicy.updateMinutes,
        warningPercent: 50,
        riskPercent: 80,
        version: normalizedPolicy.version,
        code: normalizedPolicy.code,
        isActive: true,
      }, predecessor?.id);
      id = published.id;
    }
    if (this.hasVersionKey(versionKey)) {
      throw new SlaCodeVersionConflictError(versionKey);
    }
    const saved = { ...normalizedPolicy, id };
    this.policies.push(saved);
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
          .sort((left, right) => right.version - left.version)
          .map((item) => ({ ...item }));
      },
      getLatestVersionByCode: async (code) => {
        const normalizedCode = normalizeSlaCode(code);
        const latest = this.policies
          .filter((item) => normalizeSlaCode(item.code) === normalizedCode)
          .sort((left, right) => right.version - left.version)[0];
        return latest ? { ...latest } : undefined;
      },
      existsByCode: async (code) => {
        const normalizedCode = normalizeSlaCode(code);
        return this.policies.some((item) =>
          normalizeSlaCode(item.code) === normalizedCode);
      },
      existsByVersionKey: async (key) => this.hasVersionKey(key),
      publish: (policy) => this.publishPolicy(policy),
      updateDraft: async (policy) => {
        const index = this.policies.findIndex((item) => item.id === policy.id);
        if (index < 0 || this.policies[index].status === "Archived") {
          throw new Error("Archived SLA không thể cập nhật.");
        }
        this.policies[index] = { ...policy };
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
  }

  public async saveWarning(
    warning: ISlaWarningPolicyDefinition,
  ): Promise<ISlaWarningPolicyDefinition> {
    const saved = {
      ...warning,
      id: warning.id > 0 ? warning.id : this.nextWarningId++,
      recipients: warning.recipients.slice(),
    };
    this.warnings = [
      ...this.warnings.filter((item) => item.id !== saved.id),
      saved,
    ];
    return { ...saved, recipients: saved.recipients.slice() };
  }

  public async saveCalendar(
    calendar: IBusinessCalendar,
  ): Promise<IBusinessCalendar> {
    return this.calendarRepository.save(calendar);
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

  public async getNotificationRecipients(): Promise<ISlaRecipientContext> {
    return {
      assignee: "agent@example.test",
      teamLead: "teamlead@example.test",
      l1: ["l1@example.test"],
      l2: ["l2@example.test"],
      l3: ["l3@example.test"],
      leadership: ["leadership@example.test"],
    };
  }

  public async appendNotificationIfAbsent(
    record: ISlaNotificationOutboxRecord,
  ): Promise<ISlaNotificationOutboxRecord> {
    const result = await this.notificationRepository.appendIfAbsent(record);
    return result.record;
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

  private hasVersionKey(versionKey: string): boolean {
    return this.policies.some((item) =>
      buildSlaCodeVersion(item.code, item.version) === versionKey);
  }
}
