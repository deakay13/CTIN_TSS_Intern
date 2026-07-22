import type { IOperationsDashboardDataSource, IOperationsTicketSummary } from "@features/operationsDashboard";
import type { ISupportAccess } from "@features/supportAccess";
import type { ITicketQueueDataSource } from "@features/tickets/viewmodels/useTicketListVM";

export default class MockOperationsDashboardDataSource implements IOperationsDashboardDataSource {
  public constructor(private readonly tickets: ITicketQueueDataSource) {}

  public async loadTicketSummaries(access: ISupportAccess): Promise<readonly IOperationsTicketSummary[]> {
    const tickets = await this.tickets.loadQueue(access);
    return tickets.map((ticket) => ({
      id: ticket.id,
      region: ticket.region,
      severity: ticket.severity || "Medium",
      status: ticket.status,
      slaState: ticket.slaState,
      assigneeEmail: ticket.assigneeEmail,
    }));
  }
}
