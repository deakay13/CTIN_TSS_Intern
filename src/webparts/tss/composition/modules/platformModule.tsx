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
import type { ISupportAccess } from "@features/supportAccess";
import type {
  ITicketCommandResult,
  ITicketCommandService,
  TktWaitingReason,
} from "@features/tickets/contracts/ITicketContracts";
import type { TicketManualMilestone } from "@features/tickets/components/TicketActionPanel/TicketMilestoneForm";
import { resolveTicketWorkbenchAccess } from "@features/tickets/adapters/TicketWorkbenchRbacBypass";
import { TicketCreateRoutePage } from "@features/tickets/pages/createPage/TicketCreateRoutePage";
import { TicketDetailRoutePage } from "@features/tickets/pages/detailPage/TicketDetailRoutePage";
import { ListPage } from "@features/tickets/pages/listPage/ListPage";
import { IntakeRoutePage } from "@features/intakeRequest";
import type { IAsset } from "@features/supportCatalog";
import type { ITssPageModule } from "../combineTssPageModules";

const assertTicketCommand = <T,>(result: ITicketCommandResult<T>): void => {
  if (!result.ok) {
    throw new Error(result.message || result.code || "Ticket command failed.");
  }
};

/** TKT composition uses the canonical SharePoint runtime actor and commands. */
export const usePlatformPageModule = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  runtime: TssRuntime,
): ITssPageModule<PlatformRouteKey> => {
  const { mdm, platform } = runtime;
  const reportRuntimeAccess = React.useMemo(
    () => createUnavailableReportRuntimeAccess(currentUser.email),
    [currentUser.email],
  );
  const reporting = React.useMemo(
    () => createReportServices(context, reportRuntimeAccess),
    [context, reportRuntimeAccess],
  );

  const queueDataSource = platform.ticketQueueAdapter;
  const createDataSource = platform.ticketCreateAdapter;
  const detailDataSource = platform.ticketDetailAdapter;
  const ticketUiRuntime = platform.ticketUiRuntime;
  const rawTicketCommands = ticketUiRuntime.commandService;
  const ticketCommands = React.useMemo(() => ({
    triage: async (input: Parameters<ITicketCommandService["triage"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.triage(input));
    },
    assign: async (input: Parameters<ITicketCommandService["assign"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.assign(input));
    },
    changeStatus: async (input: Parameters<ITicketCommandService["changeStatus"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.changeStatus(input));
    },
    resolve: async (input: Parameters<ITicketCommandService["resolve"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.resolve(input));
    },
    close: async (input: Parameters<ITicketCommandService["close"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.close(input));
    },
    approveResolution: async (input: Parameters<ITicketCommandService["approveResolution"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.approveResolution(input));
    },
    rejectResolution: async (input: Parameters<ITicketCommandService["rejectResolution"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.rejectResolution(input));
    },
    reopen: async (input: Parameters<ITicketCommandService["reopen"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.reopen(input));
    },
    cancel: async (input: Parameters<ITicketCommandService["cancel"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.cancel(input));
    },
    recordWorklog: async (input: Parameters<ITicketCommandService["recordWorklog"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.recordWorklog(input));
    },
    recordMilestone: async (input: Parameters<ITicketCommandService["recordMilestone"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.recordMilestone(input));
    },
  }), [rawTicketCommands]);
  const ticketActor = ticketUiRuntime.actor;
  const ticketAccessFromRuntime: ISupportAccess = ("ticketAccess" in platform && platform.ticketAccess) || {
    email: "",
    displayName: "",
    isActive: false,
    roles: [],
    permittedRegions: [],
    permittedSupportProjectIds: [],
    skillIds: [],
  };
  const ticketAccess = resolveTicketWorkbenchAccess(ticketAccessFromRuntime, currentUser);
  const commandMeta = (correlationId: string, expectedVersion?: string) => ({
    actor: ticketActor,
    occurredAt: new Date(),
    correlationId,
    expectedVersion,
  });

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
        intakeRequest: <IntakeRoutePage />,
        tickets: (
          <ListPage
            access={ticketAccess}
            dataSource={queueDataSource}
            actionPanelProps={{
              catalogAdapter: platform.ticketCatalogAdapter,
              onSubmitTriage: async (ticketId, values, expectedVersion) => {
                await ticketCommands.triage({
                  ticketId: Number(ticketId),
                  ...commandMeta(`tkt-triage-${ticketId}-${Date.now()}`, expectedVersion),
                  severityId: Number(values.severityId),
                  ticketType: values.ticketType,
                  priority: values.priority || undefined,
                  assignedTeamId: Number(values.selectedTeamCode) || undefined,
                  reason: values.routingOverrideReason || undefined,
                });
              },
              onSubmitAssignment: async (ticketId, values, expectedVersion) => {
                await ticketCommands.assign({
                  ticketId: Number(ticketId),
                  ...commandMeta(`tkt-assign-${ticketId}-${Date.now()}`, expectedVersion),
                  teamId: Number(values.assignedTeamId),
                  assigneeId: String(values.primaryAssigneeId),
                  collaboratorIds: values.collaboratorIds.map((id) => String(id)),
                  reason: values.teamChangeReason || undefined,
                });
              },
              onChangeStatus: async (ticketId, status, note, waitingReason, expectedVersion) => {
                await ticketCommands.changeStatus({
                  ticketId: Number(ticketId),
                  ...commandMeta(`tkt-status-${ticketId}-${Date.now()}`, expectedVersion),
                  status,
                  reason: note,
                  waitingReason: waitingReason ? waitingReason as TktWaitingReason : undefined,
                });
              },
              onResolve: async (ticketId, resolutionSummary, rootCauseCode, expectedVersion) => {
                await ticketCommands.resolve({
                  ticketId: Number(ticketId),
                  ...commandMeta(`tkt-resolve-${ticketId}-${Date.now()}`, expectedVersion),
                  resolutionSummary,
                  rootCauseCode: rootCauseCode || undefined,
                });
              },
              onCloseTicket: async (ticketId, closureNote, expectedVersion) => {
                await ticketCommands.close({
                  ticketId: Number(ticketId),
                  ...commandMeta(`tkt-close-${ticketId}-${Date.now()}`, expectedVersion),
                  reason: closureNote || undefined,
                });
              },
              onApprove: async (ticketId, note, expectedVersion) => {
                await ticketCommands.approveResolution({
                  ticketId: Number(ticketId),
                  ...commandMeta(`tkt-approve-${ticketId}-${Date.now()}`, expectedVersion),
                  reason: note || undefined,
                });
              },
              onReject: async (ticketId, reason, expectedVersion) => {
                await ticketCommands.rejectResolution({
                  ticketId: Number(ticketId),
                  ...commandMeta(`tkt-reject-${ticketId}-${Date.now()}`, expectedVersion),
                  reason,
                });
              },
              onReopen: async (ticketId, reason, expectedVersion) => {
                await ticketCommands.reopen({
                  ticketId: Number(ticketId),
                  ...commandMeta(`tkt-reopen-${ticketId}-${Date.now()}`, expectedVersion),
                  reason,
                });
              },
              onCancel: async (ticketId, reason, expectedVersion) => {
                await ticketCommands.cancel({
                  ticketId: Number(ticketId),
                  ...commandMeta(`tkt-cancel-${ticketId}-${Date.now()}`, expectedVersion),
                  reason,
                });
              },
              onWorklog: async (ticketId, content, durationMinutes, expectedVersion) => {
                await ticketCommands.recordWorklog({
                  ticketId: Number(ticketId),
                  ...commandMeta(`tkt-worklog-${ticketId}-${Date.now()}`, expectedVersion),
                  content,
                  durationMinutes,
                });
              },
              onMilestone: async (ticketId, milestone: TicketManualMilestone, expectedVersion) => {
                await ticketCommands.recordMilestone({
                  ticketId: Number(ticketId),
                  ...commandMeta(`tkt-milestone-${ticketId}-${Date.now()}`, expectedVersion),
                  milestone,
                });
              },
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
              onSubmitTriage: async (values, expectedVersion) => {
                await ticketCommands.triage({
                  ticketId,
                  ...commandMeta(`tkt-triage-${ticketId}-${Date.now()}`, expectedVersion),
                  severityId: Number(values.severityId),
                  ticketType: values.ticketType,
                  priority: values.priority || undefined,
                  assignedTeamId: Number(values.selectedTeamCode) || undefined,
                  reason: values.routingOverrideReason || undefined,
                });
              },
              onSubmitAssignment: async (values, expectedVersion) => {
                await ticketCommands.assign({
                  ticketId,
                  ...commandMeta(`tkt-assign-${ticketId}-${Date.now()}`, expectedVersion),
                  teamId: Number(values.assignedTeamId),
                  assigneeId: String(values.primaryAssigneeId),
                  collaboratorIds: values.collaboratorIds.map((id) => String(id)),
                  reason: values.teamChangeReason || undefined,
                });
              },
              onChangeStatus: async (status, note, waitingReason, expectedVersion) => {
                await ticketCommands.changeStatus({
                  ticketId,
                  ...commandMeta(`tkt-status-${ticketId}-${Date.now()}`, expectedVersion),
                  status,
                  reason: note,
                  waitingReason: waitingReason ? waitingReason as TktWaitingReason : undefined,
                });
              },
              onResolve: async (resolutionSummary, rootCauseCode, expectedVersion) => {
                await ticketCommands.resolve({
                  ticketId,
                  ...commandMeta(`tkt-resolve-${ticketId}-${Date.now()}`, expectedVersion),
                  resolutionSummary,
                  rootCauseCode: rootCauseCode || undefined,
                });
              },
              onClose: async (closureNote, expectedVersion) => {
                await ticketCommands.close({
                  ticketId,
                  ...commandMeta(`tkt-close-${ticketId}-${Date.now()}`, expectedVersion),
                  reason: closureNote || undefined,
                });
              },
              onApprove: async (note, expectedVersion) => {
                await ticketCommands.approveResolution({
                  ticketId,
                  ...commandMeta(`tkt-approve-${ticketId}-${Date.now()}`, expectedVersion),
                  reason: note || undefined,
                });
              },
              onReject: async (reason, expectedVersion) => {
                await ticketCommands.rejectResolution({
                  ticketId,
                  ...commandMeta(`tkt-reject-${ticketId}-${Date.now()}`, expectedVersion),
                  reason,
                });
              },
              onReopen: async (reason, expectedVersion) => {
                await ticketCommands.reopen({
                  ticketId,
                  ...commandMeta(`tkt-reopen-${ticketId}-${Date.now()}`, expectedVersion),
                  reason,
                });
              },
              onCancel: async (reason, expectedVersion) => {
                await ticketCommands.cancel({
                  ticketId,
                  ...commandMeta(`tkt-cancel-${ticketId}-${Date.now()}`, expectedVersion),
                  reason,
                });
              },
              onWorklog: async (content, durationMinutes, expectedVersion) => {
                await ticketCommands.recordWorklog({
                  ticketId,
                  ...commandMeta(`tkt-worklog-${ticketId}-${Date.now()}`, expectedVersion),
                  content,
                  durationMinutes,
                });
              },
              onMilestone: async (milestone: TicketManualMilestone, expectedVersion) => {
                await ticketCommands.recordMilestone({
                  ticketId,
                  ...commandMeta(`tkt-milestone-${ticketId}-${Date.now()}`, expectedVersion),
                  milestone,
                });
              },
            })}
            rmaOpenActionFactory={() => ({
              getOriginalSerialNumber: (assetId) =>
                (mdm.assets as IAsset[]).find((asset) => asset.id === assetId)?.serialNumber,
              onOpen: (ticketId, assetId, originalSerialNumber, vendorCaseReference) =>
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
      currentUser.displayName,
      currentUser.email,
      createDataSource,
      detailDataSource,
      mdm.assets,
      platform,
      queueDataSource,
      reporting,
      reportRuntimeAccess.savedViews,
      ticketAccess,
      ticketActor,
      ticketCommands,
      ticketUiRuntime,
    ],
  );
};
