import type { WebPartContext } from "@microsoft/sp-webpart-base";

import ReportMetricPolicy from "./domain/policies/ReportMetricPolicy";
import ReportStateReconstructor from "./domain/policies/ReportStateReconstructor";
import ReportFilterOptionRepository from "./repositories/ReportFilterOptionRepository";
import SharePointReportRepository from "./repositories/SharePointReportRepository";
import ReportDashboardService from "./services/ReportDashboardService";
import ReportFilterOptionService from "./services/ReportFilterOptionService";
import ReportQueryService from "./services/ReportQueryService";
import ReportRebuildService from "./services/ReportRebuildService";
import ReportSummarySerializer from "./services/ReportSummarySerializer";

export { ReportDashboardPage } from "./pages/ReportDashboardPage";
export { REPORT_FILTER_OPTION_LOAD_GROUPS } from "./domain/models/ReportFilterOptions";
export type { IReportAccess } from "./domain/models/ReportAccess";
export type {
  IReportDimensionOption,
  IReportFilterOptionLoadGroupMap,
  IReportFilterOptionRepository,
  IReportFilterOptionSettledLoad,
  IReportFilterOptionSnapshot,
  IResolvedReportFilter,
  ReportFilterOptionLoadGroup,
} from "./domain/models/ReportFilterOptions";
export { SharePointReportRepository } from "./repositories/SharePointReportRepository";
export { ReportDashboardService } from "./services/ReportDashboardService";
export { ReportFilterOptionService } from "./services/ReportFilterOptionService";
export { ReportRebuildService } from "./services/ReportRebuildService";

interface IReportServices {
  readonly dashboard: ReportDashboardService;
  readonly rebuild: ReportRebuildService;
  readonly query: ReportQueryService;
  readonly filterOptions: ReportFilterOptionService;
}

export const createReportServices = (
  context: WebPartContext,
): IReportServices => {
  const repository = new SharePointReportRepository(context);
  const optionService = new ReportFilterOptionService(
    new ReportFilterOptionRepository(context),
  );
  const query = new ReportQueryService();
  const serializer = new ReportSummarySerializer();

  return {
    dashboard: new ReportDashboardService(repository, query),
    rebuild: new ReportRebuildService(
      repository,
      query,
      optionService,
      new ReportStateReconstructor(),
      new ReportMetricPolicy(),
      serializer,
    ),
    query,
    filterOptions: optionService,
  };
};
