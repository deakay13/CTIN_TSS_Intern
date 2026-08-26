import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import { formatSlaStateDisplay, formatTicketTypeDisplay } from "@features/supportCore";
import { getTicketStatusPresentation } from "../ticketStatusPresentation";
import type { ITicket } from "../../models/ITicket";
import styles from "../../styles/TicketDetailSummary.module.scss";

export interface ITicketDetailSummaryProps { ticket: ITicket; }

const getSlaDetail = (ticket: ITicket): string => {
  if (ticket.slaRelationState === "Missing") return "Chưa khởi tạo SLA";
  if (ticket.slaRelationState === "Invalid") return "Lỗi liên kết SLA";
  if (ticket.slaRelationState === "Unavailable") return "Không thể kiểm tra SLA";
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
  const collaboratorEmails = (ticket.participants || [])
    .filter((participant) => participant.isActive && participant.role === "Collaborator")
    .map((participant) => participant.email);

  return (
    <section className={styles.summary} aria-label="Tóm tắt phiếu yêu cầu">
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>PHIẾU YÊU CẦU</span>
          <h2>{ticket.ticketNumber}</h2>
          {summaryText && <p className={styles.subject}>{summaryText}</p>}
        </div>
        <span className={styles.status}><Icon aria-hidden="true" iconName="CircleFill" />{getTicketStatusPresentation(ticket.status).label}</span>
      </header>
      <dl>
        <SummaryItem icon="Contact" label="Người yêu cầu" value={getRequesterDisplay(ticket)} />
        <SummaryItem icon="Building" label="Khách hàng" value={getCustomerDisplay(ticket)} />
        <SummaryItem icon="ProjectDocument" label="Dự án HTKT" value={getProjectDisplay(ticket)} />
        <SummaryItem icon="DeviceRun" label="Thiết bị / Seri" value={getDeviceDisplay(ticket)} />
        <SummaryItem icon="Tag" label="Loại yêu cầu" value={formatTicketTypeDisplay(ticket.ticketType) || "Chưa phân loại"} />
        <SummaryItem icon="RampUp" label="Độ ưu tiên" value={ticket.priority || "Chưa thiết lập"} />
        <SummaryItem icon="Warning" label="Mức độ nghiêm trọng" value={ticket.severity || (ticket.severityId ? `Mức ${ticket.severityId}` : "Chưa phân loại")} />
        <SummaryItem icon="Inbox" label="Kênh tiếp nhận" value={ticket.source || "Portal"} />
        <SummaryItem icon="UserFollowed" label="Người xử lý" value={ticket.assigneeEmail || "Chưa gán chuyên viên"} />
        <SummaryItem
          icon="People"
          label="Người phối hợp"
          value={collaboratorEmails.length ? collaboratorEmails.join(", ") : "Chưa có người phối hợp"}
        />
        <SummaryItem icon="Clock" label="SLA" value={getSlaDetail(ticket)} />
        <SummaryItem icon="Category" label="Danh mục hỗ trợ" value={ticket.categoryId === undefined ? "Chưa phân loại" : `Danh mục #${ticket.categoryId}`} />
      </dl>
      {descriptionText && (
        <div className={styles.descriptionBlock}>
          <h3>Mô tả chi tiết</h3>
          <div className={styles.descriptionText}>{descriptionText}</div>
        </div>
      )}
      {(ticket.rootCause || ticket.workaround || ticket.resolution) && (
        <section className={styles.descriptionBlock} aria-labelledby="ticket-resolution-content">
          <h3 id="ticket-resolution-content">Nội dung xử lý</h3>
          <dl>
            <SummaryItem icon="SearchIssue" label="Nguyên nhân gốc" value={ticket.rootCause || "Chưa cập nhật"} />
            <SummaryItem icon="Repair" label="Giải pháp tạm thời" value={ticket.workaround || "Chưa cập nhật"} />
            <SummaryItem icon="CompletedSolid" label="Giải pháp cuối cùng" value={ticket.resolution || "Chưa cập nhật"} />
          </dl>
        </section>
      )}
      {ticket.attachments && ticket.attachments.length > 0 && (
        <section aria-labelledby="ticket-attachments" style={{ marginTop: 16 }}>
          <h3 id="ticket-attachments" style={{ margin: "0 0 10px", fontSize: 15 }}>Tài liệu đính kèm</h3>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {ticket.attachments.map((attachment) => (
              <li key={attachment.uniqueId || attachment.serverRelativeUrl}>
                <a href={attachment.absoluteUrl} target="_blank" rel="noreferrer">
                  {attachment.fileName}
                </a>
                {attachment.length !== undefined ? ` (${attachment.length} bytes)` : ""}
              </li>
            ))}
          </ul>
        </section>
      )}
      <SlaMilestoneSummary ticket={ticket} />
    </section>
  );
};

