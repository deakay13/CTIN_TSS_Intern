import type { TicketSeverity } from "@features/supportCore";

import type { IBusinessCalendarRepository } from "../models/IBusinessCalendar";
import type {
  ISlaPolicyAdministrationRecord,
} from "../models/ISlaPolicyAdministration";
import type { ISlaProjectSlaMapping } from "../models/ISlaMapping";
import type { ISlaProjectServicePeriod } from "../models/ISlaProjectCatalog";
import type {
  ITicketSlaAggregate,
  IStartTicketSlaInput,
} from "../models/ITicketSlaLifecycle";
import { PROJECT_OPEN_ENDED_DATE_KEY } from "../policies/ProjectSlaMappingEffectivePeriodPolicy";
import SlaTicketIntegrationService from "./SlaTicketIntegrationService";
import createSlaProjectionCalendar from "./SlaProjectionCalendarFactory";
import { isSlaEffectiveAt } from "./SlaEffectivePeriodPolicy";

export interface IResolveAndStartTicketSlaInput {
  ticketId: number;
  ticketCode: string;
  projectId: number;
  severityId: number;
  priority?: number;
  ticketType?: string;
  openedAt: Date;
  actor: string;
}

export interface ISlaTicketResolutionSource {
  getPolicies(): Promise<readonly ISlaPolicyAdministrationRecord[]>;
  getMappings(): Promise<readonly ISlaProjectSlaMapping[]>;
  /** Optional MDM default SLA lookup used only as a lower-priority fallback. */
  getProjectDefaultSlaDefinitionId?(projectId: number): Promise<number | undefined>;
  /** Optional contract dates used to select the Out of scope policy. */
  getProjectServicePeriod?(projectId: number): Promise<ISlaProjectServicePeriod | undefined>;
  calendars: IBusinessCalendarRepository;
}

const DEFAULT_PROJECT_SLA_PRIORITY = Number.MAX_SAFE_INTEGER;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type SlaProjectServiceResolutionStatus = "Active" | "Expired";

export interface ISlaProjectServiceResolution {
  readonly status: SlaProjectServiceResolutionStatus;
  readonly policyId?: number;
  readonly policyCode?: string;
  readonly severityId?: number;
  readonly severity?: string;
  readonly message?: string;
}

const normalizePolicyIdentity = (value: string | undefined): string =>
  (value || "").toLowerCase().replace(/[^a-z0-9]/g, "");

const createSyntheticMapping = (
  projectId: number,
  policy: ISlaPolicyAdministrationRecord,
): ISlaProjectSlaMapping | undefined => {
  if (!policy.severityId || !policy.severity) return undefined;
  return {
    id: 0,
    projectId,
    severityId: policy.severityId,
    severity: policy.severity as TicketSeverity,
    slaDefinitionId: policy.id,
    priority: DEFAULT_PROJECT_SLA_PRIORITY,
    effectiveFrom: policy.effectiveFrom.slice(0, 10),
    effectiveTo: policy.effectiveTo?.slice(0, 10),
  };
};

/** Matches the configured SLA policy identity, not a Ticket severity label. */
export const isOutOfScopeSlaPolicy = (
  policy: Pick<ISlaPolicyAdministrationRecord, "code" | "name">,
): boolean => [policy.code, policy.name]
  .some((value) => /^(?:sla)?outofscope(?:sla|policy)?$/.test(normalizePolicyIdentity(value)));

/**
 * TKT-facing SLA boundary. Ticket supplies identifiers only; policy, mapping
 * and calendar resolution stays inside SLA.
 */
export default class SlaTicketResolutionFacade {
  public constructor(
    private readonly integration: SlaTicketIntegrationService,
    private readonly source: ISlaTicketResolutionSource,
  ) {}

  public async resolveAndStart(
    input: IResolveAndStartTicketSlaInput,
  ): Promise<ITicketSlaAggregate> {
    return this.integration.start(await this.prepare(input));
  }

  /** Resolves configuration without persisting a Ticket SLA row. */
  public async validateConfiguration(
    input: IResolveAndStartTicketSlaInput,
  ): Promise<IStartTicketSlaInput> {
    return this.prepare(input);
  }

  /** Resolves the contract status and fallback policy without starting an SLA. */
  public async resolveProjectServiceResolution(
    projectId: number,
    asOf: Date = new Date(),
  ): Promise<ISlaProjectServiceResolution> {
    const [policies, projectServicePeriod] = await Promise.all([
      this.source.getPolicies(),
      this.source.getProjectServicePeriod
        ? this.source.getProjectServicePeriod(projectId)
        : Promise.resolve(undefined),
    ]);
    return (await this.resolveProjectServiceResolutionForPolicies(
      projectId,
      projectServicePeriod,
      policies,
      asOf,
    )).resolution;
  }

