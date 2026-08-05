import * as React from "react";
import { useNavigate } from "react-router-dom";

import type { ISupportAccess } from "@features/supportAccess";
import { Tickets } from "../../components/Tickets/Tickets";
import { useTicketListVM, type ITicketQueueDataSource } from "../../viewmodels/useTicketListVM";

import type { ITicketActionPanelProps } from "../../components/TicketActionPanel/TicketActionPanel";

export interface ITicketListPageProps {
  access: ISupportAccess;
  dataSource: ITicketQueueDataSource;
  actionPanelProps?: Omit<ITicketActionPanelProps, "isOpen" | "onClose" | "ticket" | "onNavigateToDetail">;
}

export const ListPage: React.FC<ITicketListPageProps> = ({ access, dataSource, actionPanelProps }) => {
  const navigate = useNavigate();
  const vm = useTicketListVM({ access, dataSource });

  const panelPropsWithReload = React.useMemo(() => {
    if (!actionPanelProps) return undefined;
    return {
      ...actionPanelProps,
      onTriage: actionPanelProps.onTriage
        ? async (ticketId: number | string, selection: any) => {
            await actionPanelProps.onTriage!(ticketId, selection);
            void vm.reload();
          }
        : undefined,
      onAssign: actionPanelProps.onAssign
        ? async (ticketId: number | string, assigneeEmail: string) => {
            await actionPanelProps.onAssign!(ticketId, assigneeEmail);
            void vm.reload();
          }
        : undefined,
      onChangeStatus: actionPanelProps.onChangeStatus
        ? async (ticketId: number | string, status: any) => {
            await actionPanelProps.onChangeStatus!(ticketId, status);
            void vm.reload();
          }
        : undefined,
      onResolve: actionPanelProps.onResolve
        ? async (ticketId: number | string, summary: string, rootCauseCode?: string) => {
            await actionPanelProps.onResolve!(ticketId, summary, rootCauseCode || "");
            void vm.reload();
          }
        : undefined,
      onCloseTicket: actionPanelProps.onCloseTicket
        ? async (ticketId: number | string, evidence: string) => {
            await actionPanelProps.onCloseTicket!(ticketId, evidence);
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
      canCreateTicket={vm.canCreateTicket}
      lastRefreshedAt={vm.lastRefreshedAt}
      actionPanelProps={panelPropsWithReload}
      onQueueChange={vm.setQueue}
      onOpenTicket={(ticket) => navigate(`/tickets/${ticket.id}`, {
        state: { breadcrumbLabel: ticket.ticketNumber },
      })}
      onCreateTicket={() => navigate("/tickets/new")}
      onRetry={() => void vm.reload()}
    />
  );
};

export default ListPage;
