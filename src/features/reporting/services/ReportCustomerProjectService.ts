import type { IReportCustomerProjectMetrics } from "../domain/models/ReportDetailModels";
import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type { IReportDetailReadService } from "./interfaces/IReportDetailReadService";
import ReportFilterOptionService from "./ReportFilterOptionService";
import ReportQueryService from "./ReportQueryService";
import type { IReportDataScopeQuery } from "../domain/policies/ReportDataScopeQueryPolicy";
import type { IReportRowsResult } from "../domain/models/ReportDataQuality";

export class ReportCustomerProjectService {
  public constructor(private readonly detailReader: Pick<IReportDetailReadService, "loadCustomerProject">, private readonly queryService: ReportQueryService, private readonly optionService: ReportFilterOptionService, private readonly dataScopeProvider?: (query: IReportQuery, options: IReportFilterOptionSnapshot) => IReportDataScopeQuery | Promise<IReportDataScopeQuery>) {}
  public async load(query: IReportQuery, options: IReportFilterOptionSnapshot, signal?: AbortSignal, authorizedDataScope?: IReportDataScopeQuery): Promise<IReportRowsResult<IReportCustomerProjectMetrics>> {
    try { const normalized = this.queryService.normalize(query); return await this.detailReader.loadCustomerProject({ query: normalized, resolvedFilter: this.optionService.resolve(normalized.filter, options), dataScope: authorizedDataScope || (this.dataScopeProvider ? await this.dataScopeProvider(normalized, options) : undefined), signal }); }
    catch (error) { if (error instanceof Error && (error.name === "AbortError" || error.message === "REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED")) throw error; throw new Error("REPORT_CUSTOMER_PROJECT_QUERY_FAILED"); }
  }
}
export default ReportCustomerProjectService;
