import type {
  IReportCustomerProjectMetrics,
  IReportDetailContext,
  IReportDrilldownRow,
  IReportPage,
  IReportPageRequest,
  IReportSlaRiskRow,
  IReportSlaTimelineMetrics,
  IReportWorkloadRow,
  ReportDrilldownPopulation,
} from "../../domain/models/ReportDetailModels";

/** Application boundary exposed to report feature services. */
export interface IReportDetailReadService {
  loadDrilldown(request: IReportDetailContext & {
    readonly population: ReportDrilldownPopulation;
    readonly page: IReportPageRequest;
  }): Promise<IReportPage<IReportDrilldownRow>>;
  loadSlaRisk(request: IReportDetailContext & {
    readonly asOfUtc: string;
    readonly page: IReportPageRequest;
  }): Promise<IReportPage<IReportSlaRiskRow>>;
  loadWorkload(request: IReportDetailContext): Promise<readonly IReportWorkloadRow[]>;
  loadCustomerProject(request: IReportDetailContext): Promise<readonly IReportCustomerProjectMetrics[]>;
  loadSlaTimeline(request: IReportDetailContext): Promise<readonly IReportSlaTimelineMetrics[]>;
}
