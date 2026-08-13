import type { IReportWorkloadRow } from "../domain/models/ReportDetailModels";
import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type { IReportDetailReadService } from "./interfaces/IReportDetailReadService";
import ReportFilterOptionService from "./ReportFilterOptionService";
import ReportQueryService from "./ReportQueryService";
import type { IReportDataScopeQuery } from "../domain/policies/ReportDataScopeQueryPolicy";
import type { IReportRowsResult } from "../domain/models/ReportDataQuality";

export class ReportWorkloadService {
  public constructor(
    private readonly detailReader: Pick<IReportDetailReadService, "loadWorkload">,
    private readonly queryService: ReportQueryService,
    private readonly optionService: ReportFilterOptionService,
    private readonly dataScopeProvider?: (query: IReportQuery, options: IReportFilterOptionSnapshot) => IReportDataScopeQuery | Promise<IReportDataScopeQuery>,
  ) {}

  public async load(
    query: IReportQuery,
    options: IReportFilterOptionSnapshot,
    signal?: AbortSignal,
    authorizedDataScope?: IReportDataScopeQuery,
  ): Promise<IReportRowsResult<IReportWorkloadRow>> {
    try {
      const normalizedQuery = this.queryService.normalize(query);
      const resolvedFilter = this.optionService.resolve(normalizedQuery.filter, options);
      return await this.detailReader.loadWorkload({
        query: normalizedQuery,
        resolvedFilter,
        groupOptions: {
          teams: options.teams,
          assignees: options.assignees,
        },
        dataScope: authorizedDataScope || (this.dataScopeProvider
          ? await this.dataScopeProvider(normalizedQuery, options)
          : undefined),
        signal,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      if (error instanceof Error && error.message === "REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED") throw error;
      throw new Error("REPORT_WORKLOAD_QUERY_FAILED");
    }
  }
}

export default ReportWorkloadService;
