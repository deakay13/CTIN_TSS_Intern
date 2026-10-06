import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { PlatformRouteKey } from "@core/config/tssRoutes/modules/platformRoutes";
import type { ICurrentUser } from "@core/models";
import { AccessDenied } from "@core/ui/AccessDenied";
import { PageState } from "@core/ui/page/PageState";
import { formatSupportDataAccessMessage, toSupportDataAccessMessage } from "@features/supportCore";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import type {
  ITicketCommandResult,
  ITicketCommandService,
  ITicketWorklogInput,
  TktWaitingReason,
} from "@features/tickets/contracts/ITicketContracts";
import {
  TICKET_PERMISSION_ACTION_CODES,
  type ITicketRuntimeAccess,
  type TicketPermissionActionCode,
} from "@features/tickets/contracts/TicketAuthorization";
import type { TicketManualMilestone } from "@features/tickets/components/TicketActionPanel/TicketMilestoneForm";
import { TicketCreateRoutePage } from "@features/tickets/pages/createPage/TicketCreateRoutePage";
import { TicketDetailRoutePage } from "@features/tickets/pages/detailPage/TicketDetailRoutePage";
import { ListPage } from "@features/tickets/pages/listPage/ListPage";
import { mapIntakeToTicketForm } from "@features/intakeRequest/helpers/intakeToTicketMapper";
import { IntakeRequestRepository } from "@features/intakeRequest/repositories/IntakeRequestRepository";
import { IntakeCommandRepository } from "@features/intakeRequest/repositories/IntakeCommandRepository";
import IntakeAttachmentRepository from "@features/intakeRequest/repositories/IntakeAttachmentRepository";
import IntakeLogRepository from "@features/intakeRequest/repositories/IntakeLogRepository";
import IntakeService from "@features/intakeRequest/services/IntakeService";
import { TicketRmaExtension, type IRmaRuntime } from "@features/rma";
import type { ITssPageModule } from "../combineTssPageModules";
import { createIntakeEmailReplyRuntime } from
  "../intake/createIntakeEmailReplyRuntime";
import { TicketIntakeEmailReplyExtension } from
  "../intake/TicketIntakeEmailReplyExtension";
import { createTicketCommunicationRuntime } from
  "../ticketCommunication/createTicketCommunicationRuntime";
import { TicketDetailCommunicationExtension } from
  "../ticketCommunication/TicketDetailCommunicationExtension";
import { RmaVendorCommunicationAdapter } from "../rma/RmaVendorCommunicationAdapter";

type TktRouteKey = Extract<PlatformRouteKey, "tickets" | "ticketDetail" | "ticketIntake">;

interface ITicketAccessGateProps {
  readonly access?: ITicketRuntimeAccess;
  readonly loading?: boolean;
  readonly error?: string;
  readonly action: TicketPermissionActionCode;
  readonly children: React.ReactNode;
}

export const TicketAccessGate: React.FC<ITicketAccessGateProps> = ({ access, loading, error, action, children }) => {
  if (loading || !access) {
    if (loading) return <PageState kind="loading" message="Đang kiểm tra quyền truy cập phiếu yêu cầu..." />;
    return (
      <PageState
        kind="error"
        message={toSupportDataAccessMessage(
          error,
          "Không thể xác định quyền truy cập phiếu yêu cầu.",
          "Phiếu hỗ trợ kỹ thuật",
        )}
      />
    );
  }
  if (!access.canAction(action)) {
    return (
      <AccessDenied
        resourceCode="TKT"
        message={formatSupportDataAccessMessage("Phiếu hỗ trợ kỹ thuật")}
      />
    );
  }
  return <>{children}</>;
};

const assertTicketCommand = <T,>(result: ITicketCommandResult<T>): string | undefined => {
  if (!result.ok) {
    const technicalMessage = result.message || result.code || "Ticket command failed.";
    // Preserve the domain reason until the UI boundary maps it once. Mapping
    // here would turn unknown technical messages into a generic error too early.
    throw new Error(technicalMessage);
  }
  return result.warning;
};

