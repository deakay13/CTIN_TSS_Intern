import type {
  IReportDrilldownRow,
  IReportSlaTimelineSourceData,
  IReportTicketSlaDetail,
  IReportWorklogRecord,
} from "../../domain/models/ReportDetailModels";
import type { IReportWorkBudgetPort } from "./IReportRepository";
import type { IReportQuarantineEvidence } from "../../domain/models/ReportDataQuality";

export interface IReportDetailRepositoryResult<T> {
  readonly value: T;
  readonly quarantineEvidence: IReportQuarantineEvidence;
}

export interface IReportDetailRepository {
  loadTicketRows(ids: readonly number[], budget: IReportWorkBudgetPort, signal?: AbortSignal, diagnosticTag?: "rep.drilldown"): Promise<IReportDetailRepositoryResult<readonly IReportDrilldownRow[]>>;
  loadSlaRows(ids: readonly number[], budget: IReportWorkBudgetPort, signal?: AbortSignal, diagnosticTag?: "rep.drilldown"): Promise<IReportDetailRepositoryResult<readonly IReportTicketSlaDetail[]>>;
  loadWorklogs(request: {
    readonly ticketIds: readonly number[];
    readonly fromInclusiveUtc: string;
    readonly toExclusiveUtc: string;
    readonly budget: IReportWorkBudgetPort;
    readonly signal?: AbortSignal;
  }, diagnosticTag?: "rep.drilldown"): Promise<IReportDetailRepositoryResult<readonly IReportWorklogRecord[]>>;
  loadSlaTimelineSource(request: {
    readonly ticketIds: readonly number[];
    readonly fromInclusiveUtc: string;
    readonly toExclusiveUtc: string;
    readonly budget: IReportWorkBudgetPort;
    readonly signal?: AbortSignal;
  }, diagnosticTag?: "rep.drilldown"): Promise<IReportDetailRepositoryResult<IReportSlaTimelineSourceData>>;
}

export interface IReportSlaRiskTicketRow extends IReportDrilldownRow {
  readonly severityLevel: number;
}

export interface IReportSlaRiskDetailRepository {
  loadSlaRiskTicketRows(ids: readonly number[], budget: IReportWorkBudgetPort, signal?: AbortSignal, diagnosticTag?: "rep.drilldown"): Promise<IReportDetailRepositoryResult<readonly IReportSlaRiskTicketRow[]>>;
}