  private async prepare(
    input: IResolveAndStartTicketSlaInput,
  ): Promise<IStartTicketSlaInput> {
    const [policies, mappings, projectServicePeriod] = await Promise.all([
      this.source.getPolicies(),
      this.source.getMappings(),
      this.source.getProjectServicePeriod
        ? this.source.getProjectServicePeriod(input.projectId)
        : Promise.resolve(undefined),
    ]);
    const projectServiceResolution = await this.resolveProjectServiceResolutionForPolicies(
      input.projectId,
      projectServicePeriod,
      policies,
      input.openedAt,
    );
    const effectiveDate = input.openedAt.toISOString().slice(0, 10);
    const isMappingEffective = (from: string, to?: string): boolean =>
      from <= effectiveDate && (!to || effectiveDate < to);
    let selected: {
      mapping: ISlaProjectSlaMapping;
      policy: ISlaPolicyAdministrationRecord;
    } | undefined;
    let resolvedMapping: ISlaProjectSlaMapping | undefined;
    let policy: ISlaPolicyAdministrationRecord | undefined;
    let isOutOfScopeFallback = false;

    if (projectServiceResolution.resolution.status === "Expired") {
      const outOfScopePolicy = projectServiceResolution.policy;
      const outOfScopeMapping = outOfScopePolicy
        ? createSyntheticMapping(input.projectId, outOfScopePolicy)
        : undefined;
      if (!outOfScopePolicy || !outOfScopeMapping) {
        throw new Error(
          projectServiceResolution.resolution.message ||
          `Project #${input.projectId} has expired and no valid Published Out of scope SLA is configured.`,
        );
      }
      policy = outOfScopePolicy;
      resolvedMapping = outOfScopeMapping;
      isOutOfScopeFallback = true;
      selected = { mapping: resolvedMapping, policy: outOfScopePolicy };
    } else {
      const projectMappings = mappings.filter((mapping) =>
        mapping.projectId === input.projectId &&
        mapping.severityId === input.severityId,
      );
      const effectiveProjectMappings = projectMappings.filter((mapping) =>
        isMappingEffective(mapping.effectiveFrom, mapping.effectiveTo));
      const effectiveCandidates = effectiveProjectMappings.map((mapping) => ({
        mapping,
        policy: policies.find((candidate) =>
          candidate.id === mapping.slaDefinitionId &&
          candidate.status === "Published" &&
          isSlaEffectiveAt(candidate.effectiveFrom, candidate.effectiveTo, input.openedAt)),
      })).filter((candidate): candidate is {
        mapping: ISlaProjectSlaMapping;
        policy: ISlaPolicyAdministrationRecord;
      } => !!candidate.policy);
      effectiveCandidates.sort((left, right) => left.mapping.priority - right.mapping.priority);
      if (effectiveCandidates.length > 1 &&
        effectiveCandidates[0].mapping.priority === effectiveCandidates[1].mapping.priority) {
        throw new Error(
          `Multiple Published SLA Definitions have the same highest Priority for Project #${input.projectId} and Severity #${input.severityId}.`,
        );
      }
      selected = effectiveCandidates[0];
      resolvedMapping = selected?.mapping;
      policy = selected?.policy;

      if (!selected && projectMappings.length === 0 && this.source.getProjectDefaultSlaDefinitionId) {
        // MDM's TSS_Projects.SlaDefinitionId is a default definition, not a
        // wildcard for every severity. It is valid only when the definition is
        // Published, effective, and points to the same SeverityId as the Ticket.
        const defaultDefinitionId = await this.source.getProjectDefaultSlaDefinitionId(input.projectId);
        const defaultPolicy = defaultDefinitionId
          ? policies.find((candidate) =>
            candidate.id === defaultDefinitionId &&
            candidate.status === "Published" &&
            candidate.severityId === input.severityId &&
            isSlaEffectiveAt(candidate.effectiveFrom, candidate.effectiveTo, input.openedAt),
          )
          : undefined;
        if (defaultPolicy && defaultPolicy.severity) {
          policy = defaultPolicy;
          resolvedMapping = {
            id: 0,
            projectId: input.projectId,
            severityId: input.severityId,
            severity: defaultPolicy.severity as TicketSeverity,
            slaDefinitionId: defaultPolicy.id,
            // Explicit mappings always win because this synthetic fallback is
            // assigned the lowest precedence (highest numeric Priority).
            priority: DEFAULT_PROJECT_SLA_PRIORITY,
            effectiveFrom: defaultPolicy.effectiveFrom.slice(0, 10),
            effectiveTo: defaultPolicy.effectiveTo?.slice(0, 10),
          };
          selected = { mapping: resolvedMapping, policy: defaultPolicy };
        }
      }

      const expiredProjectMapping = projectMappings.length > 0 && effectiveProjectMappings.length === 0;
      if (!selected && (expiredProjectMapping || projectMappings.length === 0)) {
        const outOfScopePolicy = this.findEffectiveOutOfScopePolicy(policies, input.openedAt);
        const outOfScopeMapping = outOfScopePolicy
          ? createSyntheticMapping(input.projectId, outOfScopePolicy)
          : undefined;
        if (outOfScopePolicy && outOfScopeMapping) {
          policy = outOfScopePolicy;
          resolvedMapping = outOfScopeMapping;
          selected = { mapping: resolvedMapping, policy: outOfScopePolicy };
          isOutOfScopeFallback = true;
        }
      }
    }

    if (!selected || !policy || !resolvedMapping) {
      throw new Error(
        `No Published SLA Definition maps Project #${input.projectId} and Severity #${input.severityId}.`,
      );
    }
    const severity = resolvedMapping.severity as TicketSeverity;
    const resolvedMappings = resolvedMapping.id === 0
      ? isOutOfScopeFallback
        // TicketSlaLifecycleService resolves the policy again from mappings.
        // An Out-of-scope fallback must not let any persisted Project mapping
        // win over the synthetic fallback during that second resolution.
        ? [
          ...mappings.filter((mapping) => mapping.projectId !== input.projectId),
          resolvedMapping,
        ]
        : [...mappings, resolvedMapping]
      : mappings;
    const businessCalendar = policy.businessCalendarId
      ? await this.source.calendars.getById(policy.businessCalendarId)
      : undefined;
    return {
      ticketId: input.ticketId,
      ticketCode: input.ticketCode,
      projectId: input.projectId,
      severity,
      openedAt: input.openedAt,
      actor: input.actor,
      priority: input.priority,
      ticketType: input.ticketType,
      policies,
      mappings: resolvedMappings,
      businessCalendar,
      projectionCalendar: createSlaProjectionCalendar(businessCalendar),
    };
  }

