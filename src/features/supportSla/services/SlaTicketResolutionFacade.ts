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
  getProjectDefaultPolicyId(projectId: number): Promise<number | undefined>;
  calendars: IBusinessCalendarRepository;
}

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
    const [policies, mappings, projectDefaultPolicyId] = await Promise.all([
      this.source.getPolicies(),
      this.source.getMappings(),
      this.source.getProjectDefaultPolicyId(input.projectId),
    ]);
    const effectiveDate = input.openedAt.toISOString().slice(0, 10);
    const isMappingEffective = (from: string, to?: string): boolean =>
      from <= effectiveDate && (!to || effectiveDate < to);
    const projectMappings = mappings.filter((mapping) =>
      mapping.projectId === input.projectId &&
      mapping.severityId === input.severityId &&
      isMappingEffective(mapping.effectiveFrom, mapping.effectiveTo),
    );
    const mappedPolicyIds = projectMappings
      .sort((left, right) => {
        if (typeof input.priority === "number") {
          const leftExact = left.priority === input.priority ? 0 : 1;
          const rightExact = right.priority === input.priority ? 0 : 1;
          if (leftExact !== rightExact) return leftExact - rightExact;
        }
        return left.priority - right.priority;
      })
      .map((mapping) => mapping.slaDefinitionId);
    const policy = policies.find((candidate) =>
      candidate.status === "Published" &&
      candidate.severityId === input.severityId &&
      isSlaEffectiveAt(
        candidate.effectiveFrom,
        candidate.effectiveTo,
        input.openedAt,
      ) &&
      mappedPolicyIds.indexOf(candidate.id) >= 0,
    ) || policies.find((candidate) =>
      candidate.status === "Published" &&
      candidate.severityId === input.severityId &&
      isSlaEffectiveAt(
        candidate.effectiveFrom,
        candidate.effectiveTo,
        input.openedAt,
      ) &&
      candidate.id === projectDefaultPolicyId,
    );
    const selectedMapping = policy
      ? projectMappings.find((mapping) => mapping.slaDefinitionId === policy.id)
      : undefined;
    const severity = policy?.severity as TicketSeverity | undefined;
    if (!severity) {
      throw new Error(
        `No Published SLA Definition maps Project #${input.projectId} and Severity #${input.severityId}, including the Project default SLA.`,
      );
    }
    if (selectedMapping && selectedMapping.severity !== severity) {
      throw new Error(
        `Project SLA mapping #${selectedMapping.id} SeverityId does not match SLA Definition #${policy.id} SeverityId.`,
      );
    }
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
      projectDefaultPolicyId,
      policies,
      mappings,
      businessCalendar,
      projectionCalendar: createSlaProjectionCalendar(businessCalendar),
    };
  }

}
