import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";

import { TicketTimeline } from "../../components/TicketTimeline/TicketTimeline";
import { useTicketDetailVM, type ITicketDetailDataSource } from "../../viewmodels/useTicketDetailVM";

export interface ITicketDetailPageProps {
  ticketId: number;
  dataSource: ITicketDetailDataSource;
}

export const DetailPage: React.FC<ITicketDetailPageProps> = ({ ticketId, dataSource }) => {
  const vm = useTicketDetailVM({ ticketId, dataSource });

  if (vm.isLoading) return <PageState kind="loading" message="Đang tải yêu cầu hỗ trợ..." />;
  if (vm.error) return <PageState kind="error" message={vm.error} />;
  if (!vm.ticket) return <PageState kind="empty" message="Không tìm thấy yêu cầu hỗ trợ." />;

  return (
    <PageLayout title={vm.ticket.ticketNumber} description={vm.ticket.summary}>
      <p>{vm.ticket.status} · {vm.ticket.region}</p>
      <TicketTimeline events={vm.events} />
    </PageLayout>
  );
};
