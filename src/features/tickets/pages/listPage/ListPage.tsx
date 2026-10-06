import * as React from "react";
import { useNavigate } from "react-router-dom";

import type { ITicketResolutionContent, ITicketWorklogInput, TktStatus } from "../../contracts/ITicketContracts";
import type { ITicketRuntimeAccess } from "../../contracts/TicketAuthorization";
import type { ITicketTriageSelection } from "../../models/ITicketTriage";
import type { ITriageFormValues } from "../../viewmodels/useTicketTriageVM";
import type { IAssignmentFormValues } from "../../viewmodels/useTicketAssignmentVM";
import { Tickets } from "../../components/Tickets/Tickets";
import { useTicketListVM, type ITicketQueueDataSource, type ITicketQueueItem } from "../../viewmodels/useTicketListVM";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

import type { ITicketActionPanelProps } from "../../components/TicketActionPanel/TicketActionPanel";
import type { TicketManualMilestone } from "../../components/TicketActionPanel/TicketMilestoneForm";

export interface ITicketListPageProps {
  access: ITicketRuntimeAccess;
  dataSource: ITicketQueueDataSource;
  actionPanelProps?: Omit<ITicketActionPanelProps, "isOpen" | "onClose" | "ticket" | "onNavigateToDetail">;
  renderActionExtension?(ticket: ITicketQueueItem): React.ReactNode;
}

