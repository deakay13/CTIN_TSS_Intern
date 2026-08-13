import * as React from "react";

import { InlineAlert } from "@core/ui/InlineAlert";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { RmaCaseOpenForm } from "@features/assets";
import { getAllowedTktTransitions } from "../../services/policies/TicketTransitionPolicy";
import type { ITicketWorklogInput, TktStatus } from "../../contracts/ITicketContracts";

import { TicketDetailSummary } from "../../components/TicketDetailSummary/TicketDetailSummary";
import { TicketTimeline } from "../../components/TicketTimeline/TicketTimeline";
import { TicketWorkflowActions, type ITicketWorkflowActionsProps } from "../../components/TicketWorkflowActions/TicketWorkflowActions";
import { useSearchParams, useNavigate } from "react-router-dom";
import { IntakeEmailReplyModal } from "@features/intakeRequest";
import type { TicketManualMilestone } from "../../components/TicketActionPanel/TicketMilestoneForm";
import { useTicketDetailVM, type ITicketDetailDataSource } from "../../viewmodels/useTicketDetailVM";

export interface ITicketDetailPageProps {
  ticketId: number;
  dataSource: ITicketDetailDataSource;
  workflowActions?: Omit<ITicketWorkflowActionsProps, "ticket" | "isExecuting" | "availableStatuses">;
  rmaOpenActions?: IRmaOpenActions;
}

export interface IRmaOpenActions {
  getOriginalSerialNumber(assetId: number): string | undefined;
  onOpen(ticketId: number, assetId: number, originalSerialNumber: string, vendorCaseReference?: string): Promise<void> | void;
}

export const DetailPage: React.FC<ITicketDetailPageProps> = ({ ticketId, dataSource, workflowActions, rmaOpenActions }) => {
  const vm = useTicketDetailVM({ ticketId, dataSource });
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isReplyModalOpen, setIsReplyModalOpen] = React.useState(false);
  const [replyIntakeId, setReplyIntakeId] = React.useState<number>();

  React.useEffect(() => {
    const autoReplyParam = searchParams.get("autoReplyFromIntake");
    if (autoReplyParam) {
      if (autoReplyParam !== "true") {
        setReplyIntakeId(Number(autoReplyParam));
      }
      setIsReplyModalOpen(true);
      searchParams.delete("autoReplyFromIntake");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  if (vm.isLoading && !vm.ticket) return <PageState kind="loading" message="Đang tải phiếu yêu cầu..." />;
  if (vm.error && !vm.ticket) return <PageState action={{ label: "Thử lại", onClick: () => void vm.reload() }} kind="error" message={vm.error} />;
  if (!vm.ticket) return <PageState kind="empty" message="Không tìm thấy phiếu yêu cầu." />;

  const rmaAssetId = vm.ticket.assetId;
  const rmaOriginalSerialNumber = rmaOpenActions && rmaAssetId !== undefined
    ? rmaOpenActions.getOriginalSerialNumber(rmaAssetId)
    : undefined;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <InlineAlert type="error" message={vm.error} />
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
        onWorklog={workflowActions.onWorklog && ((input: ITicketWorklogInput, expectedVersion) => vm.runCommand(async () => { await workflowActions.onWorklog!(input, expectedVersion || vm.ticket?.version); }))}
        onUpdateResolutionContent={workflowActions.onUpdateResolutionContent && ((content, expectedVersion) => vm.runCommand(async () => { await workflowActions.onUpdateResolutionContent!(content, expectedVersion || vm.ticket?.version); }))}
        onMilestone={workflowActions.onMilestone && ((milestone: TicketManualMilestone, expectedVersion) => vm.runCommand(async () => { await workflowActions.onMilestone!(milestone, expectedVersion || vm.ticket?.version); }))}
        onResolve={workflowActions.onResolve && ((content, expectedVersion, closureFormResponseId) => vm.runCommand(async () => { await workflowActions.onResolve!(content, expectedVersion || vm.ticket?.version, closureFormResponseId); }))}
        onTriage={workflowActions.onTriage && ((selection) => vm.runCommand(async () => { await workflowActions.onTriage!(selection); }))}
        onSubmitTriage={workflowActions.onSubmitTriage && ((values, expectedVersion) => vm.runCommand(async () => { await workflowActions.onSubmitTriage!(values, expectedVersion || vm.ticket?.version); }))}
        onSubmitAssignment={workflowActions.onSubmitAssignment && ((values, expectedVersion) => vm.runCommand(async () => { await workflowActions.onSubmitAssignment!(values, expectedVersion || vm.ticket?.version); }))}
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
          ? ((sourceActivityId, input, reason) => vm.runCommand(async () => { await workflowActions.onCorrectWorklog!(sourceActivityId, input, reason); }))
          : undefined}
        onRetryWorklogAttachments={workflowActions?.onRetryWorklogAttachments
          ? ((activityId, attachments) => vm.runCommand(async () => { await workflowActions.onRetryWorklogAttachments!(activityId, attachments); }))
          : undefined}
      />
      <IntakeEmailReplyModal
        isOpen={isReplyModalOpen}
        onClose={() => setIsReplyModalOpen(false)}
        onSuccess={() => navigate("/intake")}
        intakeId={replyIntakeId}
        ticketId={vm.ticket.id}
        ticketCode={vm.ticket.ticketNumber}
        customerEmail={vm.ticket.requesterEmail}
        customerName={vm.ticket.requesterName}
      />
    </div>
  );
};
