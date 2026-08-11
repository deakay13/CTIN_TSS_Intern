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

const DEFAULT_WARNING_PERCENT = 50;
const DEFAULT_RISK_PERCENT = 80;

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
    ).sort((left, right) =>
      (left.priority || Number.MAX_SAFE_INTEGER) - (right.priority || Number.MAX_SAFE_INTEGER) ||
      (right.effectiveFrom || "").localeCompare(left.effectiveFrom || "") ||
      right.version - left.version,
    );
    return matches[0];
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
        candidate.status === "Published" &&
        candidate.severity === mapping.severity,
      );
      if (!definition) return result;
      if (!definition.severityId || definition.severityId <= 0) {
        throw new Error(
          `Published SLA '${definition.code}' has no valid SeverityId lookup.`,
        );
      }
      result.push({
        id: definition.id,
        code: definition.code,
        supportProjectId: mapping.projectId,
        severityId: definition.severityId,
        severity: definition.severity,
        severityLevel: definition.severity,
        calendarType: definition.calendarType,
        businessCalendarId: definition.businessCalendarId,
        responseMinutes: definition.responseMinutes,
        onsiteMinutes: definition.onsiteMinutes,
        workaroundMinutes: definition.workaroundMinutes,
        resolutionMinutes: definition.resolutionMinutes,
        updateMinutes: definition.updateMinutes,
        warningPercent: DEFAULT_WARNING_PERCENT,
        riskPercent: DEFAULT_RISK_PERCENT,
        revisionLabel: definition.revisionLabel,
        version: definition.version,
        isActive: true,
        priority: mapping.priority,
        effectiveFrom: mapping.effectiveFrom,
        effectiveTo: mapping.effectiveTo,
      });
      return result;
    }, []);
  }
}
