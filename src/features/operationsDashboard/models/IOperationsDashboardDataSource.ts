import type { ISupportAccess } from "@features/supportAccess";

import type { IOperationsTicketSummary } from "./IOperationsDashboard";

export interface IOperationsDashboardDataSource {
  loadTicketSummaries(access: ISupportAccess): Promise<readonly IOperationsTicketSummary[]>;
}
