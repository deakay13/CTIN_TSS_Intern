import * as React from "react";

import { TicketTimeline } from "../../components/TicketTimeline/TicketTimeline";
import { useTicketDetailVM, type ITicketDetailDataSource } from "../../viewmodels/useTicketDetailVM";

export interface ITicketDetailPageProps {
  ticketId: number;
  dataSource: ITicketDetailDataSource;
}

export const DetailPage: React.FC<ITicketDetailPageProps> = ({ ticketId, dataSource }) => {
  const vm = useTicketDetailVM({ ticketId, dataSource });

  if (vm.isLoading) return <p>Đang tải yêu cầu hỗ trợ...</p>;
  if (vm.error) return <p role="alert">{vm.error}</p>;
  if (!vm.ticket) return <p>Không tìm thấy yêu cầu hỗ trợ.</p>;

  return (
    <section aria-labelledby="ticket-detail-title">
      <h1 id="ticket-detail-title">{vm.ticket.ticketNumber}</h1>
      <p>{vm.ticket.summary}</p>
      <p>{vm.ticket.status} · {vm.ticket.region}</p>
      <TicketTimeline events={vm.events} />
    </section>
  );
};
