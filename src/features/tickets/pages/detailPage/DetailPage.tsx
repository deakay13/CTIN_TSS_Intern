import * as React from "react";

import { InlineAlert } from "@core/ui/InlineAlert";
import { ActionButton } from "@core/ui/buttons";
import { PageState } from "@core/ui/page/PageState";
import { RmaCaseOpenForm } from "@features/assets";
import { getAllowedTktTransitions } from "../../services/policies/TicketTransitionPolicy";
import type { ITicketWorklogInput, TktStatus } from "../../contracts/ITicketContracts";

import { TicketDetailSummary } from "../../components/TicketDetailSummary/TicketDetailSummary";
import { TicketTimeline } from "../../components/TicketTimeline/TicketTimeline";
import { TicketWorkflowActions, type ITicketWorkflowActionsProps } from "../../components/TicketWorkflowActions/TicketWorkflowActions";
import type { TicketManualMilestone } from "../../components/TicketActionPanel/TicketMilestoneForm";
import type { ITicketScopeCorrectionValues } from "../../components/TicketActionPanel/TicketScopeCorrectionForm";
import type { ITicket } from "../../models/ITicket";
import { useTicketDetailVM, type ITicketDetailDataSource } from "../../viewmodels/useTicketDetailVM";

export interface ITicketDetailPageProps {
  ticketId: number;
  dataSource: ITicketDetailDataSource;
  workflowActions?: Omit<ITicketWorkflowActionsProps, "ticket" | "isExecuting" | "availableStatuses">;
  rmaOpenActions?: IRmaOpenActions;
  renderExtension?: (ticket: ITicket) => React.ReactNode;
}

export interface IRmaOpenActions {
  getOriginalSerialNumber(assetId: number): string | undefined;
  onOpen(ticketId: number, assetId: number, originalSerialNumber: string, vendorCaseReference?: string): Promise<void> | void;
}

export const DetailPage: React.FC<ITicketDetailPageProps> = ({
  ticketId,
  dataSource,
  workflowActions,
  rmaOpenActions,
  renderExtension,
}) => {
  const vm = useTicketDetailVM({ ticketId, dataSource });

  if (vm.isLoading && !vm.ticket) return <PageState kind="loading" message="Đang tải phiếu yêu cầu..." />;
  if (vm.error && !vm.ticket) return <PageState action={{ label: "Thử lại", onClick: () => void vm.reload() }} kind="error" message={vm.error} />;
  if (!vm.ticket) return <PageState kind="empty" message="Không tìm thấy phiếu yêu cầu." />;

  const rmaAssetId = vm.ticket.assetId;
  const rmaOriginalSerialNumber = rmaOpenActions && rmaAssetId !== undefined
    ? rmaOpenActions.getOriginalSerialNumber(rmaAssetId)
    : undefined;
  const hasScopeCorrectionHandler = Boolean(workflowActions?.onCorrectScope || dataSource.correctScope);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <InlineAlert type="error" message={vm.error} />
      <InlineAlert type="warning" message={vm.slaSyncError} />
      {vm.slaSyncError && vm.slaSyncRetryable && <ActionButton
        disabled={vm.isRunningCommand}
        iconName="Sync"
        label="Thử đồng bộ SLA"
        loading={vm.isRunningCommand}
        onClick={() => void vm.reconcilePendingSla()}
        variant="ghost"
      />}
      <TicketDetailSummary ticket={vm.ticket} />
      {workflowActions && <TicketWorkflowActions
        {...workflowActions}
        capabilities={vm.capabilities}
        availableStatuses={getAllowedTktTransitions(vm.ticket.status as unknown as TktStatus)}
        isExecuting={vm.isRunningCommand}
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
            await workflowActions.onCorrectScope(values, expectedVersion || vm.ticket?.version);
            return;
          }
          if (!dataSource.correctScope) throw new Error("Luồng hiệu chỉnh phạm vi chưa được cấu hình.");
          const result = await dataSource.correctScope(vm.ticket!.id, values, expectedVersion || vm.ticket?.version);
          if (!result.ok) throw new Error(result.message || "Không thể hiệu chỉnh phạm vi Ticket.");
        })) : undefined}
        onResolve={workflowActions.onResolve && ((content, expectedVersion, closureFormResponseId) => vm.runCommand(async () => { await workflowActions.onResolve!(content, expectedVersion || vm.ticket?.version, closureFormResponseId); }))}
        onTriage={workflowActions.onTriage && ((selection) => vm.runCommand(async () => { await workflowActions.onTriage!(selection); }))}
        onSubmitTriage={workflowActions.onSubmitTriage && ((values, expectedVersion) => vm.runCommand(async () => { await workflowActions.onSubmitTriage!(values, expectedVersion || vm.ticket?.version); }))}
        onSubmitAssignment={workflowActions.onSubmitAssignment && ((values, expectedVersion) => vm.runCommand(async () => workflowActions.onSubmitAssignment!(values, expectedVersion || vm.ticket?.version)))}
        ticket={vm.ticket}
      />}
      {rmaOpenActions && rmaAssetId !== undefined && rmaOriginalSerialNumber && <RmaCaseOpenForm
        assetId={rmaAssetId}
        onOpen={(openedTicketId, assetId, serialNumber, vendorCaseReference) => vm.runCommand(async () => {
          await rmaOpenActions.onOpen(openedTicketId, assetId, serialNumber, vendorCaseReference);
        })}
        originalSerialNumber={rmaOriginalSerialNumber}
        ticketId={vm.ticket.id}
      />}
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
      {renderExtension?.(vm.ticket)}
    </div>
  );
};
