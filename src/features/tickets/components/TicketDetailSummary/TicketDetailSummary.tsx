import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import type { ITicket } from "../../models/ITicket";
import styles from "./TicketDetailSummary.module.scss";

export interface ITicketDetailSummaryProps { ticket: ITicket; }

const getSlaDetail = (ticket: ITicket): string => {
  const dueAt = ticket.sla?.clocks.resolution?.dueAt;
  if (dueAt) return `Hết hạn ${dueAt.toLocaleString("vi-VN")}`;
  return ticket.slaSnapshot?.policyCode || ticket.sla?.policy.code || "Chưa áp dụng";
};

const getCustomerDisplay = (ticket: ITicket): string => {
  if (ticket.customerSnapshot?.name) return ticket.customerSnapshot.name;
  if (ticket.customerSnapshot?.code) return ticket.customerSnapshot.code;
  if (ticket.customerId) return `Khách hàng #${ticket.customerId}`;
  return "Chưa xác định";
};

const getProjectDisplay = (ticket: ITicket): string => {
  if (ticket.projectSnapshot?.name) return ticket.projectSnapshot.name;
  if (ticket.projectSnapshot?.code) return ticket.projectSnapshot.code;
  if (ticket.supportProjectId) return `Dự án #${ticket.supportProjectId}`;
  return "Chưa xác định";
};

const getDeviceDisplay = (ticket: ITicket): string => {
  const parts: string[] = [];
  if (ticket.deviceSnapshot?.name) parts.push(ticket.deviceSnapshot.name);
  if (ticket.serialNumber || ticket.deviceSnapshot?.serialNumber) {
    parts.push(`Seri: ${ticket.serialNumber || ticket.deviceSnapshot?.serialNumber}`);
  }
  if (parts.length > 0) return parts.join(" - ");
  if (ticket.assetId) return `Thiết bị #${ticket.assetId}`;
  return "Không gắn thiết bị";
};

const getRequesterDisplay = (ticket: ITicket): string => {
  if (ticket.requesterName && ticket.requesterEmail) {
    return `${ticket.requesterName} (${ticket.requesterEmail})`;
  }
  return ticket.requesterEmail || ticket.requesterName || "Chưa xác định";
};

const cleanHtmlText = (html?: string): string => {
  if (!html) return "";
  if (!/<[a-z][\s\S]*>/i.test(html)) return html.trim();
  const withNewlines = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/li>/gi, "\n");
  const stripped = withNewlines.replace(/<[^>]+>/g, "");
  return stripped
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n\s*\n/g, "\n")
    .trim();
};

export const TicketDetailSummary: React.FC<ITicketDetailSummaryProps> = ({ ticket }) => {
  const descriptionText = cleanHtmlText(ticket.description);
  const summaryText = cleanHtmlText(ticket.summary);

  return (
    <section className={styles.summary} aria-label="Tóm tắt phiếu yêu cầu">
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>PHIẾU YÊU CẦU</span>
          <h2>{ticket.ticketNumber}</h2>
          {summaryText && <p className={styles.subject}>{summaryText}</p>}
        </div>
        <span className={styles.status}><Icon aria-hidden="true" iconName="CircleFill" />{ticket.status}</span>
      </header>
      <dl>
        <SummaryItem icon="Contact" label="Người yêu cầu" value={getRequesterDisplay(ticket)} />
        <SummaryItem icon="Building" label="Khách hàng" value={getCustomerDisplay(ticket)} />
        <SummaryItem icon="ProjectDocument" label="Dự án HTKT" value={getProjectDisplay(ticket)} />
        <SummaryItem icon="DeviceRun" label="Thiết bị / Seri" value={getDeviceDisplay(ticket)} />
        <SummaryItem icon="Tag" label="Loại yêu cầu" value={ticket.ticketType || "Chưa phân loại"} />
        <SummaryItem icon="RampUp" label="Độ ưu tiên" value={ticket.priority || "Chưa thiết lập"} />
        <SummaryItem icon="Warning" label="Severity" value={ticket.severity || (ticket.severityId ? `Mức ${ticket.severityId}` : "Chưa phân loại")} />
        <SummaryItem icon="Inbox" label="Kênh tiếp nhận" value={ticket.source || "Portal"} />
        <SummaryItem icon="UserFollowed" label="Người xử lý" value={ticket.assigneeEmail || "Chưa gán chuyên viên"} />
        <SummaryItem icon="Clock" label="SLA" value={getSlaDetail(ticket)} />
        <SummaryItem icon="Category" label="Danh mục hỗ trợ" value={ticket.categoryId === undefined ? "Chưa phân loại" : `Danh mục #${ticket.categoryId}`} />
      </dl>
      {descriptionText && (
        <div className={styles.descriptionBlock}>
          <h3>Mô tả chi tiết</h3>
          <div className={styles.descriptionText}>{descriptionText}</div>
        </div>
      )}
    </section>
  );
};

const SummaryItem: React.FC<{ icon: string; label: string; value: string }> = ({ icon, label, value }) => (
  <div className={styles.item}>
    <Icon aria-hidden="true" iconName={icon} />
    <div><dt>{label}</dt><dd>{value}</dd></div>
  </div>
);
