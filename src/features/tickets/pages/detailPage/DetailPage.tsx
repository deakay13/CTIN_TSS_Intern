import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { getAllowedTicketTransitions } from "@features/tickets";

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
}

export const DetailPage: React.FC<ITicketDetailPageProps> = ({ ticketId, dataSource, workflowActions }) => {
  const vm = useTicketDetailVM({ ticketId, dataSource });

  if (vm.isLoading) return <PageState kind="loading" message="Đang tải yêu cầu hỗ trợ..." />;
  if (vm.error) return <PageState kind="error" message={vm.error} />;
  if (!vm.ticket) return <PageState kind="empty" message="Không tìm thấy yêu cầu hỗ trợ." />;

  return (
    <PageLayout title={vm.ticket.ticketNumber} description={vm.ticket.summary}>
      <p>{vm.ticket.status} · {vm.ticket.region}</p>
      {workflowActions && (
        <TicketWorkflowActions
          {...workflowActions}
          ticket={vm.ticket}
          availableStatuses={getAllowedTicketTransitions(vm.ticket.status)}
          isExecuting={vm.isRunningCommand}
          onTriage={workflowActions.onTriage && (() => vm.runCommand(async () => { await workflowActions.onTriage!(); }))}
          onAssign={workflowActions.onAssign && ((assigneeEmail) => vm.runCommand(async () => { await workflowActions.onAssign!(assigneeEmail); }))}
          onChangeStatus={workflowActions.onChangeStatus && ((status) => vm.runCommand(async () => { await workflowActions.onChangeStatus!(status); }))}
          onResolve={workflowActions.onResolve && ((resolutionSummary) => vm.runCommand(async () => { await workflowActions.onResolve!(resolutionSummary); }))}
          onClose={workflowActions.onClose && ((closureEvidence) => vm.runCommand(async () => { await workflowActions.onClose!(closureEvidence); }))}
        />
      )}
      <TicketTimeline events={vm.events} />
    </PageLayout>
  );
};
