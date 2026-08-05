import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { PlatformRouteKey } from "@core/config/tssRoutes/modules/platformRoutes";
import type { ICurrentUser } from "@core/models";
import { OnCallPage } from "@features/onCall";
import {
  createReportServices,
  createUnavailableReportRuntimeAccess,
  ReportDashboardPage,
} from "@features/reporting";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import { TicketCreateRoutePage } from "@features/tickets/pages/createPage/TicketCreateRoutePage";
import { TicketDetailRoutePage } from "@features/tickets/pages/detailPage/TicketDetailRoutePage";
import { ListPage } from "@features/tickets/pages/listPage/ListPage";
import { IntakeRoutePage } from "@features/intakeRequest";
import type { IAsset, ISupportCategory, ISupportProject } from "@features/supportCatalog";
import type { ITssPageModule } from "../combineTssPageModules";

export const usePlatformPageModule = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  runtime: TssRuntime,
): ITssPageModule<PlatformRouteKey> => {
  const { adm, mdm, platform, sla } = runtime;
  const reportRuntimeAccess = React.useMemo(
    () => createUnavailableReportRuntimeAccess(currentUser.email),
    [currentUser.email],
  );
  const reporting = React.useMemo(
    () => createReportServices(context, reportRuntimeAccess),
    [context, reportRuntimeAccess],
  );
  const triageOptions = React.useMemo(
    () =>
      sla.slaPolicies
        .filter((policy) => policy.isActive && policy.severityId !== undefined)
        .map((policy) => {
          const project = (mdm.supportProjects as ISupportProject[]).find(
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
      (mdm.assets as IAsset[]).map((asset) => ({
        id: asset.id,
        label: `${asset.assetCode} · ${asset.serialNumber}`,
        supportProjectId: asset.supportProjectId,
      })),
    [mdm.assets],
  );

  const queueDataSource = platform.ticketQueueAdapter;
  const createDataSource = platform.ticketCreateAdapter;
  const detailDataSource = platform.ticketDetailAdapter;

  return React.useMemo(
    () => ({
      key: "platform",
      pages: {
        dashboard: (
          <ReportDashboardPage
            access={reportRuntimeAccess.savedViews}
            services={reporting}
            buildOwnerEmail={currentUser.email}
          />
        ),
        intakeRequest: (
          <IntakeRoutePage />
        ),
        tickets: (
          <ListPage
            access={adm.access}
            dataSource={queueDataSource}
            actionPanelProps={{
              catalogAdapter: platform.ticketCatalogAdapter,
              triageOptions,
              categoryOptions: (mdm.supportCategories as ISupportCategory[])
                .filter((category) => category.isActive)
                .map((category) => ({
                  id: category.id,
                  label: `${category.code} · ${category.name}`,
                })),
              assetOptions,
              onTriage: (ticketId, selection) =>
                platform.ticketCommands.triage({
                  ticketId,
                  actor: adm.access,
                  ...selection,
                }),
              onAssign: (ticketId, assigneeEmail) =>
                platform.ticketCommands.assign({
                  ticketId,
                  actor: adm.access,
                  assigneeEmail,
                }),
              onChangeStatus: (ticketId, status) =>
                platform.ticketCommands.changeStatus({
                  ticketId,
                  actor: adm.access,
                  status,
                }),
              onResolve: (ticketId, resolutionSummary) =>
                platform.ticketCommands.resolve({
                  ticketId,
                  actor: adm.access,
                  resolutionSummary,
                }),
              onCloseTicket: (ticketId, closureEvidence) =>
                platform.ticketCommands.close({
                  ticketId,
                  actor: adm.access,
                  closureEvidence,
                }),
            }}
          />
        ),
        ticketIntake: (
          <TicketCreateRoutePage
            catalogAdapter={platform.ticketCatalogAdapter}
            dataSource={createDataSource}
            initialValues={{
              summary: "",
              description: "",
              requesterName: currentUser.displayName || "",
              requesterEmail: currentUser.email || "",
              source: "Portal",
              customerId: undefined,
              supportProjectId: undefined,
              deviceId: undefined,
              serial: "",
              severityId: undefined,
              priority: undefined,
              ticketType: undefined,
            }}
          />
        ),
        ticketDetail: (
          <TicketDetailRoutePage
            dataSource={detailDataSource}
            workflowActionFactory={(ticketId) => ({
              triageOptions,
              categoryOptions: (mdm.supportCategories as ISupportCategory[])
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
                (mdm.assets as IAsset[]).find((asset) => asset.id === assetId)?.serialNumber,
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
      createDataSource,
      currentUser.email,
      detailDataSource,
      mdm.assets,
      mdm.supportCategories,
      mdm.supportProjects,
      platform.operationsRuntime,
      platform.ticketCatalogAdapter,
      platform.ticketCommands,
      queueDataSource,
      reporting,
      reportRuntimeAccess.savedViews,
      triageOptions,
    ],
  );
};
