import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";

import type { ITicketQueueItem, TicketQueueKind } from "../../viewmodels/useTicketListVM";
import { TicketQueue } from "../TicketQueue/TicketQueue";

export interface ITicketsProps {
  queue: TicketQueueKind;
  isLoading: boolean;
  error?: string;
  items: readonly ITicketQueueItem[];
  onQueueChange(queue: TicketQueueKind): void;
  onOpenTicket(ticket: ITicketQueueItem): void;
  onCreateTicket(): void;
}

export const Tickets: React.FC<ITicketsProps> = ({
  queue,
  isLoading,
  error,
  items,
  onQueueChange,
  onOpenTicket,
  onCreateTicket,
}) => (
  <PageLayout
    title="Yêu cầu hỗ trợ"
    description="Theo dõi và xử lý yêu cầu HTKT theo phạm vi được cấp."
    actions={<><button type="button" onClick={onCreateTicket}>Tạo yêu cầu</button><label>
        Hàng đợi
        <select value={queue} onChange={(event) => onQueueChange(event.target.value as TicketQueueKind)}>
          <option value="active">Đang xử lý</option>
          <option value="all">Tất cả</option>
        </select>
      </label></>}
  >
    <TicketQueue isLoading={isLoading} error={error} items={items} onOpenTicket={onOpenTicket} />
  </PageLayout>
);
