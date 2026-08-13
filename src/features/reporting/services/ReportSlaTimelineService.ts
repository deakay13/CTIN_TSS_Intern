import type { IReportSlaTimelineMetrics } from "../domain/models/ReportDetailModels";
import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type { IReportDetailReadService } from "./interfaces/IReportDetailReadService";
import ReportFilterOptionService from "./ReportFilterOptionService";
import ReportQueryService from "./ReportQueryService";
import type { IReportDataScopeQuery } from "../domain/policies/ReportDataScopeQueryPolicy";
import type { IReportRowsResult } from "../domain/models/ReportDataQuality";

export class ReportSlaTimelineService {
  public constructor(private readonly detailReader: Pick<IReportDetailReadService, "loadSlaTimeline">, private readonly queryService: ReportQueryService, private readonly optionService: ReportFilterOptionService, private readonly dataScopeProvider?: (query: IReportQuery, options: IReportFilterOptionSnapshot) => IReportDataScopeQuery | Promise<IReportDataScopeQuery>) {}
  public async load(query: IReportQuery, options: IReportFilterOptionSnapshot, signal?: AbortSignal, authorizedDataScope?: IReportDataScopeQuery): Promise<IReportRowsResult<IReportSlaTimelineMetrics>> {
    try { const normalized = this.queryService.normalize(query); return await this.detailReader.loadSlaTimeline({ query: normalized, resolvedFilter: this.optionService.resolve(normalized.filter, options), dataScope: authorizedDataScope || (this.dataScopeProvider ? await this.dataScopeProvider(normalized, options) : undefined), signal }); }
    catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      if (error instanceof Error && error.message === "REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED") throw error;
      console.error("[TSS_REPORT_SLA_TIMELINE_SERVICE_ERROR]", JSON.stringify({
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      }, null, 2), error);
      throw error;
    }
  }
}
export default ReportSlaTimelineService;