  private async resolveProjectServiceResolutionForPolicies(
    projectId: number,
    projectServicePeriod: ISlaProjectServicePeriod | undefined,
    policies: readonly ISlaPolicyAdministrationRecord[],
    asOf: Date,
  ): Promise<{
    resolution: ISlaProjectServiceResolution;
    policy?: ISlaPolicyAdministrationRecord;
  }> {
    const serviceEndDate = projectServicePeriod?.serviceEndDate?.trim().slice(0, 10);
    if (!serviceEndDate || !DATE_KEY_PATTERN.test(serviceEndDate) || serviceEndDate === PROJECT_OPEN_ENDED_DATE_KEY) {
      return { resolution: { status: "Active" } };
    }

    // If UTC is still before the contract end date, no supported timezone can
    // already be after that date. Avoid loading the fallback calendar for the
    // common active-project path.
    if (this.dateKeyInTimeZone(asOf, "UTC") < serviceEndDate) {
      return { resolution: { status: "Active" } };
    }

    const outOfScopePolicy = this.findEffectiveOutOfScopePolicy(policies, asOf);
    const timeZone = outOfScopePolicy
      ? await this.resolvePolicyTimeZone(outOfScopePolicy)
      : "UTC";
    const currentDate = this.dateKeyInTimeZone(asOf, timeZone);
    if (currentDate <= serviceEndDate) {
      return { resolution: { status: "Active" } };
    }

    if (!outOfScopePolicy) {
      return {
        resolution: {
          status: "Expired",
          message: `Project #${projectId} has expired and no Published Out of scope SLA is configured.`,
        },
      };
    }

    const resolution: ISlaProjectServiceResolution = {
      status: "Expired",
      policyId: outOfScopePolicy.id,
      policyCode: outOfScopePolicy.code,
      severityId: outOfScopePolicy.severityId,
      severity: outOfScopePolicy.severity,
      message: !outOfScopePolicy.severityId || !outOfScopePolicy.severity
        ? `Published Out of scope SLA #${outOfScopePolicy.id} has no Severity configured.`
        : undefined,
    };
    return { resolution, policy: outOfScopePolicy };
  }

  private findEffectiveOutOfScopePolicy(
    policies: readonly ISlaPolicyAdministrationRecord[],
    asOf: Date,
  ): ISlaPolicyAdministrationRecord | undefined {
    return policies
      .filter((candidate) =>
        candidate.status === "Published" &&
        isOutOfScopeSlaPolicy(candidate) &&
        isSlaEffectiveAt(candidate.effectiveFrom, candidate.effectiveTo, asOf),
      )
      .sort((left, right) =>
        right.effectiveFrom.localeCompare(left.effectiveFrom) || right.id - left.id)[0];
  }

  private async resolvePolicyTimeZone(
    policy: ISlaPolicyAdministrationRecord,
  ): Promise<string> {
    if (!policy.businessCalendarId) {
      if (policy.calendarType === "AlwaysOn") return "UTC";
      throw new Error(`Out of scope SLA policy #${policy.id} has no business calendar.`);
    }
    const calendar = await this.source.calendars.getById(policy.businessCalendarId);
    const timeZone = calendar?.timeZone?.trim();
    if (!timeZone) {
      throw new Error(`Business calendar #${policy.businessCalendarId} has no timezone.`);
    }
    try {
      new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date(0));
    } catch {
      throw new Error(`Business calendar #${policy.businessCalendarId} has an invalid timezone.`);
    }
    return timeZone;
  }

  private dateKeyInTimeZone(value: Date, timeZone: string): string {
    if (Number.isNaN(value.getTime())) throw new Error("Ticket openedAt is invalid.");
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(value);
    const part = (type: "year" | "month" | "day"): string =>
      parts.find((item) => item.type === type)?.value || "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  }

}
