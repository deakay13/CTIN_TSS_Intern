import * as React from "react";
import type { TicketQueueKind } from "../../viewmodels/useTicketListVM";
import styles from "../../styles/Tickets.module.scss";

export interface ITicketQueueCountsHeader {
  myTickets: number;
  teamQueue: number;
  slaRisk: number;
  pendingApproval: number;
  all: number;
}

export interface ITicketQueueTabsProps {
  queue: TicketQueueKind;
  counts: ITicketQueueCountsHeader;
  onQueueChange(queue: TicketQueueKind): void;
}

export const TicketQueueTabs: React.FC<ITicketQueueTabsProps> = ({
  queue,
  counts,
  onQueueChange,
}) => (
  <div className={styles.queueNavigation} role="tablist" aria-label="Chọn hàng đợi">
    <button
      aria-controls="ticket-queue-panel"
      aria-selected={queue === "my_tickets"}
      className={queue === "my_tickets" ? styles.queueActive : styles.queueTab}
      id="my-tickets-tab"
      onClick={() => onQueueChange("my_tickets")}
      role="tab"
      type="button"
    >
      Phiếu của tôi <span className={styles.countBadge}>{counts.myTickets}</span>
    </button>
    <button
      aria-controls="ticket-queue-panel"
      aria-selected={queue === "active"}
      className={queue === "active" ? styles.queueActive : styles.queueTab}
      id="team-queue-tab"
      onClick={() => onQueueChange("active")}
      role="tab"
      type="button"
    >
      Hàng đợi nhóm <span className={styles.countBadge}>{counts.teamQueue}</span>
    </button>
    <button
      aria-controls="ticket-queue-panel"
      aria-selected={queue === "sla_risk"}
      className={queue === "sla_risk" ? styles.queueActive : styles.queueTab}
      id="sla-risk-tab"
      onClick={() => onQueueChange("sla_risk")}
      role="tab"
      type="button"
    >
      Rủi ro SLA <span className={styles.countBadge}>{counts.slaRisk}</span>
    </button>
    <button
      aria-controls="ticket-queue-panel"
      aria-selected={queue === "pending_approval"}
      className={queue === "pending_approval" ? styles.queueActive : styles.queueTab}
      id="pending-approval-tab"
      onClick={() => onQueueChange("pending_approval")}
      role="tab"
      type="button"
    >
      Chờ phê duyệt <span className={styles.countBadge}>{counts.pendingApproval}</span>
    </button>
    <button
      aria-controls="ticket-queue-panel"
      aria-selected={queue === "all"}
      className={queue === "all" ? styles.queueActive : styles.queueTab}
      id="all-tickets-tab"
      onClick={() => onQueueChange("all")}
      role="tab"
      type="button"
    >
      Tất cả phiếu <span className={styles.countBadge}>{counts.all}</span>
    </button>
  </div>
);