/** Owner: TKT. Composes only Ticket List, Create and Detail routes. */
export const useTktPageModule = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  runtime: TssRuntime,
  rmaRuntime: IRmaRuntime,
): ITssPageModule<TktRouteKey> => {
  const { platform } = runtime;
  const ticketUiRuntime = platform.ticketUiRuntime;
  const emailReplyRuntime = React.useMemo(
    () => createIntakeEmailReplyRuntime(context, runtime.frm),
    [context, runtime.frm],
  );
  const communicationRuntime = React.useMemo(
    () => createTicketCommunicationRuntime(context, currentUser, rmaRuntime, ticketUiRuntime),
    [context, currentUser, rmaRuntime, ticketUiRuntime],
  );
  React.useEffect(() => {
    if (!(rmaRuntime.communication instanceof RmaVendorCommunicationAdapter)) return undefined;
    rmaRuntime.communication.setApi(communicationRuntime.readApi);
    return () => rmaRuntime.communication instanceof RmaVendorCommunicationAdapter
      ? rmaRuntime.communication.setApi(undefined)
      : undefined;
  }, [communicationRuntime.readApi, rmaRuntime]);
  const queueDataSource = platform.ticketQueueAdapter;
  const createDataSource = platform.ticketCreateAdapter;
  const detailDataSource = platform.ticketDetailAdapter;
  const rawTicketCommands = ticketUiRuntime.commandService;
  const ticketCommands = React.useMemo(() => ({
    triage: async (input: Parameters<ITicketCommandService["triage"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.triage(input));
    },
    assign: async (input: Parameters<ITicketCommandService["assign"]>[0]): Promise<{ warning?: string; version?: string }> => {
      const result = await rawTicketCommands.assign(input);
      return { warning: assertTicketCommand(result), version: result.value?.version };
    },
    changeStatus: async (input: Parameters<ITicketCommandService["changeStatus"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.changeStatus(input));
    },
    approveWaiting: async (input: Parameters<ITicketCommandService["approveWaiting"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.approveWaiting(input));
    },
    rejectWaiting: async (input: Parameters<ITicketCommandService["rejectWaiting"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.rejectWaiting(input));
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
    recordWorklog: async (input: Parameters<ITicketCommandService["recordWorklog"]>[0]): Promise<string | undefined> => {
      return assertTicketCommand(await rawTicketCommands.recordWorklog(input));
    },
    correctWorklog: async (input: Parameters<ITicketCommandService["correctWorklog"]>[0]): Promise<string | undefined> => {
      return assertTicketCommand(await rawTicketCommands.correctWorklog(input));
    },
    retryWorklogAttachments: async (input: Parameters<ITicketCommandService["retryWorklogAttachments"]>[0]): Promise<string | undefined> => {
      return assertTicketCommand(await rawTicketCommands.retryWorklogAttachments(input));
    },
    updateResolutionContent: async (input: Parameters<ITicketCommandService["updateResolutionContent"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.updateResolutionContent(input));
    },
    correctScope: async (input: Parameters<ITicketCommandService["correctScope"]>[0]): Promise<{ version?: string }> => {
      const result = await rawTicketCommands.correctScope(input);
      assertTicketCommand(result);
      return { version: result.value?.version };
    },
    updateMetadata: async (input: Parameters<ITicketCommandService["updateMetadata"]>[0]): Promise<{ warning?: string; version?: string }> => {
      const result = await rawTicketCommands.updateMetadata(input);
      return { warning: assertTicketCommand(result), version: result.value?.version };
    },
    recordMilestone: async (input: Parameters<ITicketCommandService["recordMilestone"]>[0]): Promise<void> => {
      assertTicketCommand(await rawTicketCommands.recordMilestone(input));
    },
  }), [rawTicketCommands]);

  const ticketActor = ticketUiRuntime.actor;
  const ticketAccess = ticketUiRuntime.access;
  const ticketAccessLoading = "ticketAccessLoading" in platform ? Boolean(platform.ticketAccessLoading) : false;
  const ticketAccessError = "ticketAccessError" in platform ? platform.ticketAccessError : undefined;
  const commandMeta = (correlationId: string, expectedVersion?: string) => ({
    actor: ticketActor,
    occurredAt: new Date(),
    correlationId,
    expectedVersion,
  });

  const intakeIntegration = React.useMemo(() => {
    const requestRepo = new IntakeRequestRepository(context);
    const commandRepo = new IntakeCommandRepository(requestRepo);
    const attachmentRepo = new IntakeAttachmentRepository(context);
    const logRepo = new IntakeLogRepository(context);
    const service = new IntakeService(requestRepo, commandRepo, attachmentRepo, logRepo);

    return {
      load: async (id: number) => {
        const intake = await service.getIntakeForConversion(id);
        if (!intake) return undefined;
        const sharePointIntakeId = await commandRepo.ensureSharePointIntake(intake);
        const initialValues = mapIntakeToTicketForm(intake);
        console.info("[TKT_INTAKE_CREATE_MAPPING]", JSON.stringify({
          event: "TKT_INTAKE_CREATE_MAPPING",
          requestedIntakeId: id,
          intakeId: intake.id,
          sharePointIntakeId,
          suggestedScope: {
            customerId: intake.suggestedCustomerRawId,
            projectId: intake.suggestedProjectRawId,
            deviceId: intake.suggestedDeviceRawId,
            serial: intake.suggestedSerial,
          },
          mappedTicketScope: {
            customerId: initialValues.customerId,
            projectId: initialValues.supportProjectId,
            deviceId: initialValues.deviceId,
            serial: initialValues.serial,
          },
        }));
        return {
          id: sharePointIntakeId,
          status: intake.status,
          confirmedTicketId: intake.confirmedTicketId || intake.convertedTicketId,
          initialValues,
        };
      },
      markConverted: (intakeId: number, ticketId: number) =>
        commandRepo.updateIntake(intakeId, { Status: "Confirmed", ConfirmedTicketIdId: ticketId, IsReply: false }),
    };
  }, [context]);
  const loadCreatedTicket = React.useCallback(
    (ticketId: number) => detailDataSource.loadTicket(ticketId),
    [detailDataSource],
  );

  return React.useMemo(
    () => ({
      key: "platform",
      pages: {
        tickets: (
          <TicketAccessGate
            access={ticketAccess}
            loading={ticketAccessLoading}
            error={ticketAccessError}
            action={TICKET_PERMISSION_ACTION_CODES.read}
          >
            <ListPage
              access={ticketAccess as ITicketRuntimeAccess}
              dataSource={queueDataSource}
              renderActionExtension={(ticket) => (
                <TicketRmaExtension ticketId={ticket.id} ticketStatus={ticket.status} runtime={rmaRuntime} />
              )}
              actionPanelProps={{
                catalogAdapter: platform.ticketCatalogAdapter,
                routingAdapter: platform.ticketRoutingAdapter,
                closureFormGateway: ticketUiRuntime.closureFormGateway,
                onSubmitTriage: async (ticketId, values, expectedVersion) => {
                  await ticketCommands.triage({
                    ticketId: Number(ticketId),
                    ...commandMeta(`tkt-triage-${ticketId}-${Date.now()}`, expectedVersion),
                    severityId: Number(values.severityId),
                    ticketType: values.ticketType,
                    priority: values.priority || undefined,
                  });
                },
                onSubmitAssignment: async (ticketId, values, expectedVersion) => {
                  return ticketCommands.assign({
                    ticketId: Number(ticketId),
                    ...commandMeta(`tkt-assign-${ticketId}-${Date.now()}`, expectedVersion),
                    teamId: Number(values.assignedTeamId),
                    assigneeId: String(values.primaryAssigneeId),
                    collaboratorIds: values.collaboratorIds.map(String),
                    reason: values.teamChangeReason || undefined,
                    routingRegion: values.routingRegion,
                    assigneeRegion: values.assigneeRegion,
                    routingProjectKey: values.routingProjectKey,
                    routingDomainKey: values.routingDomainKey,
                    routingSpecializationKey: values.routingSpecializationKey,
                    routingTechnologyKey: values.routingTechnologyKey,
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
                onApproveWaiting: async (ticketId, note, expectedVersion) => {
                  await ticketCommands.approveWaiting({
                    ticketId: Number(ticketId),
                    ...commandMeta(`tkt-wait-approve-${ticketId}-${Date.now()}`, expectedVersion),
                    note,
                  });
                },
                onRejectWaiting: async (ticketId, reason, expectedVersion) => {
                  await ticketCommands.rejectWaiting({
                    ticketId: Number(ticketId),
                    ...commandMeta(`tkt-wait-reject-${ticketId}-${Date.now()}`, expectedVersion),
                    note: reason,
                  });
                },
                onResolve: async (ticketId, content, expectedVersion, closureFormResponseId) => {
                  await ticketCommands.resolve({
                    ticketId: Number(ticketId),
                    ...commandMeta(`tkt-resolve-${ticketId}-${Date.now()}`, expectedVersion),
                    ...content,
                    resolution: content.resolution || "",
                    closureFormResponseId: Number(closureFormResponseId),
                  });
                },
                onUpdateResolutionContent: async (ticketId, content, expectedVersion) => {
                  await ticketCommands.updateResolutionContent({
                    ticketId: Number(ticketId),
                    ...commandMeta(`tkt-resolution-content-${ticketId}-${Date.now()}`, expectedVersion),
                    ...content,
                  });
                },
                onCorrectScope: async (ticketId, values, expectedVersion) => ticketCommands.correctScope({
                  ticketId: Number(ticketId),
                  ...commandMeta(`tkt-scope-correction-${ticketId}-${Date.now()}`, expectedVersion),
                  ...values,
                }),
                onCloseTicket: async (ticketId, closureNote, content, expectedVersion, formResponseId) => {
                  await ticketCommands.close({
                    ticketId: Number(ticketId),
                    ...commandMeta(`tkt-close-${ticketId}-${Date.now()}`, expectedVersion),
                    reason: closureNote || undefined,
                    formResponseId,
                    ...content,
                  });
                },
                onApprove: async (ticketId, note, expectedVersion, formResponseId) => {
                  await ticketCommands.approveResolution({
                    ticketId: Number(ticketId),
                    ...commandMeta(`tkt-approve-${ticketId}-${Date.now()}`, expectedVersion),
                    reason: note || undefined,
                    formResponseId,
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
                onWorklog: async (ticketId, input: ITicketWorklogInput, expectedVersion) => {
                  return ticketCommands.recordWorklog({
                    ticketId: Number(ticketId),
                    ...commandMeta(`tkt-worklog-${ticketId}-${Date.now()}`, expectedVersion),
                    ...input,
                  });
                },
                onMilestone: async (ticketId, milestone: TicketManualMilestone, expectedVersion) => {
                  await ticketCommands.recordMilestone({
                    ticketId: Number(ticketId),
                    ...commandMeta(`tkt-milestone-${ticketId}-${Date.now()}`, expectedVersion),
                    milestone,
                  });
                },
                onUpdateMetadata: async (ticketId, values, expectedVersion) => {
                  return ticketCommands.updateMetadata({
                    ticketId: Number(ticketId),
                    ...commandMeta(`tkt-metadata-update-${ticketId}-${Date.now()}`, expectedVersion),
                    ...values,
                  });
                },
              }}
            />
          </TicketAccessGate>
        ),
        ticketIntake: (
          <TicketAccessGate
            access={ticketAccess}
            loading={ticketAccessLoading}
            error={ticketAccessError}
            action={TICKET_PERMISSION_ACTION_CODES.create}
          >
            <TicketCreateRoutePage
              catalogAdapter={platform.ticketCatalogAdapter}
              routingAdapter={platform.ticketRoutingAdapter}
              dataSource={createDataSource}
              intakeLoader={intakeIntegration.load}
              createdTicketLoader={loadCreatedTicket}
              recoveryScope={`${context.pageContext.web.absoluteUrl}|${currentUser.email.toLowerCase()}`}
              initialValues={{
                summary: "",
                description: "",
                requesterName: "",
                requesterEmail: "",
                source: "Email",
                customerId: undefined,
                supportProjectId: undefined,
                deviceId: undefined,
                serial: "",
                severityId: undefined,
                priority: undefined,
                ticketType: undefined,
              }}
              onIntakeConverted={async (intakeId, ticketId) => {
                await intakeIntegration.markConverted(intakeId, ticketId);
              }}
            />
          </TicketAccessGate>
        ),
        ticketDetail: (
          <TicketAccessGate
            access={ticketAccess}
            loading={ticketAccessLoading}
            error={ticketAccessError}
            action={TICKET_PERMISSION_ACTION_CODES.read}
          >
            <TicketDetailRoutePage
              dataSource={detailDataSource}
              renderActionExtension={(ticket) => (
                <TicketRmaExtension ticketId={ticket.id} ticketStatus={ticket.status} runtime={rmaRuntime} />
              )}
              renderExtension={(ticket) => (
                <>
                  <TicketIntakeEmailReplyExtension
                    ticket={ticket}
                    runtime={emailReplyRuntime}
                  />
                  <TicketDetailCommunicationExtension
                    ticket={ticket}
                    runtime={communicationRuntime.ui}
                  />
                </>
              )}
              workflowActionFactory={(ticketId) => ({
                catalogAdapter: platform.ticketCatalogAdapter,
                routingAdapter: platform.ticketRoutingAdapter,
                onSubmitTriage: async (values, expectedVersion) => ticketCommands.triage({
                  ticketId,
                  ...commandMeta(`tkt-triage-${ticketId}-${Date.now()}`, expectedVersion),
                  severityId: Number(values.severityId),
                  ticketType: values.ticketType,
                  priority: values.priority || undefined,
                }),
              onSubmitAssignment: async (values, expectedVersion) => ticketCommands.assign({
                ticketId,
                ...commandMeta(`tkt-assign-${ticketId}-${Date.now()}`, expectedVersion),
                teamId: Number(values.assignedTeamId),
                assigneeId: String(values.primaryAssigneeId),
                collaboratorIds: values.collaboratorIds.map(String),
                reason: values.teamChangeReason || undefined,
                routingRegion: values.routingRegion,
                assigneeRegion: values.assigneeRegion,
                routingProjectKey: values.routingProjectKey,
                routingDomainKey: values.routingDomainKey,
                routingSpecializationKey: values.routingSpecializationKey,
                routingTechnologyKey: values.routingTechnologyKey,
              }),
              onChangeStatus: async (status, note, waitingReason, expectedVersion) => ticketCommands.changeStatus({
                ticketId,
                ...commandMeta(`tkt-status-${ticketId}-${Date.now()}`, expectedVersion),
                status,
                reason: note,
                waitingReason: waitingReason ? waitingReason as TktWaitingReason : undefined,
              }),
              onApproveWaiting: async (note, expectedVersion) => ticketCommands.approveWaiting({
                ticketId,
                ...commandMeta(`tkt-wait-approve-${ticketId}-${Date.now()}`, expectedVersion),
                note,
              }),
              onRejectWaiting: async (reason, expectedVersion) => ticketCommands.rejectWaiting({
                ticketId,
                ...commandMeta(`tkt-wait-reject-${ticketId}-${Date.now()}`, expectedVersion),
                note: reason,
              }),
              closureFormGateway: ticketUiRuntime.closureFormGateway,
              onResolve: async (content, expectedVersion, closureFormResponseId) => ticketCommands.resolve({
                ticketId,
                ...commandMeta(`tkt-resolve-${ticketId}-${Date.now()}`, expectedVersion),
                ...content,
                resolution: content.resolution || "",
                closureFormResponseId: Number(closureFormResponseId),
              }),
              onUpdateResolutionContent: async (content, expectedVersion) => ticketCommands.updateResolutionContent({
                ticketId,
                ...commandMeta(`tkt-resolution-content-${ticketId}-${Date.now()}`, expectedVersion),
                ...content,
              }),
              onCorrectScope: async (values, expectedVersion) => ticketCommands.correctScope({
                ticketId,
                ...commandMeta(`tkt-scope-correction-${ticketId}-${Date.now()}`, expectedVersion),
                ...values,
              }),
              onUpdateMetadata: async (values, expectedVersion) => ticketCommands.updateMetadata({
                ticketId,
                ...commandMeta(`tkt-metadata-update-${ticketId}-${Date.now()}`, expectedVersion),
                ...values,
              }),
              onClose: async (closureNote, content, expectedVersion, formResponseId) => ticketCommands.close({
                ticketId,
                ...commandMeta(`tkt-close-${ticketId}-${Date.now()}`, expectedVersion),
                reason: closureNote || undefined,
                formResponseId,
                ...content,
              }),
              onApprove: async (note, expectedVersion, formResponseId) => ticketCommands.approveResolution({
                ticketId,
                ...commandMeta(`tkt-approve-${ticketId}-${Date.now()}`, expectedVersion),
                reason: note || undefined,
                formResponseId,
              }),
              onReject: async (reason, expectedVersion) => ticketCommands.rejectResolution({
                ticketId,
                ...commandMeta(`tkt-reject-${ticketId}-${Date.now()}`, expectedVersion),
                reason,
              }),
              onReopen: async (reason, expectedVersion) => ticketCommands.reopen({
                ticketId,
                ...commandMeta(`tkt-reopen-${ticketId}-${Date.now()}`, expectedVersion),
                reason,
              }),
              onCancel: async (reason, expectedVersion) => ticketCommands.cancel({
                ticketId,
                ...commandMeta(`tkt-cancel-${ticketId}-${Date.now()}`, expectedVersion),
                reason,
              }),
              onWorklog: async (input: ITicketWorklogInput, expectedVersion) => ticketCommands.recordWorklog({
                ticketId,
                ...commandMeta(`tkt-worklog-${ticketId}-${Date.now()}`, expectedVersion),
                ...input,
              }),
              onCorrectWorklog: async (sourceActivityId, input, reason) => ticketCommands.correctWorklog({
                ticketId,
                sourceActivityId,
                ...commandMeta(`tkt-worklog-correction-${ticketId}-${sourceActivityId}-${Date.now()}`),
                correctionReason: reason,
                ...input,
              }),
              onRetryWorklogAttachments: async (activityId, attachments) => ticketCommands.retryWorklogAttachments({
                ticketId,
                activityId,
                attachments,
                ...commandMeta(`tkt-worklog-attachment-retry-${ticketId}-${activityId}-${Date.now()}`),
              }),
              onMilestone: async (milestone: TicketManualMilestone, expectedVersion) => ticketCommands.recordMilestone({
                ticketId,
                ...commandMeta(`tkt-milestone-${ticketId}-${Date.now()}`, expectedVersion),
                milestone,
              }),
              })}
            />
          </TicketAccessGate>
        ),
      },
    }),
    [
      createDataSource,
      communicationRuntime,
      currentUser.displayName,
      currentUser.email,
      detailDataSource,
      emailReplyRuntime,
      intakeIntegration,
      loadCreatedTicket,
      platform,
      queueDataSource,
      ticketAccess,
      ticketAccessError,
      ticketAccessLoading,
      ticketActor,
      ticketCommands,
      rmaRuntime,
    ],
  );
};
