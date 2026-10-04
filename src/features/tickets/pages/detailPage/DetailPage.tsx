import * as React from "react";

import { InlineAlert } from "@core/ui/InlineAlert";
import { PageState } from "@core/ui/page/PageState";
import { getAllowedTktTransitions } from "../../services/policies/TicketTransitionPolicy";
import type { ITicketResolutionContent, ITicketWorklogInput, TktStatus } from "../../contracts/ITicketContracts";

import { TicketDetailSummary } from "../../components/TicketDetailSummary/TicketDetailSummary";
import { TicketTimeline } from "../../components/TicketTimeline/TicketTimeline";
import { TicketWorkflowActions, type ITicketWorkflowActionsProps } from "../../components/TicketWorkflowActions/TicketWorkflowActions";
import type { TicketManualMilestone } from "../../components/TicketActionPanel/TicketMilestoneForm";
import type { TicketActionType } from "../../components/TicketActionPanel/TicketActionPanel";
import type { ITicketScopeCorrectionValues } from "../../components/TicketActionPanel/TicketScopeCorrectionForm";
import type { IUpdateTicketMetadataValues } from "../../components/TicketActionPanel/TicketMetadataEditForm";
import type { ITicket } from "../../models/ITicket";
import { useTicketDetailVM, type ITicketDetailDataSource } from "../../viewmodels/useTicketDetailVM";
import styles from "../../styles/DetailPage.module.scss";

export interface ITicketDetailPageProps {
  ticketId: number;
  dataSource: ITicketDetailDataSource;
  workflowActions?: Omit<ITicketWorkflowActionsProps, "ticket" | "isExecuting" | "availableStatuses">;
  initialAction?: TicketActionType;
  renderExtension?: (ticket: ITicket) => React.ReactNode;
  renderActionExtension?: (ticket: ITicket) => React.ReactNode;
  onBack?: () => void;
}

