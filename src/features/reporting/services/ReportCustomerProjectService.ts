import type { IReportCustomerProjectMetrics } from "../domain/models/ReportDetailModels";
import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type { IReportDetailReadService } from "./interfaces/IReportDetailReadService";
import ReportFilterOptionService from "./ReportFilterOptionService";
import ReportQueryService from "./ReportQueryService";

export class ReportCustomerProjectService {
  public constructor(private readonly detailReader: Pick<IReportDetailReadService, "loadCustomerProject">, private readonly queryService: ReportQueryService, private readonly optionService: ReportFilterOptionService) {}
  public async load(query: IReportQuery, options: IReportFilterOptionSnapshot, signal?: AbortSignal): Promise<readonly IReportCustomerProjectMetrics[]> {
    try { const normalized = this.queryService.normalize(query); return await this.detailReader.loadCustomerProject({ query: normalized, resolvedFilter: this.optionService.resolve(normalized.filter, options), signal }); }
    catch (error) { if (error instanceof Error && error.name === "AbortError") throw error; throw new Error("REPORT_CUSTOMER_PROJECT_QUERY_FAILED"); }
  }
}
export default ReportCustomerProjectService;
