import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { PlatformRouteKey } from "@core/config/tssRoutes/modules/platformRoutes";
import type { ICurrentUser } from "@core/models";
import { PageState } from "@core/ui/page/PageState";
import { OnCallPage } from "@features/onCall";
import {
  createReportServices,
  ReportDashboardPage,
  REPORT_PERMISSION_ACTION_CODES,
  type IReportRuntimeAccess,
} from "@features/reporting";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import { TicketCreateRoutePage } from "@features/tickets/pages/createPage/TicketCreateRoutePage";
import { TicketDetailRoutePage } from "@features/tickets/pages/detailPage/TicketDetailRoutePage";
import { ListPage } from "@features/tickets/pages/listPage/ListPage";
import { IntakeRoutePage } from "@features/intakeRequest";
import type { ITssPageModule } from "../combineTssPageModules";
import { ReportRuntimeAccessResolver } from "../reporting/ReportRuntimeAccessResolver";

interface IReportDashboardRouteProps {
  readonly context: WebPartContext;
  readonly currentUser: ICurrentUser;
}

export const ReportDashboardRoute: React.FC<IReportDashboardRouteProps> = ({
  context,
  currentUser,
}) => {
  const resolver = React.useMemo(() => new ReportRuntimeAccessResolver(context), [context]);
  const [access, setAccess] = React.useState<IReportRuntimeAccess>();
  const [error, setError] = React.useState<string>();
  const userEmail = currentUser.email || context.pageContext.user.email || "";

  React.useEffect(() => {
    let active = true;
    setAccess(undefined);
    setError(undefined);
    void resolver.resolve(userEmail)
      .then((resolved) => {
        if (active) setAccess(resolved);
      })
      .catch(() => {
        if (active) setError("REPORT_PERMISSION_UNAVAILABLE");
      });
    return () => { active = false; };
  }, [resolver, userEmail]);

  const reporting = React.useMemo(
    () => access?.can(REPORT_PERMISSION_ACTION_CODES.view)
      ? createReportServices(context, access)
      : undefined,
    [access, context],
  );
  if (!access && !error) {
    return <PageState kind="loading" message="Đang kiểm tra quyền truy cập báo cáo..." />;
  }
  if (error || !access?.can(REPORT_PERMISSION_ACTION_CODES.view)) {
    return <PageState kind="error" message="Bạn không có quyền truy cập báo cáo." />;
  }
  if (!reporting) {
    return <PageState kind="loading" message="Đang chuẩn bị báo cáo..." />;
  }
  return (
    <ReportDashboardPage
      access={access.savedViews}
      capabilities={access}
      services={reporting}
      buildOwnerEmail={userEmail}
    />
  );
};

export const usePlatformPageModule = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  runtime: TssRuntime,
): ITssPageModule<PlatformRouteKey> => {
  const { adm, mdm, platform, sla } = runtime;
  const triageOptions = React.useMemo(
    () =>
      sla.slaPolicies
        .filter((policy) => policy.isActive && policy.severityId !== undefined)
        .map((policy) => {
          const project = mdm.supportProjects.find(
            (candidate) => candidate.id === policy.supportProjectId,
          );
          return {
            key: `${policy.supportProjectId}:${policy.severityId}`,
            label: `${project ? `${project.code} · ${project.customerName}` : String(policy.supportProjectId)} · ${policy.severity}`,
            supportProjectId: policy.supportProjectId,
            severityId: policy.severityId as number,
            severity: policy.severity,
          };
        }),
    [mdm.supportProjects, sla.slaPolicies],
  );
  const assetOptions = React.useMemo(
    () =>
      mdm.assets.map((asset) => ({
        id: asset.id,
        label: `${asset.assetCode} · ${asset.serialNumber}`,
        supportProjectId: asset.supportProjectId,
      })),
    [mdm.assets],
  );

  return React.useMemo(
    () => ({
      key: "platform",
      pages: {
        dashboard: (
          <ReportDashboardRoute context={context} currentUser={currentUser} />
        ),
        intakeRequest: (
          <IntakeRoutePage context={context} />
        ),
        tickets: (
          <ListPage access={adm.access} dataSource={platform.ticketDataSource} />
        ),
        ticketIntake: (
          <TicketCreateRoutePage
            dataSource={platform.ticketIntakeDataSource}
            initialValues={{
              summary: "",
              requesterEmail: currentUser.email,
              source: "Portal",
              severity: "Medium",
              supportProjectId: undefined,
            }}
            supportProjects={mdm.supportProjects
              .filter((project) => project.isActive)
              .map((project) => ({
                id: project.id,
                label: `${project.code} · ${project.customerName}`,
              }))}
          />
        ),
        ticketDetail: (
          <TicketDetailRoutePage
            dataSource={platform.ticketDataSource.forAccess(adm.access)}
            workflowActionFactory={(ticketId) => ({
              triageOptions,
              categoryOptions: mdm.supportCategories
                .filter((category) => category.isActive)
                .map((category) => ({
                  id: category.id,
                  label: `${category.code} · ${category.name}`,
                })),
              assetOptions,
              onTriage: (selection) =>
                platform.ticketCommands.triage({
                  ticketId,
                  actor: adm.access,
                  ...selection,
                }),
              onAssign: (assigneeEmail) =>
                platform.ticketCommands.assign({
                  ticketId,
                  actor: adm.access,
                  assigneeEmail,
                }),
              onChangeStatus: (status) =>
                platform.ticketCommands.changeStatus({
                  ticketId,
                  actor: adm.access,
                  status,
                }),
              onResolve: (resolutionSummary) =>
                platform.ticketCommands.resolve({
                  ticketId,
                  actor: adm.access,
                  resolutionSummary,
                }),
              onClose: (closureEvidence) =>
                platform.ticketCommands.close({
                  ticketId,
                  actor: adm.access,
                  closureEvidence,
                }),
            })}
            rmaOpenActionFactory={() => ({
              getOriginalSerialNumber: (assetId) =>
                mdm.assets.find((asset) => asset.id === assetId)?.serialNumber,
              onOpen: (
                ticketId,
                assetId,
                originalSerialNumber,
                vendorCaseReference,
              ) =>
                platform.operationsRuntime.openRma({
                  ticketId,
                  assetId,
                  originalSerialNumber,
                  vendorCaseReference,
                }),
            })}
          />
        ),
        onCall: (
          <OnCallPage
            rotations={platform.operationsRuntime.onCallRotations}
            onSaveRotation={platform.operationsRuntime.saveOnCallRotation}
          />
        ),
      },
    }),
    [
      adm.access,
      assetOptions,
      context,
      currentUser.email,
      mdm.assets,
      mdm.supportCategories,
      mdm.supportProjects,
      platform.operationsRuntime,
      platform.ticketCommands,
      platform.ticketDataSource,
      platform.ticketIntakeDataSource,
      triageOptions,
    ],
  );
};
