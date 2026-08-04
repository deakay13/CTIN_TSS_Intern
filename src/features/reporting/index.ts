import type { WebPartContext } from "@microsoft/sp-webpart-base";

import ReportMetricPolicy from "./domain/policies/ReportMetricPolicy";
import ReportDataScopeQueryPolicy from "./domain/policies/ReportDataScopeQueryPolicy";
import ReportStateReconstructor from "./domain/policies/ReportStateReconstructor";
import ReportExportDatasetAdapter from "./repositories/ReportExportDatasetAdapter";
import ReportFilterOptionRepository from "./repositories/ReportFilterOptionRepository";
import SharePointReportRepository from "./repositories/SharePointReportRepository";
import { createReportPhase2Services } from "./services/createReportPhase2Services";
import { createReportPhase3Services } from "./services/createReportPhase3Services";
import ReportDashboardService from "./services/ReportDashboardService";
import ReportFilterOptionService from "./services/ReportFilterOptionService";
import ReportQueryService from "./services/ReportQueryService";
import ReportRebuildService from "./services/ReportRebuildService";
import ReportSummarySerializer from "./services/ReportSummarySerializer";
import type {
  IReportRuntimeAccess,
  IReportServices,
} from "./services/ReportServiceBundle";
import { REPORT_PERMISSION_ACTION_CODES } from "./constants";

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
export {
  createReportRuntimeAccess,
  createUnavailableReportRuntimeAccess,
} from "./services/ReportServiceBundle";
export {
  REPORT_PERMISSION_ACTION_CODES,
  REPORT_PERMISSION_ACTION_CODE_LIST,
} from "./constants";
export type {
  ReportPermissionActionCode,
} from "./constants";
export type {
  IReportAuthorizationSnapshot,
  IReportAuthorizationDecision,
  IReportDataScopeGrant,
  IReportEffectiveDataScope,
} from "./domain/models/ReportAuthorization";
export type {
  IReportRuntimeAccess,
  IReportServices,
} from "./services/ReportServiceBundle";

interface IReportCoreServices {
  readonly dashboard: ReportDashboardService;
  readonly rebuild: ReportRebuildService;
  readonly query: ReportQueryService;
  readonly filterOptions: ReportFilterOptionService;
}

const createReportCoreServices = (
  context: WebPartContext,
  runtimeAccess: IReportRuntimeAccess,
): IReportCoreServices => {
  const repository = new SharePointReportRepository(context);
  const optionService = new ReportFilterOptionService(
    new ReportFilterOptionRepository(context),
    runtimeAccess,
  );
  const query = new ReportQueryService();
  const serializer = new ReportSummarySerializer();

  return {
    dashboard: new ReportDashboardService(repository, query, undefined, runtimeAccess),
    rebuild: new ReportRebuildService(
      repository,
      query,
      optionService,
      new ReportStateReconstructor(),
      new ReportMetricPolicy(),
      serializer,
      undefined,
      runtimeAccess,
    ),
    query,
    filterOptions: optionService,
  };
};

export function createReportServices(
  context: WebPartContext,
  runtimeAccess: IReportRuntimeAccess,
): IReportServices {
  const core = createReportCoreServices(context, runtimeAccess);
  const dataScopePolicy = new ReportDataScopeQueryPolicy();

  const phase2 = createReportPhase2Services({
    context,
    query: core.query,
    filterOptions: core.filterOptions,
    assertAllowed: (action) => runtimeAccess.assertAllowed(action),
    getDataScope: (action, query, options) => dataScopePolicy.resolve({
      action,
      query,
      scope: runtimeAccess.snapshot.decisions[action].scope,
    }, options),
  });
  const dataset = new ReportExportDatasetAdapter({
    dashboard: core.dashboard,
    filterOptions: core.filterOptions,
    workload: phase2.workload,
    customerProject: phase2.customerProject,
    slaTimeline: phase2.slaTimeline,
  });
  const phase3 = createReportPhase3Services({
    context,
    query: core.query,
    filterOptions: core.filterOptions,
    dataset,
    assertExportAllowed: () => runtimeAccess.assertExportAllowed(),
    maximumSynchronousRows: runtimeAccess.maximumSynchronousRows,
    assertSavedViewAllowed: (action) => runtimeAccess.assertAllowed(action),
    canManageSavedViews: () => runtimeAccess.can(REPORT_PERMISSION_ACTION_CODES.savedViewManage),
    assertReportTypeAllowed: (reportType) => {
      if (reportType === "Workload") return runtimeAccess.assertAllowed(REPORT_PERMISSION_ACTION_CODES.workloadView);
      if (reportType === "Customer") return runtimeAccess.assertAllowed(REPORT_PERMISSION_ACTION_CODES.customerProjectView);
      if (reportType === "SLA") return runtimeAccess.assertAllowed(REPORT_PERMISSION_ACTION_CODES.slaTimelineView);
      return runtimeAccess.assertAllowed(REPORT_PERMISSION_ACTION_CODES.kpiView);
    },
  });

  return {
    ...core,
    phase2,
    phase3,
  };
}
