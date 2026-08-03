import type { IReportSlaTimelineMetrics } from "../domain/models/ReportDetailModels";
import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type { IReportDetailReadService } from "./interfaces/IReportDetailReadService";
import ReportFilterOptionService from "./ReportFilterOptionService";
import ReportQueryService from "./ReportQueryService";

export class ReportSlaTimelineService {
  public constructor(private readonly detailReader: Pick<IReportDetailReadService, "loadSlaTimeline">, private readonly queryService: ReportQueryService, private readonly optionService: ReportFilterOptionService) {}
  public async load(query: IReportQuery, options: IReportFilterOptionSnapshot, signal?: AbortSignal): Promise<readonly IReportSlaTimelineMetrics[]> {
    try { const normalized = this.queryService.normalize(query); return await this.detailReader.loadSlaTimeline({ query: normalized, resolvedFilter: this.optionService.resolve(normalized.filter, options), signal }); }
    catch (error) { if (error instanceof Error && error.name === "AbortError") throw error; throw new Error("REPORT_SLA_TIMELINE_QUERY_FAILED"); }
  }
}
export default ReportSlaTimelineService;
