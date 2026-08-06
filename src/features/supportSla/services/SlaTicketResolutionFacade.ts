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
    const [policies, mappings] = await Promise.all([
      this.source.getPolicies(),
      this.source.getMappings(),
    ]);
    const mappedPolicyIds = mappings
      .filter((mapping) => mapping.projectId === input.projectId)
      .sort((left, right) => {
        if (typeof input.priority === "number") {
          const leftExact = left.priority === input.priority ? 0 : 1;
          const rightExact = right.priority === input.priority ? 0 : 1;
          if (leftExact !== rightExact) return leftExact - rightExact;
        }
        return left.priority - right.priority;
      })
      .map((mapping) => mapping.slaDefinitionId);
    const policy = policies.find((candidate) => candidate.severityId === input.severityId &&
      mappedPolicyIds.indexOf(candidate.id) >= 0) ||
      policies.find((candidate) => candidate.severityId === input.severityId);
    const severity = policy?.severity as TicketSeverity | undefined;
    if (!severity) {
      return this.notConfiguredInput(input, policies, mappings);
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
      policies,
      mappings,
      businessCalendar,
      projectionCalendar: createSlaProjectionCalendar(businessCalendar),
    };
  }

  private notConfiguredInput(
    input: IResolveAndStartTicketSlaInput,
    policies: readonly ISlaPolicyAdministrationRecord[],
    mappings: readonly ISlaProjectSlaMapping[],
  ): IStartTicketSlaInput {
    return {
      ticketId: input.ticketId,
      ticketCode: input.ticketCode,
      projectId: input.projectId,
      severity: "Medium",
      openedAt: input.openedAt,
      actor: input.actor,
      priority: input.priority,
      ticketType: input.ticketType,
      policies,
      mappings,
    };
  }
}
