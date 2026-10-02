import type { WebPartContext } from "@microsoft/sp-webpart-base";

import ReportMetricPolicy from "./domain/policies/ReportMetricPolicy";
import ReportDataScopeQueryPolicy, {
  intersectReportDataScopes,
} from "./domain/policies/ReportDataScopeQueryPolicy";
import ReportStateReconstructor from "./domain/policies/ReportStateReconstructor";
import ReportExportDatasetAdapter from "./repositories/ReportExportDatasetAdapter";
import ReportFilterOptionRepository from "./repositories/ReportFilterOptionRepository";
import ReportParticipantScopeRepository from "./repositories/ReportParticipantScopeRepository";
import SharePointReportRepository from "./repositories/SharePointReportRepository";
import type { IReportRepository } from "./repositories/interfaces/IReportRepository";
import { createReportPhase2Services } from "./services/createReportPhase2Services";
import { createReportPhase3Services } from "./services/createReportPhase3Services";
import ReportDashboardService from "./services/ReportDashboardService";
import ReportFilterOptionService from "./services/ReportFilterOptionService";
import ReportQueryService from "./services/ReportQueryService";
import ReportRebuildService from "./services/ReportRebuildService";
import ReportSummarySerializer from "./services/ReportSummarySerializer";
import ReportSourceDataBroker from "./services/ReportSourceDataBroker";
import type {
  IReportRuntimeAccess,
  IReportServices,
} from "./services/ReportServiceBundle";
import { REPORT_PERMISSION_ACTION_CODES } from "./constants";
import type { ReportPermissionActionCode } from "./constants";
import type { IReportFilterOptionSnapshot } from "./domain/models/ReportFilterOptions";
import type { IReportQuery } from "./domain/models/ReportQuery";
import type { ReportType, IReportSavedViewShareOption } from "./domain/models/ReportSavedView";

export { ReportDashboardPage } from "./pages/ReportDashboardPage";
export { REPORT_FILTER_OPTION_LOAD_GROUPS } from "./domain/models/ReportFilterOptions";
export { parseReportExportSynchronousRowLimit } from "./services/ReportExportLimitParser";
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
export type { IReportSavedViewShareOption } from "./domain/models/ReportSavedView";

interface IReportCoreServices {
  readonly repository: IReportRepository;
  readonly dashboard: ReportDashboardService;
  readonly rebuild: ReportRebuildService;
  readonly query: ReportQueryService;
  readonly filterOptions: ReportFilterOptionService;
  readonly dataScopePolicy: ReportDataScopeQueryPolicy;
  readonly sourceBroker: ReportSourceDataBroker;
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
  const dataScopePolicy = new ReportDataScopeQueryPolicy(
    new ReportParticipantScopeRepository(context),
  );
  const sourceBroker = new ReportSourceDataBroker(repository, undefined, 5 * 60_000);

  return {
    repository,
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
      dataScopePolicy,
      sourceBroker,
    ),
    query,
    filterOptions: optionService,
    dataScopePolicy,
    sourceBroker,
  };
};

const getReportTypeAction = (reportType: ReportType): ReportPermissionActionCode => {
  if (reportType === "Workload") return REPORT_PERMISSION_ACTION_CODES.workloadView;
  if (reportType === "Customer") return REPORT_PERMISSION_ACTION_CODES.customerProjectView;
  if (reportType === "SLA") return REPORT_PERMISSION_ACTION_CODES.slaTimelineView;
  if (reportType === "SlaRisk") return REPORT_PERMISSION_ACTION_CODES.slaRiskView;
  return REPORT_PERMISSION_ACTION_CODES.kpiView;
};

export function createReportServices(
  context: WebPartContext,
  runtimeAccess: IReportRuntimeAccess,
): IReportServices {
  const core = createReportCoreServices(context, runtimeAccess);

  const resolveExportScope = async (
    reportType: ReportType,
    query: IReportQuery,
    options: IReportFilterOptionSnapshot,
    signal?: AbortSignal,
  ) => {
    const contentAction = getReportTypeAction(reportType);
    await runtimeAccess.assertExportAllowed();
    await runtimeAccess.assertAllowed(contentAction);
    const contentScope = runtimeAccess.snapshot.decisions[contentAction].scope;
    const exportScope = runtimeAccess.snapshot.decisions[REPORT_PERMISSION_ACTION_CODES.export].scope;
    return {
      dataScope: intersectReportDataScopes(
        await core.dataScopePolicy.resolve({ action: contentAction, query, scope: contentScope }, options, signal),
        await core.dataScopePolicy.resolve({ action: REPORT_PERMISSION_ACTION_CODES.export, query, scope: exportScope }, options, signal),
      ),
      scopeFingerprint: `report-export:v1:${[contentScope.fingerprint, exportScope.fingerprint].sort().join(":")}`,
    };
  };

  const phase2 = createReportPhase2Services({
    context,
    principalEmail: runtimeAccess.snapshot.principalEmail,
    query: core.query,
    filterOptions: core.filterOptions,
    sourceRepository: core.repository,
    sourceBroker: core.sourceBroker,
    assertAllowed: (action) => runtimeAccess.assertAllowed(action),
    getDataScope: (action, query, options) => core.dataScopePolicy.resolve({
      action,
      query,
      scope: runtimeAccess.snapshot.decisions[action].scope,
    }, options),
  });
  const dataset = new ReportExportDatasetAdapter({
    sourceRepository: core.repository,
    query: core.query,
    dashboard: core.dashboard,
    dashboardRebuild: core.rebuild,
    filterOptions: core.filterOptions,
    workload: phase2.workload,
    customerProject: phase2.customerProject,
    slaTimeline: phase2.slaTimeline,
    drilldown: phase2.drilldown,
    getExportScope: resolveExportScope,
    buildOwnerEmail: runtimeAccess.snapshot.principalEmail,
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
    assertReportTypeAllowed: (reportType) => runtimeAccess.assertAllowed(getReportTypeAction(reportType)),
  });

  return {
    ...core,
    phase2,
    phase3,
  };
}
