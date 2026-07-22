import type { ISlaPolicyCatalog } from "@features/supportSla";
import TicketSlaProjectionService from "@features/supportSla/services/TicketSlaProjectionService";
import type { ITicketCommands } from "@features/tickets/models/ITicketCommands";
import TicketWorkflowService from "@features/tickets/services/TicketWorkflowService";

import MockTicketDataSource from "./MockTicketDataSource";

const alwaysOnCalendar = { kind: "AlwaysOn" as const };

export default class MockTicketCommands implements ITicketCommands {
  private readonly workflow: TicketWorkflowService;

  public constructor(
    private readonly tickets: MockTicketDataSource,
    private readonly policies: ISlaPolicyCatalog,
  ) {
    this.workflow = new TicketWorkflowService(tickets, tickets, new TicketSlaProjectionService());
  }

  public async triage(input: Parameters<ITicketCommands["triage"]>[0]): Promise<void> {
    const policy = await this.policies.getById((await this.getPolicyId(input.ticketId)) || 0);
    const selectedPolicy = policy || await this.policies.findActiveByProjectAndSeverity(input.supportProjectId, input.severity);
    if (!selectedPolicy || selectedPolicy.calendarType !== "AlwaysOn") {
      throw new Error("Mock triage requires an active AlwaysOn SLA policy.");
    }
    await this.workflow.triage({ ...input, slaPolicyId: selectedPolicy.id, slaPolicy: selectedPolicy, slaCalendar: alwaysOnCalendar });
  }

  public async assign(input: Parameters<ITicketCommands["assign"]>[0]): Promise<void> { await this.workflow.assign(input); }
  public async changeStatus(input: Parameters<ITicketCommands["changeStatus"]>[0]): Promise<void> { await this.workflow.changeStatus(input); }
  public async resolve(input: Parameters<ITicketCommands["resolve"]>[0]): Promise<void> { await this.workflow.resolve(input); }
  public async close(input: Parameters<ITicketCommands["close"]>[0]): Promise<void> { await this.workflow.close(input); }

  private async getPolicyId(ticketId: number): Promise<number | undefined> {
    return (await this.tickets.getById(ticketId))?.slaPolicyId;
  }
}
