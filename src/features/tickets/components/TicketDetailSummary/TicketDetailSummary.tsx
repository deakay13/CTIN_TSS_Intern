import * as React from "react";

import type { ITicket } from "../../models/ITicket";
import styles from "./TicketDetailSummary.module.scss";

export interface ITicketDetailSummaryProps {
  ticket: ITicket;
}

const formatDueAt = (ticket: ITicket): string | undefined => {
  const dueAt = ticket.sla?.clocks.resolution?.dueAt;
  return dueAt ? dueAt.toLocaleString("vi-VN") : undefined;
};

export const TicketDetailSummary: React.FC<ITicketDetailSummaryProps> = ({ ticket }) => {
  const resolutionDueAt = formatDueAt(ticket);

  return (
    <section className={styles.summary} aria-label="Tóm tắt Ticket">
      <dl>
        <div>
          <dt>Trạng thái</dt>
          <dd>{ticket.status}</dd>
        </div>
        <div>
          <dt>Người xử lý</dt>
          <dd>{ticket.assigneeEmail || "Chưa gán"}</dd>
        </div>
        <div>
          <dt>Mức độ</dt>
          <dd>{ticket.severity || "Chưa phân loại"}</dd>
        </div>
        <div>
          <dt>Phạm vi HTKT</dt>
          <dd>{ticket.supportProjectId === undefined ? "Chưa xác định" : `Dự án #${ticket.supportProjectId}`}</dd>
        </div>
        <div>
          <dt>Thiết bị</dt>
          <dd>{ticket.assetId === undefined ? "Chưa gắn" : `Thiết bị #${ticket.assetId}`}</dd>
        </div>
        <div>
          <dt>SLA</dt>
          <dd>{resolutionDueAt ? `Hết hạn ${resolutionDueAt}` : ticket.sla?.policy.code || "Chưa áp dụng"}</dd>
        </div>
      </dl>
    </section>
  );
};
