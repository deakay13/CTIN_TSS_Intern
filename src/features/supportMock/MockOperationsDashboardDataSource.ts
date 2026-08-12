import type { IOperationsDashboardDataSource, IOperationsTicketSummary } from "@features/operationsDashboard";
import type { ISupportAccess } from "@features/supportAccess";
import type { ITicketQueueDataSource } from "@features/tickets/viewmodels/useTicketListVM";

export default class MockOperationsDashboardDataSource implements IOperationsDashboardDataSource {
  public constructor(private readonly tickets: ITicketQueueDataSource) {}

  public async loadTicketSummaries(access: ISupportAccess): Promise<readonly IOperationsTicketSummary[]> {
    const items = [] as Array<import("@features/tickets/viewmodels/useTicketListVM").ITicketQueueItem>;
    let continuationToken: string | undefined;
    do {
      const page = await this.tickets.loadQueue(access, "all", { pageSize: 50, continuationToken });
      items.push(...page.items);
      continuationToken = page.continuationToken;
    } while (continuationToken);
    return items.map((ticket) => ({
      id: ticket.id,
      region: ticket.region,
      severity: ticket.severity || "Medium",
      status: ticket.status,
      slaState: ticket.slaState,
      assigneeEmail: ticket.assigneeEmail,
    }));
  }
}
