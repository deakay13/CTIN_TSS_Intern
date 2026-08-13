import type {
  IReportCustomerProjectMetrics,
  IReportDetailContext,
  IReportDrilldownRow,
  IReportCountedPage,
  IReportPage,
  IReportPageRequest,
  IReportSlaRiskRow,
  IReportSlaTimelineMetrics,
  IReportWorkloadRow,
  ReportDrilldownPopulation,
} from "../../domain/models/ReportDetailModels";
import type { IReportFilterOptionSnapshot } from "../../domain/models/ReportFilterOptions";
import type { IReportRowsResult } from "../../domain/models/ReportDataQuality";

export interface IReportWorkloadContext extends IReportDetailContext {
  readonly groupOptions?: Pick<IReportFilterOptionSnapshot, "teams" | "assignees">;
}

/** Application boundary exposed to report feature services. */
export interface IReportDetailReadService {
  loadDrilldown(request: IReportDetailContext & {
    readonly population: ReportDrilldownPopulation;
    readonly page: IReportPageRequest;
  }): Promise<IReportCountedPage<IReportDrilldownRow>>;
  loadSlaRisk(request: IReportDetailContext & {
    readonly asOfUtc: string;
    readonly page: IReportPageRequest;
  }): Promise<IReportPage<IReportSlaRiskRow>>;
  loadWorkload(request: IReportWorkloadContext): Promise<IReportRowsResult<IReportWorkloadRow>>;
  loadCustomerProject(request: IReportDetailContext): Promise<IReportRowsResult<IReportCustomerProjectMetrics>>;
  loadSlaTimeline(request: IReportDetailContext): Promise<IReportRowsResult<IReportSlaTimelineMetrics>>;
}
