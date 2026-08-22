import type { TicketSeverity } from "@features/supportCore";
import type {
  INewSlaPolicyVersion,
  ISlaPolicy,
  ISlaPolicyCatalog,
  ISlaProjectSlaMapping,
  ISlaPolicyAdministrationRecord,
} from "@features/supportSla";
import type {
  ISlaPolicyAdministrationRepository,
  ISlaProjectMappingAdministrationRepository,
} from "@features/supportSla/integration/SharePointSlaAdministrationDataSource";
import { isSlaEffectiveAt } from "@features/supportSla/services/SlaEffectivePeriodPolicy";

const DEFAULT_WARNING_PERCENT = 30;
const DEFAULT_RISK_PERCENT = 50;

/** Read-only Ticket-facing projection of published SLA definitions. */
export default class SharePointSlaPolicyCatalog implements ISlaPolicyCatalog {
  public constructor(
    private readonly policies: ISlaPolicyAdministrationRepository,
    private readonly mappings: ISlaProjectMappingAdministrationRepository,
  ) {}

  public async getAll(): Promise<readonly ISlaPolicy[]> {
    const [definitions, mappings] = await Promise.all([
      this.policies.getAll(),
      this.mappings.getAll(),
    ]);
    return this.toTicketPolicies(definitions, mappings);
  }

  public async getById(id: number): Promise<ISlaPolicy | undefined> {
    return (await this.getAll()).find((policy) => policy.id === id);
  }

  public async findActiveByProjectAndSeverity(
    supportProjectId: number,
    severity: TicketSeverity,
  ): Promise<ISlaPolicy | undefined> {
    const asOf = new Date();
    const matches = (await this.getAll()).filter((policy) =>
      policy.isActive &&
      policy.supportProjectId === supportProjectId &&
      policy.severity === severity,
    ).filter((policy) =>
      isSlaEffectiveAt(policy.effectiveFrom || new Date(0).toISOString(), policy.effectiveTo, asOf),
    );
    if (matches.length > 1) throw new Error("Multiple effective SLA mappings match the same project and severity.");
    if (matches[0]) return matches[0];

    // MDM's project default is a fallback for the exact SeverityId only. It
    // must never become a wildcard SLA for other severities.
    if (!this.mappings.getProjectDefaultSlaDefinitionId) return undefined;
    const defaultId = await this.mappings.getProjectDefaultSlaDefinitionId(supportProjectId);
    if (!defaultId) return undefined;
    const defaultPolicy = await this.policies.getById(defaultId);
    if (!defaultPolicy || defaultPolicy.status !== "Published" || defaultPolicy.severity !== severity ||
      !isSlaEffectiveAt(defaultPolicy.effectiveFrom, defaultPolicy.effectiveTo, asOf)) return undefined;
    return {
      id: defaultPolicy.id,
      code: defaultPolicy.code,
      supportProjectId,
      severityId: defaultPolicy.severityId,
      severity,
      severityLevel: defaultPolicy.severity,
      calendarType: defaultPolicy.calendarType,
      businessCalendarId: defaultPolicy.businessCalendarId,
      responseMinutes: defaultPolicy.responseMinutes,
      onsiteMinutes: defaultPolicy.onsiteMinutes,
      workaroundMinutes: defaultPolicy.workaroundMinutes,
      resolutionMinutes: defaultPolicy.resolutionMinutes,
      warningPercent: DEFAULT_WARNING_PERCENT,
      riskPercent: DEFAULT_RISK_PERCENT,
      revisionLabel: defaultPolicy.revisionLabel,
      version: defaultPolicy.version,
      isActive: true,
      effectiveFrom: defaultPolicy.effectiveFrom,
      effectiveTo: defaultPolicy.effectiveTo,
    };
  }

  public publish(_policy: INewSlaPolicyVersion): Promise<ISlaPolicy> {
    throw new Error("Publish SLA through SLA administration, not the Ticket catalog.");
  }

  public retire(_id: number): Promise<ISlaPolicy> {
    throw new Error("Archive SLA through SLA administration, not the Ticket catalog.");
  }

  private toTicketPolicies(
    definitions: readonly ISlaPolicyAdministrationRecord[],
    mappings: readonly ISlaProjectSlaMapping[],
  ): readonly ISlaPolicy[] {
    return mappings.reduce<ISlaPolicy[]>((result, mapping) => {
      const definition = definitions.find((candidate) =>
        candidate.id === mapping.slaDefinitionId &&
        candidate.status === "Published",
      );
      if (!definition) return result;
      if (!mapping.severityId || mapping.severityId <= 0) {
        throw new Error(
          `SLA mapping #${mapping.id} has no valid SeverityId lookup.`,
        );
      }
      result.push({
        id: definition.id,
        code: definition.code,
        supportProjectId: mapping.projectId,
        severityId: mapping.severityId,
        severity: mapping.severity,
        severityLevel: mapping.severity,
        calendarType: definition.calendarType,
        businessCalendarId: definition.businessCalendarId,
        responseMinutes: definition.responseMinutes,
        onsiteMinutes: definition.onsiteMinutes,
        workaroundMinutes: definition.workaroundMinutes,
        resolutionMinutes: definition.resolutionMinutes,
        warningPercent: DEFAULT_WARNING_PERCENT,
        riskPercent: DEFAULT_RISK_PERCENT,
        revisionLabel: definition.revisionLabel,
        version: definition.version,
        isActive: true,
        effectiveFrom: mapping.effectiveFrom,
        effectiveTo: mapping.effectiveTo,
      });
      return result;
    }, []);
  }
}
