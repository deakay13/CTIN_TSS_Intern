import type { WebPartContext } from "@microsoft/sp-webpart-base";

import SharePointReportDetailRepository from "../repositories/SharePointReportDetailRepository";
import SharePointReportRepository from "../repositories/SharePointReportRepository";
import SharePointReportRootCauseRepository from "../repositories/SharePointReportRootCauseRepository";
import ReportCustomerProjectService from "./ReportCustomerProjectService";
import ReportDrilldownService from "./ReportDrilldownService";
import ReportFilterOptionService from "./ReportFilterOptionService";
import ReportQueryService from "./ReportQueryService";
import ReportDetailReadService from "./ReportDetailReadService";
import ReportWorkloadReadService from "./ReportWorkloadReadService";
import ReportSlaTimelineService from "./ReportSlaTimelineService";
import ReportWorkloadService from "./ReportWorkloadService";
import ReportSourceDataBroker from "./ReportSourceDataBroker";
import type { ReportPermissionActionCode } from "../constants";
import type { IReportDataScopeQuery } from "../domain/policies/ReportDataScopeQueryPolicy";
import type { IReportRepository } from "../repositories/interfaces/IReportRepository";

export interface IReportPhase2Services {
  readonly drilldown: Pick<ReportDrilldownService, "loadPage" | "loadSlaRisk">;
  readonly workload: Pick<ReportWorkloadService, "load">;
  readonly customerProject: Pick<ReportCustomerProjectService, "load">;
  readonly slaTimeline: Pick<ReportSlaTimelineService, "load">;
}

export interface ICreateReportPhase2ServicesOptions {
  readonly context: WebPartContext;
  readonly principalEmail?: string;
  readonly query: ReportQueryService;
  readonly filterOptions: ReportFilterOptionService;
  readonly sourceRepository?: IReportRepository;
  readonly sourceBroker?: Pick<ReportSourceDataBroker, "loadSourceData">;
  readonly assertAllowed?: (action: ReportPermissionActionCode) => Promise<void>;
  readonly getDataScope: (
    action: "report.kpi.view" | "report.sla_risk.view" | "report.workload.view" | "report.customer_project.view" | "report.sla_timeline.view",
    query: Parameters<ReportQueryService["normalize"]>[0],
    options: Parameters<ReportFilterOptionService["resolve"]>[1],
  ) => IReportDataScopeQuery | Promise<IReportDataScopeQuery>;
}

export const createReportPhase2Services = ({
  context,
  principalEmail,
  query,
  filterOptions,
  sourceRepository: sharedSourceRepository,
  sourceBroker: sharedSourceBroker,
  assertAllowed = async () => undefined,
  getDataScope,
}: ICreateReportPhase2ServicesOptions): IReportPhase2Services => {
  const dataRepository = new SharePointReportDetailRepository(context);
  const sourceRepository = sharedSourceRepository || new SharePointReportRepository(context);
  const sourceBroker = sharedSourceBroker || new ReportSourceDataBroker(sourceRepository);
  const rootCauseRepository = new SharePointReportRootCauseRepository(context);
  const detailReader = new ReportDetailReadService(dataRepository, sourceRepository, sourceBroker, rootCauseRepository);

  const workloadReader = new ReportWorkloadReadService(dataRepository, sourceRepository, sourceBroker);
  const drilldown = new ReportDrilldownService(
    detailReader,
    query,
    filterOptions,
    getDataScope,
    principalEmail,
  );
  const workload = new ReportWorkloadService(workloadReader, query, filterOptions,
    async (queryValue, options) => getDataScope("report.workload.view", queryValue, options));
  const customerProject = new ReportCustomerProjectService(detailReader, query, filterOptions,
    async (queryValue, options) => getDataScope("report.customer_project.view", queryValue, options));
  const slaTimeline = new ReportSlaTimelineService(detailReader, query, filterOptions,
    async (queryValue, options) => getDataScope("report.sla_timeline.view", queryValue, options));
  return {
    drilldown: {
      loadPage: async (request) => {
        await assertAllowed("report.drill_down");
        if (request.population.kind === "Metric") await assertAllowed("report.kpi.view");
        if (request.population.kind === "WorkloadEngineer") await assertAllowed("report.workload.view");
        if (request.population.kind === "CustomerProject") await assertAllowed("report.customer_project.view");
        return drilldown.loadPage(request);
      },
      loadSlaRisk: async (queryValue, options, asOfUtc, signal) => {
        await assertAllowed("report.sla_risk.view");
        return drilldown.loadSlaRisk(queryValue, options, asOfUtc, signal);
      },
    },
    workload: {
      load: async (queryValue, options, signal, authorizedDataScope) => {
        await assertAllowed("report.workload.view");
        return workload.load(queryValue, options, signal, authorizedDataScope);
      },
    },
    customerProject: {
      load: async (queryValue, options, signal, authorizedDataScope) => {
        await assertAllowed("report.customer_project.view");
        return customerProject.load(queryValue, options, signal, authorizedDataScope);
      },
    },
    slaTimeline: {
      load: async (queryValue, options, signal, authorizedDataScope) => {
        await assertAllowed("report.sla_timeline.view");
        return slaTimeline.load(queryValue, options, signal, authorizedDataScope);
      },
    },
  };
};

export default createReportPhase2Services;
