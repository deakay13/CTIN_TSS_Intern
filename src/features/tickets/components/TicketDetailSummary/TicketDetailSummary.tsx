import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import type { ITicket } from "../../models/ITicket";
import styles from "./TicketDetailSummary.module.scss";

export interface ITicketDetailSummaryProps { ticket: ITicket; }

const getSlaDetail = (ticket: ITicket): string => {
  const dueAt = ticket.sla?.clocks.resolution?.dueAt;
  if (dueAt) return `Hết hạn ${dueAt.toLocaleString("vi-VN")}`;
  return ticket.sla?.policy.code || "Chưa áp dụng";
};

export const TicketDetailSummary: React.FC<ITicketDetailSummaryProps> = ({ ticket }) => (
  <section className={styles.summary} aria-label="Tóm tắt phiếu yêu cầu">
    <header className={styles.header}>
      <div>
        <span className={styles.eyebrow}>PHIẾU YÊU CẦU</span>
        <h2>{ticket.ticketNumber}</h2>
      </div>
      <span className={styles.status}><Icon aria-hidden="true" iconName="CircleFill" />{ticket.status}</span>
    </header>
    <dl>
      <SummaryItem icon="Contact" label="Người xử lý" value={ticket.assigneeEmail || "Chưa gán"} />
      <SummaryItem icon="Warning" label="Severity" value={ticket.severity || "Chưa phân loại"} />
      <SummaryItem icon="ProjectDocument" label="Dự án HTKT" value={ticket.supportProjectId === undefined ? "Chưa xác định" : `Dự án #${ticket.supportProjectId}`} />
      <SummaryItem icon="DeviceRun" label="Thiết bị" value={ticket.assetId === undefined ? "Chưa gắn" : `Thiết bị #${ticket.assetId}`} />
      <SummaryItem icon="Clock" label="SLA" value={getSlaDetail(ticket)} />
      <SummaryItem icon="Tag" label="Danh mục" value={ticket.categoryId === undefined ? "Chưa phân loại" : `Danh mục #${ticket.categoryId}`} />
    </dl>
  </section>
);

const SummaryItem: React.FC<{ icon: string; label: string; value: string }> = ({ icon, label, value }) => (
  <div className={styles.item}>
    <Icon aria-hidden="true" iconName={icon} />
    <div><dt>{label}</dt><dd>{value}</dd></div>
  </div>
);
