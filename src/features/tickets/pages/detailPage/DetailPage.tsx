import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { RmaCaseOpenForm } from "@features/assets";
import { getAllowedTicketTransitions } from "@features/tickets";

import { TicketDetailSummary } from "../../components/TicketDetailSummary/TicketDetailSummary";
import { TicketTimeline } from "../../components/TicketTimeline/TicketTimeline";
import {
  TicketWorkflowActions,
  type ITicketWorkflowActionsProps,
} from "../../components/TicketWorkflowActions/TicketWorkflowActions";
import { useTicketDetailVM, type ITicketDetailDataSource } from "../../viewmodels/useTicketDetailVM";

export interface ITicketDetailPageProps {
  ticketId: number;
  dataSource: ITicketDetailDataSource;
  workflowActions?: Omit<ITicketWorkflowActionsProps, "ticket" | "isExecuting" | "availableStatuses">;
  rmaOpenActions?: IRmaOpenActions;
}

export interface IRmaOpenActions {
  getOriginalSerialNumber(assetId: number): string | undefined;
  onOpen(
    ticketId: number,
    assetId: number,
    originalSerialNumber: string,
    vendorCaseReference?: string,
  ): Promise<void> | void;
}

export const DetailPage: React.FC<ITicketDetailPageProps> = ({
  ticketId,
  dataSource,
  workflowActions,
  rmaOpenActions,
}) => {
  const vm = useTicketDetailVM({ ticketId, dataSource });

  if (vm.isLoading) return <PageState kind="loading" message="Đang tải yêu cầu hỗ trợ..." />;
  if (vm.error) return <PageState kind="error" message={vm.error} />;
  if (!vm.ticket) return <PageState kind="empty" message="Không tìm thấy yêu cầu hỗ trợ." />;
  const rmaAssetId = vm.ticket.assetId;
  const rmaOriginalSerialNumber = rmaOpenActions && rmaAssetId !== undefined
    ? rmaOpenActions.getOriginalSerialNumber(rmaAssetId)
    : undefined;

  return (
    <PageLayout title={vm.ticket.ticketNumber} description={vm.ticket.summary}>
      <TicketDetailSummary ticket={vm.ticket} />
      {workflowActions && (
        <TicketWorkflowActions
          {...workflowActions}
          ticket={vm.ticket}
          availableStatuses={getAllowedTicketTransitions(vm.ticket.status)}
          isExecuting={vm.isRunningCommand}
          onTriage={workflowActions.onTriage && ((selection) => vm.runCommand(async () => { await workflowActions.onTriage!(selection); }))}
          onAssign={workflowActions.onAssign && ((assigneeEmail) => vm.runCommand(async () => { await workflowActions.onAssign!(assigneeEmail); }))}
          onChangeStatus={workflowActions.onChangeStatus && ((status) => vm.runCommand(async () => { await workflowActions.onChangeStatus!(status); }))}
          onResolve={workflowActions.onResolve && ((resolutionSummary) => vm.runCommand(async () => { await workflowActions.onResolve!(resolutionSummary); }))}
          onClose={workflowActions.onClose && ((closureEvidence) => vm.runCommand(async () => { await workflowActions.onClose!(closureEvidence); }))}
        />
      )}
      {rmaOpenActions && rmaAssetId !== undefined && rmaOriginalSerialNumber && (
        <RmaCaseOpenForm
          ticketId={vm.ticket.id}
          assetId={rmaAssetId}
          originalSerialNumber={rmaOriginalSerialNumber}
          onOpen={(openedTicketId, assetId, serialNumber, vendorCaseReference) => vm.runCommand(async () => {
            await rmaOpenActions.onOpen(openedTicketId, assetId, serialNumber, vendorCaseReference);
          })}
        />
      )}
      <TicketTimeline events={vm.events} />
    </PageLayout>
  );
};
