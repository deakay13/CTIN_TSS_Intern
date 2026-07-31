import type { WebPartContext } from "@microsoft/sp-webpart-base";

import ReportMetricPolicy from "./domain/policies/ReportMetricPolicy";
import ReportStateReconstructor from "./domain/policies/ReportStateReconstructor";
import SharePointReportRepository from "./repositories/SharePointReportRepository";
import ReportDashboardService from "./services/ReportDashboardService";
import ReportQueryService from "./services/ReportQueryService";
import ReportRebuildService from "./services/ReportRebuildService";
import ReportSummarySerializer from "./services/ReportSummarySerializer";

export { ReportDashboardPage } from "./pages/ReportDashboardPage";
export type { IReportAccess } from "./domain/models/ReportAccess";
export { SharePointReportRepository } from "./repositories/SharePointReportRepository";
export { ReportDashboardService } from "./services/ReportDashboardService";
export { ReportRebuildService } from "./services/ReportRebuildService";

interface IReportServices {
  readonly dashboard: ReportDashboardService;
  readonly rebuild: ReportRebuildService;
  readonly query: ReportQueryService;
}

export const createReportServices = (
  context: WebPartContext,
): IReportServices => {
  const repository = new SharePointReportRepository(context);
  const query = new ReportQueryService();
  const serializer = new ReportSummarySerializer();

  return {
    dashboard: new ReportDashboardService(repository, query),
    rebuild: new ReportRebuildService(
      repository,
      query,
      new ReportStateReconstructor(),
      new ReportMetricPolicy(),
      serializer,
    ),
    query,
  };
};
