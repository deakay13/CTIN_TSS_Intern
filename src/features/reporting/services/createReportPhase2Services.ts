import type { WebPartContext } from "@microsoft/sp-webpart-base";

import SharePointReportDetailRepository from "../repositories/SharePointReportDetailRepository";
import SharePointReportRepository from "../repositories/SharePointReportRepository";
import ReportCustomerProjectService from "./ReportCustomerProjectService";
import ReportDrilldownService from "./ReportDrilldownService";
import ReportFilterOptionService from "./ReportFilterOptionService";
import ReportQueryService from "./ReportQueryService";
import ReportDetailReadService from "./ReportDetailReadService";
import ReportWorkloadReadService from "./ReportWorkloadReadService";
import ReportSlaTimelineService from "./ReportSlaTimelineService";
import ReportWorkloadService from "./ReportWorkloadService";

export interface IReportPhase2Services {
  readonly drilldown: Pick<ReportDrilldownService, "loadPage" | "loadSlaRisk">;
  readonly workload: Pick<ReportWorkloadService, "load">;
  readonly customerProject: Pick<ReportCustomerProjectService, "load">;
  readonly slaTimeline: Pick<ReportSlaTimelineService, "load">;
}

export interface ICreateReportPhase2ServicesOptions {
  readonly context: WebPartContext;
  readonly query: ReportQueryService;
  readonly filterOptions: ReportFilterOptionService;
}

export const createReportPhase2Services = ({
  context,
  query,
  filterOptions,
}: ICreateReportPhase2ServicesOptions): IReportPhase2Services => {
  const dataRepository = new SharePointReportDetailRepository(context);
  const sourceRepository = new SharePointReportRepository(context);
  const detailReader = new ReportDetailReadService(dataRepository, sourceRepository);
  const workloadReader = new ReportWorkloadReadService(dataRepository, sourceRepository);
  return {
    drilldown: new ReportDrilldownService(detailReader, query, filterOptions),
    workload: new ReportWorkloadService(workloadReader, query, filterOptions),
    customerProject: new ReportCustomerProjectService(detailReader, query, filterOptions),
    slaTimeline: new ReportSlaTimelineService(detailReader, query, filterOptions),
  };
};

export default createReportPhase2Services;
