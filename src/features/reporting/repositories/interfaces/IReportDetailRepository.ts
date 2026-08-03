import type {
  IReportDrilldownRow,
  IReportSlaTimelineSourceData,
  IReportTicketSlaDetail,
  IReportWorklogRecord,
} from "../../domain/models/ReportDetailModels";
import type { IReportWorkBudgetPort } from "./IReportRepository";

export interface IReportDetailRepository {
  loadTicketRows(ids: readonly number[], budget: IReportWorkBudgetPort, signal?: AbortSignal): Promise<readonly IReportDrilldownRow[]>;
  loadSlaRows(ids: readonly number[], budget: IReportWorkBudgetPort, signal?: AbortSignal): Promise<readonly IReportTicketSlaDetail[]>;
  loadWorklogs(ticketIds: readonly number[], budget: IReportWorkBudgetPort, signal?: AbortSignal): Promise<readonly IReportWorklogRecord[]>;
  loadSlaTimelineSource(request: {
    readonly ticketIds: readonly number[];
    readonly fromInclusiveUtc: string;
    readonly toExclusiveUtc: string;
    readonly budget: IReportWorkBudgetPort;
    readonly signal?: AbortSignal;
  }): Promise<IReportSlaTimelineSourceData>;
}