export const DetailPage: React.FC<ITicketDetailPageProps> = ({
  ticketId,
  dataSource,
  workflowActions,
  initialAction,
  renderExtension,
  renderActionExtension,
  onBack,
}) => {
  const vm = useTicketDetailVM({ ticketId, dataSource });

  if (vm.isLoading && !vm.ticket) return <PageState kind="loading" message="Đang tải phiếu yêu cầu..." />;
  if (vm.error && !vm.ticket) return <PageState action={{ label: "Thử lại", onClick: () => void vm.reload() }} kind="error" message={vm.error} />;
  if (!vm.ticket) return <PageState kind="empty" message="Không tìm thấy phiếu yêu cầu." />;

  const hasScopeCorrectionHandler = Boolean(workflowActions?.onCorrectScope || dataSource.correctScope);
  const hasUpdateMetadataHandler = Boolean(workflowActions?.onUpdateMetadata);

  return (
    <div className={styles.container}>
      <InlineAlert type="error" message={vm.error} />
      <InlineAlert type="warning" message={vm.slaSyncError} />
      <div className={styles.contentLayout}>
        <div className={styles.mainColumn}>
          <TicketDetailSummary
            onBack={onBack}
            ticket={vm.ticket}
            actions={workflowActions ? (
              <TicketWorkflowActions
                {...workflowActions}
                extraActions={renderActionExtension?.(vm.ticket)}
                capabilities={vm.capabilities}
                initialAction={initialAction}
                availableStatuses={getAllowedTktTransitions(vm.ticket.status as unknown as TktStatus)}
                isExecuting={vm.isRunningCommand}
                onBack={onBack}
                onAssign={workflowActions.onAssign && ((assigneeEmail) => vm.runCommand(async () => { await workflowActions.onAssign!(assigneeEmail); }))}
                onChangeStatus={workflowActions.onChangeStatus && ((status, note, waitingReason, expectedVersion) => vm.runCommand(async () => { await workflowActions.onChangeStatus!(status, note, waitingReason, expectedVersion || vm.ticket?.version); }))}
                onClose={workflowActions.onClose && ((closureNote, content, expectedVersion, formResponseId) => vm.runCommand(async () => { await workflowActions.onClose!(closureNote, content, expectedVersion || vm.ticket?.version, formResponseId); }))}
                onApprove={workflowActions.onApprove && ((note, expectedVersion, formResponseId) => vm.runCommand(async () => { await workflowActions.onApprove!(note, expectedVersion || vm.ticket?.version, formResponseId); }))}
                onReject={workflowActions.onReject && ((reason, expectedVersion) => vm.runCommand(async () => { await workflowActions.onReject!(reason, expectedVersion || vm.ticket?.version); }))}
                onReopen={workflowActions.onReopen && ((reason, expectedVersion) => vm.runCommand(async () => { await workflowActions.onReopen!(reason, expectedVersion || vm.ticket?.version); }))}
                onCancel={workflowActions.onCancel && ((reason, expectedVersion) => vm.runCommand(async () => { await workflowActions.onCancel!(reason, expectedVersion || vm.ticket?.version); }))}
                onEscalate={workflowActions.onEscalate && ((reason, expectedVersion, formResponseId) => vm.runCommand(async () => { await workflowActions.onEscalate!(reason, expectedVersion || vm.ticket?.version, formResponseId); }))}
                onWorklog={workflowActions.onWorklog && ((input: ITicketWorklogInput, expectedVersion) => vm.runCommand(async () => workflowActions.onWorklog!(input, expectedVersion || vm.ticket?.version)))}
                onUpdateResolutionContent={workflowActions.onUpdateResolutionContent && ((content, expectedVersion) => vm.runCommand(async () => { await workflowActions.onUpdateResolutionContent!(content, expectedVersion || vm.ticket?.version); }))}
                onMilestone={workflowActions.onMilestone && ((milestone: TicketManualMilestone, expectedVersion) => vm.runCommand(async () => { await workflowActions.onMilestone!(milestone, expectedVersion || vm.ticket?.version); }))}
                onCorrectScope={hasScopeCorrectionHandler ? ((values: ITicketScopeCorrectionValues, expectedVersion?: string) => vm.runCommand(async () => {
                  if (workflowActions.onCorrectScope) {
                    return workflowActions.onCorrectScope(values, expectedVersion || vm.ticket?.version);
                  }
                  if (!dataSource.correctScope) throw new Error("Luồng hiệu chỉnh phạm vi chưa được cấu hình.");
                  const result = await dataSource.correctScope(vm.ticket!.id, values, expectedVersion || vm.ticket?.version);
                  if (!result.ok) throw new Error(result.message || "Không thể hiệu chỉnh phạm vi Ticket.");
                  return { version: result.value?.version };
                })) : undefined}
                onUpdateMetadata={hasUpdateMetadataHandler ? ((values: IUpdateTicketMetadataValues, expectedVersion?: string) => vm.runCommand(async () => {
                  if (workflowActions?.onUpdateMetadata) {
                    await workflowActions.onUpdateMetadata(values, expectedVersion || vm.ticket?.version);
                    return;
                  }
                })) : undefined}
                onResolve={workflowActions.onResolve && ((content: ITicketResolutionContent, expectedVersion, closureFormResponseId) => vm.runCommand(async () => { await workflowActions.onResolve!(content, expectedVersion || vm.ticket?.version, closureFormResponseId); }))}
                onTriage={workflowActions.onTriage && ((selection) => vm.runCommand(async () => { await workflowActions.onTriage!(selection); }))}
                onSubmitTriage={workflowActions.onSubmitTriage && ((values, expectedVersion) => vm.runCommand(async () => { await workflowActions.onSubmitTriage!(values, expectedVersion || vm.ticket?.version); }))}
                onSubmitAssignment={workflowActions.onSubmitAssignment && ((values, expectedVersion) => vm.runCommand(async () => workflowActions.onSubmitAssignment!(values, expectedVersion || vm.ticket?.version)))}
                ticket={vm.ticket}
              />
            ) : undefined}
          />
          {renderExtension?.(vm.ticket)}
        </div>
        <div className={styles.sideColumn}>
          <TicketTimeline
            canCorrectWorklog={Boolean(vm.capabilities?.canCorrectWorklog)}
            events={vm.events}
            formResponse={vm.formResponse}
            formResponseError={vm.formResponseError}
            formResponseId={vm.ticket.closureFormResponseId}
            onRetryFormResponse={() => void vm.reload()}
            onCorrectWorklog={workflowActions?.onCorrectWorklog
              ? ((sourceActivityId, input, reason) => vm.runCommand(async () => workflowActions.onCorrectWorklog!(sourceActivityId, input, reason)))
              : undefined}
            onRetryWorklogAttachments={workflowActions?.onRetryWorklogAttachments
              ? ((activityId, attachments) => vm.runCommand(async () => workflowActions.onRetryWorklogAttachments!(activityId, attachments)))
              : undefined}
          />
        </div>
      </div>
    </div>
  );
};
