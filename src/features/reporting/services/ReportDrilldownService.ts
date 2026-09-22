import type {
  IReportDrilldownRow,
  IReportCountedPage,
  IReportPage,
  IReportPageRequest,
  IReportSlaRiskRow,
  ReportDrilldownPopulation,
} from "../domain/models/ReportDetailModels";
import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../domain/models/ReportQuery";
import { REPORT_MAX_TICKETS } from "../config/reportSharePointSchema";
import ReportDetailRequestPolicy from "../domain/policies/ReportDetailRequestPolicy";
import type { IReportDetailReadService } from "./interfaces/IReportDetailReadService";
import ReportFilterOptionService from "./ReportFilterOptionService";
import ReportQueryService, { isSupportedUtcIsoInstant } from "./ReportQueryService";
import type { IReportDataScopeQuery } from "../domain/policies/ReportDataScopeQueryPolicy";
import type { IReportDataQuality, IReportRowsResult } from "../domain/models/ReportDataQuality";

export type ReportDataScopeProvider = (
  action: "report.kpi.view" | "report.sla_risk.view" | "report.workload.view" | "report.customer_project.view",
  query: IReportQuery,
  options: IReportFilterOptionSnapshot,
) => IReportDataScopeQuery | Promise<IReportDataScopeQuery>;

export interface IReportDrilldownRequest {
  readonly query: IReportQuery;
  readonly options: IReportFilterOptionSnapshot;
  readonly population: ReportDrilldownPopulation;
  readonly page: IReportPageRequest;
  readonly signal?: AbortSignal;
}

export class ReportDrilldownService {
  private readonly requestPolicy = new ReportDetailRequestPolicy();

  public constructor(
    private readonly detailReader: Pick<IReportDetailReadService, "loadDrilldown" | "loadSlaRisk">,
    private readonly queryService: ReportQueryService,
    private readonly optionService: ReportFilterOptionService,
    private readonly dataScopeProvider?: ReportDataScopeProvider,
    private readonly principalEmail?: string,
  ) {}

  public async loadPage(request: IReportDrilldownRequest): Promise<IReportCountedPage<IReportDrilldownRow>> {
    const normalized = this.requestPolicy.normalize({
      query: this.queryService.normalize(request.query),
      population: request.population,
      page: request.page,
    });
    const resolvedFilter = this.optionService.resolve(normalized.query.filter, request.options);

    try {
      return await this.detailReader.loadDrilldown({
        query: normalized.query,
        resolvedFilter,
        population: normalized.population,
      page: normalized.page,
      dataScope: this.dataScopeProvider ? await this.dataScopeProvider(
        normalized.population.kind === "Metric" ? "report.kpi.view" :
          normalized.population.kind === "WorkloadEngineer" ? "report.workload.view" : "report.customer_project.view",
        normalized.query,
        request.options,
      ) : undefined,
        signal: request.signal,
      });
    } catch (error) {
      this.rethrowSafe(error);
    }
  }

  public async loadSlaRisk(
    query: IReportQuery,
    options: IReportFilterOptionSnapshot,
    asOfUtc: string,
    signal?: AbortSignal,
  ): Promise<IReportRowsResult<IReportSlaRiskRow>> {
    const normalizedQuery = this.queryService.normalize(query);
    if (!isSupportedUtcIsoInstant(asOfUtc)) throw new Error("REPORT_DETAIL_REQUEST_INVALID");
    const resolvedFilter = this.optionService.resolve(normalizedQuery.filter, options);

    try {
      const rows: IReportSlaRiskRow[] = [];
      let dataQuality: IReportDataQuality | undefined;
      let pageCount = 0;
      const seenContinuations = new Set<string>();
      let nextLink: string | undefined;
      const dataScope = this.dataScopeProvider
        ? await this.dataScopeProvider("report.sla_risk.view", normalizedQuery, options)
        : undefined;
      do {
        const result = await this.detailReader.loadSlaRisk({
          query: normalizedQuery,
          resolvedFilter,
          asOfUtc,
          page: { pageSize: 200, ...(nextLink ? { nextLink } : {}) },
          dataScope,
          signal,
        });
        this.assertSlaRiskPage(result);
        pageCount += 1;
        rows.push(...result.rows);
        dataQuality = result.dataQuality;
        if (rows.length > REPORT_MAX_TICKETS) throw new Error("REPORT_DETAIL_BUDGET_EXCEEDED");
        nextLink = result.nextLink;
        if (nextLink && seenContinuations.has(nextLink)) throw new Error("REPORT_DETAIL_CONTINUATION_INVALID");
        if (nextLink) seenContinuations.add(nextLink);
      } while (nextLink);
      if (!dataQuality) throw new Error("REPORT_DETAIL_QUERY_FAILED");
      // Intentionally unconditional: this diagnostic is used to investigate
      // effective-user scope and empty SLA-risk results in the workbench.
      console.info("[TSS_REPORT_SLA_RISK]", JSON.stringify({
        event: "report.slaRisk.loaded",
        timestamp: new Date().toISOString(),
        principalEmail: this.principalEmail?.trim().toLowerCase(),
        permission: { action: "report.sla_risk.view", allowed: true },
        asOfUtc,
        query: normalizedQuery,
        resolvedFilter,
        dataScope,
        result: {
          rowCount: rows.length,
          pageCount,
          empty: rows.length === 0,
          dataQuality,
        },
      }, null, 2));
      return { rows, dataQuality };
    } catch (error) {
      this.rethrowSafe(error);
    }
  }

  private rethrowSafe(error: unknown): never {
    if (error instanceof Error && error.name === "AbortError") throw error;
    if (error instanceof Error && error.message === "REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED") throw error;
    console.error("[ReportDrilldownService:Error]", JSON.stringify({
      tag: "ReportDrilldownService:Error",
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? {
        name: error.name,
        message: error.message,
        stack: error.stack,
        ...(error as unknown as Record<string, unknown>),
      } : String(error),
    }, null, 2));
    throw new Error("REPORT_DETAIL_QUERY_FAILED");
  }

  private assertSlaRiskPage(page: IReportPage<IReportSlaRiskRow>): void {
    if (!page || !Array.isArray(page.rows) || page.rows.length > 200 ||
      (page.nextLink !== undefined && (typeof page.nextLink !== "string" || page.nextLink.length === 0 || page.rows.length === 0))) {
      throw new Error("REPORT_DETAIL_QUERY_FAILED");
    }
  }
}

export default ReportDrilldownService;
