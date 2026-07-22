import type { ISlaPolicyCatalog } from "@features/supportSla";
import type { ISupportCatalogManagement } from "@features/supportCatalog";
import TicketSlaProjectionService from "@features/supportSla/services/TicketSlaProjectionService";
import type { ITicketCommands } from "@features/tickets/models/ITicketCommands";
import TicketCatalogValidationService from "@features/tickets/services/TicketCatalogValidationService";
import TicketWorkflowService from "@features/tickets/services/TicketWorkflowService";

import MockTicketDataSource from "./MockTicketDataSource";
import MockSlaCalendarProvider from "./MockSlaCalendarProvider";

export default class MockTicketCommands implements ITicketCommands {
  private readonly workflow: TicketWorkflowService;
  private readonly catalogValidation: TicketCatalogValidationService;

  public constructor(
    private readonly tickets: MockTicketDataSource,
    private readonly policies: ISlaPolicyCatalog,
    private readonly calendars: MockSlaCalendarProvider,
    catalog: ISupportCatalogManagement,
  ) {
    this.workflow = new TicketWorkflowService(tickets, tickets, new TicketSlaProjectionService());
    this.catalogValidation = new TicketCatalogValidationService(catalog);
  }

  public async triage(input: Parameters<ITicketCommands["triage"]>[0]): Promise<void> {
    await this.catalogValidation.validateTriageContext(input);
    const policy = await this.policies.getById((await this.getPolicyId(input.ticketId)) || 0);
    const selectedPolicy = policy || await this.policies.findActiveByProjectAndSeverity(input.supportProjectId, input.severity);
    if (!selectedPolicy) throw new Error("No active SLA policy matches the ticket classification.");
    await this.workflow.triage({
      ...input,
      slaPolicyId: selectedPolicy.id,
      slaPolicy: selectedPolicy,
      slaCalendar: this.calendars.getForPolicy(selectedPolicy),
    });
  }

  public async assign(input: Parameters<ITicketCommands["assign"]>[0]): Promise<void> { await this.workflow.assign(input); }
  public async changeStatus(input: Parameters<ITicketCommands["changeStatus"]>[0]): Promise<void> {
    const policyId = await this.getPolicyId(input.ticketId);
    const policy = policyId === undefined ? undefined : await this.policies.getById(policyId);
    await this.workflow.changeStatus({
      ...input,
      slaCalendar: policy ? this.calendars.getForPolicy(policy) : undefined,
    });
  }
  public async resolve(input: Parameters<ITicketCommands["resolve"]>[0]): Promise<void> { await this.workflow.resolve(input); }
  public async close(input: Parameters<ITicketCommands["close"]>[0]): Promise<void> { await this.workflow.close(input); }

  private async getPolicyId(ticketId: number): Promise<number | undefined> {
    return (await this.tickets.getById(ticketId))?.slaPolicyId;
  }
}
