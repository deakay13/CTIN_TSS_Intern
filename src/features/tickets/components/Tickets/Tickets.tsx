import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { PageLayout } from "@core/ui/page/PageLayout";
import { SearchBox } from "@core/ui/SearchBox";

import type { ITicketQueueItem, TicketQueueKind } from "../../viewmodels/useTicketListVM";
import { TicketQueue } from "../TicketQueue/TicketQueue";
import styles from "./Tickets.module.scss";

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
}) => {
  const [searchTerm, setSearchTerm] = React.useState("");
  const visibleItems = React.useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLocaleLowerCase("vi");
    if (!normalizedSearch) return items;
    return items.filter((ticket) =>
      `${ticket.ticketNumber} ${ticket.summary} ${ticket.assigneeEmail || ""}`
        .toLocaleLowerCase("vi")
        .includes(normalizedSearch),
    );
  }, [items, searchTerm]);

  return (
    <PageLayout
      title="Yêu cầu hỗ trợ"
      description="Theo dõi và xử lý yêu cầu HTKT theo phạm vi được cấp."
      actions={(
        <ActionButton
          variant="full"
          size="large"
          iconName="Add"
          label="Tạo Ticket"
          aria-label="Tạo Ticket"
          onClick={onCreateTicket}
        />
      )}
    >
      <section className={styles.workspace} aria-label="Không gian làm việc Ticket">
        <nav className={styles.queueNavigation} aria-label="Hàng đợi Ticket">
          <button
            type="button"
            className={queue === "active" ? styles.queueActive : undefined}
            aria-current={queue === "active" ? "page" : undefined}
            onClick={() => onQueueChange("active")}
          >
            Team Queue
          </button>
          <button
            type="button"
            className={queue === "all" ? styles.queueActive : undefined}
            aria-current={queue === "all" ? "page" : undefined}
            onClick={() => onQueueChange("all")}
          >
            All Tickets
          </button>
        </nav>

        <div className={styles.content}>
          <div className={styles.toolbar}>
            <SearchBox
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="Tìm theo mã, tiêu đề hoặc người xử lý"
            />
          </div>
          <TicketQueue
            isLoading={isLoading}
            error={error}
            items={visibleItems}
            hasActiveSearch={Boolean(searchTerm.trim())}
            onOpenTicket={onOpenTicket}
          />
        </div>
      </section>
    </PageLayout>
  );
};
