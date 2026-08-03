import type { IReportQuery } from "../domain/models/ReportQuery";
import type { IReportSummaryRecord } from "../domain/models/ReportSummary";
import type { IReportRepository } from "../repositories/interfaces/IReportRepository";
import ReportCacheRecordInterpreter, {
  type ReportDashboardLoadResult,
} from "./ReportCacheRecordInterpreter";
import ReportQueryService, { type IReportHashProvider } from "./ReportQueryService";
import ReportSummarySerializer from "./ReportSummarySerializer";

export type { ReportDashboardLoadResult } from "./ReportCacheRecordInterpreter";

export class ReportDashboardService {
  private readonly cacheInterpreter = new ReportCacheRecordInterpreter(
    new ReportSummarySerializer(),
  );

  public constructor(
    private readonly repository: IReportRepository,
    private readonly queryService: ReportQueryService,
    private readonly hashProvider?: IReportHashProvider,
  ) {}

  public async load(
    query: IReportQuery,
    signal?: AbortSignal,
  ): Promise<ReportDashboardLoadResult> {
    const normalizedQuery = this.queryService.normalize(query);
    const cacheKey = await this.queryService.createCacheKey(
      normalizedQuery,
      this.hashProvider,
    );

    let record: IReportSummaryRecord | undefined;
    try {
      record = await this.repository.findSummary(cacheKey, signal);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      return { state: "invalid", error: "CACHE_INVALID" };
    }
    if (!record) return { state: "empty" };
    return this.cacheInterpreter.interpret(record, normalizedQuery);
  }
}

export default ReportDashboardService;
