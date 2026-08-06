import type { IReportRootCauseResponse } from "../../domain/models/ReportRootCause";
import type { IReportWorkBudgetPort } from "./IReportRepository";

export interface IReportRootCauseRepository {
  loadByTicketIds(
    ticketIds: readonly number[],
    budget: IReportWorkBudgetPort,
    signal?: AbortSignal,
  ): Promise<readonly IReportRootCauseResponse[]>;
}