interface ISlaMilestoneRow {
  label: string;
  dueAt?: Date;
  actualAt?: Date;
}

const SlaMilestoneSummary: React.FC<{ ticket: ITicket }> = ({ ticket }) => {
  if (ticket.slaRelationState && ticket.slaRelationState !== "Linked") return null;
  const snapshot = ticket.slaSnapshot;
  if (!snapshot) return null;
  const rows: readonly ISlaMilestoneRow[] = [
    { label: "Phản hồi đầu tiên", dueAt: snapshot.responseDueAt, actualAt: ticket.firstResponseAt },
    { label: "Làm trực tiếp", dueAt: snapshot.onsiteDueAt, actualAt: ticket.onsiteAt },
    { label: "Khắc phục tạm thời", dueAt: snapshot.workaroundDueAt, actualAt: ticket.workaroundAt },
    { label: "Xử lý hoàn tất", dueAt: snapshot.resolutionDueAt, actualAt: ticket.resolvedAt },
    { label: "Đóng phiếu", actualAt: ticket.closedAt },
  ];
  const formatDate = (value?: Date): string => value ? value.toLocaleString("vi-VN") : "—";
  const getStatus = (row: ISlaMilestoneRow): string => {
    if (!row.dueAt && !row.actualAt) return "Không áp dụng";
    if (row.actualAt && row.dueAt) return row.actualAt.getTime() <= row.dueAt.getTime() ? "Met" : "Breached";
    if (row.actualAt) return "Met";
    return snapshot.state || "OnTrack";
  };

  return (
    <section aria-labelledby="ticket-sla-milestones" style={{ marginTop: 16 }}>
      <h3 id="ticket-sla-milestones" style={{ margin: "0 0 10px", fontSize: 15 }}>Các mốc SLA</h3>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: "8px", borderBottom: "1px solid #e2e8f0" }}>Mốc SLA</th>
              <th style={{ textAlign: "left", padding: "8px", borderBottom: "1px solid #e2e8f0" }}>Mốc thời gian</th>
              <th style={{ textAlign: "left", padding: "8px", borderBottom: "1px solid #e2e8f0" }}>Thực tế</th>
              <th style={{ textAlign: "left", padding: "8px", borderBottom: "1px solid #e2e8f0" }}>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <td style={{ padding: "8px", borderBottom: "1px solid #f1f5f9" }}>{row.label}</td>
                <td style={{ padding: "8px", borderBottom: "1px solid #f1f5f9" }}>{formatDate(row.dueAt)}</td>
                <td style={{ padding: "8px", borderBottom: "1px solid #f1f5f9" }}>{formatDate(row.actualAt)}</td>
                <td style={{ padding: "8px", borderBottom: "1px solid #f1f5f9", fontWeight: 600 }}>{formatSlaStateDisplay(getStatus(row))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

const SummaryItem: React.FC<{ icon: string; label: string; value: string }> = ({ icon, label, value }) => (
  <div className={styles.item}>
    <Icon aria-hidden="true" iconName={icon} />
    <div><dt>{label}</dt><dd>{value}</dd></div>
  </div>
);
