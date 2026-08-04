import * as React from "react";
import { useNavigate } from "react-router-dom";

import type { ISupportAccess } from "@features/supportAccess";
import { Tickets } from "../../components/Tickets/Tickets";
import { useTicketListVM, type ITicketQueueDataSource } from "../../viewmodels/useTicketListVM";

export interface ITicketListPageProps {
  access: ISupportAccess;
  dataSource: ITicketQueueDataSource;
}

export const ListPage: React.FC<ITicketListPageProps> = ({ access, dataSource }) => {
  const navigate = useNavigate();
  const vm = useTicketListVM({ access, dataSource });

  return (
    <Tickets
      queue={vm.queue}
      isLoading={vm.isLoading}
      error={vm.error}
      items={vm.items}
      onQueueChange={vm.setQueue}
      onOpenTicket={(ticket) => navigate(`/tickets/${ticket.id}`)}
      onCreateTicket={() => navigate("/tickets/new")}
    />
  );
};

export default ListPage;
