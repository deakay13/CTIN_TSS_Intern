import type { TicketSeverity } from "@features/supportCore";

import type { IBusinessCalendarRepository } from "../models/IBusinessCalendar";
import type {
  ISlaPolicyAdministrationRecord,
} from "../models/ISlaPolicyAdministration";
import type { ISlaProjectSlaMapping } from "../models/ISlaMapping";
import type {
  ITicketSlaAggregate,
  IStartTicketSlaInput,
} from "../models/ITicketSlaLifecycle";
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
  calendars: IBusinessCalendarRepository;
}

const DEFAULT_PROJECT_SLA_PRIORITY = Number.MAX_SAFE_INTEGER;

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

  private async prepare(
    input: IResolveAndStartTicketSlaInput,
  ): Promise<IStartTicketSlaInput> {
    const [policies, mappings] = await Promise.all([
      this.source.getPolicies(),
      this.source.getMappings(),
    ]);
    const effectiveDate = input.openedAt.toISOString().slice(0, 10);
    const isMappingEffective = (from: string, to?: string): boolean =>
      from <= effectiveDate && (!to || effectiveDate < to);
    const projectMappings = mappings.filter((mapping) =>
      mapping.projectId === input.projectId &&
      mapping.severityId === input.severityId &&
      isMappingEffective(mapping.effectiveFrom, mapping.effectiveTo),
    );
    const effectiveCandidates = projectMappings.map((mapping) => ({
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
    let selected = effectiveCandidates[0];
    let resolvedMapping: ISlaProjectSlaMapping | undefined = selected?.mapping;
    let policy: ISlaPolicyAdministrationRecord | undefined = selected?.policy;

    if (!selected && this.source.getProjectDefaultSlaDefinitionId) {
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

    if (!selected || !policy || !resolvedMapping) {
      throw new Error(
        `No Published SLA Definition maps Project #${input.projectId} and Severity #${input.severityId}.`,
      );
    }
    const severity = resolvedMapping.severity as TicketSeverity;
    const resolvedMappings = resolvedMapping.id === 0
      ? [...mappings, resolvedMapping]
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

}