export const ListPage: React.FC<ITicketListPageProps> = ({ access, dataSource, actionPanelProps, renderActionExtension }) => {
  const navigate = useNavigate();
  const vm = useTicketListVM({ access, dataSource });
  const [isMoreFiltersOpen, setIsMoreFiltersOpen] = React.useState(false);
  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "tickets:list:refresh",
      label: "Làm mới",
      iconName: "Refresh",
      onInvoke: vm.reload,
      disabled: vm.isLoading,
      loading: vm.isLoading,
      ariaLabel: "Làm mới danh sách yêu cầu",
    },
    {
      id: "tickets:list:create",
      label: "Tạo phiếu",
      iconName: "Add",
      onInvoke: () => navigate("/tickets/new"),
      visible: vm.canCreateTicket,
      ariaLabel: "Tạo phiếu yêu cầu mới",
      intent: "primary",
    },
    {
      id: "tickets:list:advanced-filter",
      label: "Bộ lọc nâng cao",
      iconName: "Filter",
      onInvoke: () => setIsMoreFiltersOpen(true),
      ariaLabel: "Mở bộ lọc nâng cao",
    },
  ], [navigate, setIsMoreFiltersOpen, vm.canCreateTicket, vm.isLoading, vm.reload]);
  useRegisterMobileActions("tickets:list", mobileActions);

  const panelPropsWithReload = React.useMemo(() => {
    if (!actionPanelProps) return undefined;
    return {
      ...actionPanelProps,
      onTriage: actionPanelProps.onTriage
        ? async (ticketId: number | string, selection: ITicketTriageSelection) => {
            await actionPanelProps.onTriage!(ticketId, selection);
            void vm.reload();
          }
        : undefined,
      onSubmitTriage: actionPanelProps.onSubmitTriage
        ? async (ticketId: number | string, values: ITriageFormValues, expectedVersion?: string) => {
            await actionPanelProps.onSubmitTriage!(ticketId, values, expectedVersion);
            void vm.reload();
          }
        : undefined,
      onAssign: actionPanelProps.onAssign
        ? async (ticketId: number | string, assigneeEmail: string) => {
            await actionPanelProps.onAssign!(ticketId, assigneeEmail);
            void vm.reload();
          }
        : undefined,
      onSubmitAssignment: actionPanelProps.onSubmitAssignment
        ? async (ticketId: number | string, values: IAssignmentFormValues, expectedVersion?: string) => {
            const result = await actionPanelProps.onSubmitAssignment!(ticketId, values, expectedVersion);
            void vm.reload();
            return result;
          }
        : undefined,
      onUpdateMetadata: actionPanelProps.onUpdateMetadata
        ? async (ticketId: number | string, values: Parameters<NonNullable<ITicketActionPanelProps["onUpdateMetadata"]>>[1], expectedVersion?: string) => {
            const result = await actionPanelProps.onUpdateMetadata!(ticketId, values, expectedVersion);
            void vm.reload();
            return result;
          }
        : undefined,
      onChangeStatus: actionPanelProps.onChangeStatus
        ? async (ticketId: number | string, status: TktStatus, note?: string, waitingReason?: string, expectedVersion?: string) => {
            await actionPanelProps.onChangeStatus!(ticketId, status, note, waitingReason, expectedVersion);
            void vm.reload();
          }
        : undefined,
      onApproveWaiting: actionPanelProps.onApproveWaiting
        ? async (ticketId: number | string, note?: string, expectedVersion?: string) => {
            await actionPanelProps.onApproveWaiting!(ticketId, note, expectedVersion);
            void vm.reload();
          }
        : undefined,
      onRejectWaiting: actionPanelProps.onRejectWaiting
        ? async (ticketId: number | string, reason: string, expectedVersion?: string) => {
            await actionPanelProps.onRejectWaiting!(ticketId, reason, expectedVersion);
            void vm.reload();
          }
        : undefined,
      onResolve: actionPanelProps.onResolve
        ? async (ticketId: number | string, content: ITicketResolutionContent, expectedVersion?: string, closureFormResponseId?: number) => {
            try {
              await actionPanelProps.onResolve!(ticketId, content, expectedVersion, closureFormResponseId);
            } finally {
              await vm.reload();
            }
          }
        : undefined,
      onCloseTicket: actionPanelProps.onCloseTicket
        ? async (ticketId: number | string, note: string, content: ITicketResolutionContent, expectedVersion?: string, formResponseId?: number) => {
            await actionPanelProps.onCloseTicket!(ticketId, note, content, expectedVersion, formResponseId);
            void vm.reload();
          }
        : undefined,
      onUpdateResolutionContent: actionPanelProps.onUpdateResolutionContent
        ? async (ticketId: number | string, content: ITicketResolutionContent, expectedVersion?: string) => {
            await actionPanelProps.onUpdateResolutionContent!(ticketId, content, expectedVersion);
            void vm.reload();
          }
        : undefined,
      onApprove: actionPanelProps.onApprove
        ? async (ticketId: number | string, note?: string, expectedVersion?: string, formResponseId?: number) => {
            await actionPanelProps.onApprove!(ticketId, note, expectedVersion, formResponseId);
            void vm.reload();
          }
        : undefined,
      onReject: actionPanelProps.onReject
        ? async (ticketId: number | string, reason: string, expectedVersion?: string) => {
            await actionPanelProps.onReject!(ticketId, reason, expectedVersion);
            void vm.reload();
          }
        : undefined,
      onReopen: actionPanelProps.onReopen
        ? async (ticketId: number | string, reason: string, expectedVersion?: string) => {
            await actionPanelProps.onReopen!(ticketId, reason, expectedVersion);
            void vm.reload();
          }
        : undefined,
      onCancel: actionPanelProps.onCancel
        ? async (ticketId: number | string, reason: string, expectedVersion?: string) => {
            await actionPanelProps.onCancel!(ticketId, reason, expectedVersion);
            void vm.reload();
          }
        : undefined,
      onEscalate: actionPanelProps.onEscalate
        ? async (ticketId: number | string, reason: string, expectedVersion?: string, formResponseId?: number) => {
            await actionPanelProps.onEscalate!(ticketId, reason, expectedVersion, formResponseId);
            void vm.reload();
          }
        : undefined,
      onWorklog: actionPanelProps.onWorklog
        ? async (ticketId: number | string, input: ITicketWorklogInput, expectedVersion?: string) => {
            const warning = await actionPanelProps.onWorklog!(ticketId, input, expectedVersion);
            void vm.reload();
            return warning;
          }
        : undefined,
      onMilestone: actionPanelProps.onMilestone
        ? async (ticketId: number | string, milestone: TicketManualMilestone, expectedVersion?: string) => {
            await actionPanelProps.onMilestone!(ticketId, milestone, expectedVersion);
            void vm.reload();
          }
        : undefined,
    };
  }, [actionPanelProps, vm]);

  return (
    <Tickets
      queue={vm.queue}
      isLoading={vm.isLoading}
      error={vm.error}
      items={vm.items}
      counts={vm.counts}
      isCountLoading={vm.isCountLoading}
      countError={vm.countError}
      dataQualityIssueCount={vm.dataQualityIssueCount}
      currentPage={vm.currentPage}
      pageSize={vm.pageSize}
      hasNextPage={vm.hasNextPage}
      canCreateTicket={vm.canCreateTicket}
      lastRefreshedAt={vm.lastRefreshedAt}
      actionPanelProps={panelPropsWithReload}
      renderActionExtension={renderActionExtension}
      onQueueChange={vm.setQueue}
      onOpenTicket={(ticket) => navigate(`/tickets/${ticket.id}`, {
        state: { breadcrumbLabel: ticket.ticketNumber },
      })}
      onCreateTicket={() => navigate("/tickets/new")}
      onRetry={() => void vm.reload()}
      onNextPage={() => void vm.goToNextPage()}
      onPreviousPage={() => void vm.goToPreviousPage()}
      onPageSizeChange={vm.setPageSize}
      loadTicketForAction={vm.loadTicketForAction}
      onServerFiltersChange={(filters) => vm.setServerFilters(filters)}
      isMoreFiltersOpen={isMoreFiltersOpen}
      onMoreFiltersOpen={() => setIsMoreFiltersOpen(true)}
      onMoreFiltersClose={() => setIsMoreFiltersOpen(false)}
    />
  );
};

export default ListPage;
