import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { useIsMobile } from "@core/hooks";

import {
  formatSlaStateDisplay,
  formatSupportContact,
  formatSupportText,
  formatTicketTypeDisplay,
} from "@features/supportCore";
import { getTicketStatusPresentation } from "../ticketStatusPresentation";
import { getTicketSeverityDisplay } from "../../ticketSeverityPresentation";
import type { ITicket } from "../../models/ITicket";
import styles from "../../styles/TicketDetailSummary.module.scss";

export interface ITicketDetailSummaryProps {
  ticket: ITicket;
  actions?: React.ReactNode;
  onBack?: () => void;
}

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
  return ticket.customerId ? `Khách hàng #${ticket.customerId}` : "Chưa gắn khách hàng";
};

const getProjectDisplay = (ticket: ITicket): string => {
  if (ticket.projectSnapshot?.name) return ticket.projectSnapshot.name;
  if (ticket.projectSnapshot?.code) return ticket.projectSnapshot.code;
  return ticket.supportProjectId ? `Dự án #${ticket.supportProjectId}` : "Chưa gắn dự án";
};

const getDeviceNameDisplay = (ticket: ITicket): string =>
  ticket.deviceSnapshot?.name || (ticket.assetId ? `Thiết bị #${ticket.assetId}` : "Chưa gắn thiết bị");

const getSerialDisplay = (ticket: ITicket): string =>
  ticket.serialNumber || ticket.deviceSnapshot?.serialNumber || "Chưa có số serial";

const getRequesterDisplay = (ticket: ITicket): string => {
  return formatSupportContact(ticket.requesterName, ticket.requesterEmail, "Chưa xác định");
};

const getSeverityDisplay = (ticket: ITicket): string => {
  return getTicketSeverityDisplay(ticket);
};

const getBadgeType = (label: string, value: string): string | undefined => {
  if (label === "Độ ưu tiên") {
    if (value.startsWith("P1")) return "p1";
    if (value.startsWith("P2")) return "p2";
    if (value.startsWith("P3")) return "p3";
    if (value.startsWith("P4")) return "p4";
    return "priority";
  }
  if (label === "Mức độ nghiêm trọng") {
    if (value.includes("Khẩn cấp")) return "urgent";
    if (value === "Out of scope") return "outOfScope";
    return "severity";
  }
  if (label === "Loại yêu cầu") return "type";
  if (label === "Kênh tiếp nhận") return "channel";
  return undefined;
};

interface ISlaMilestoneRow {
  label: string;
  dueAt?: Date;
  actualAt?: Date;
}

export const TicketDetailSummary: React.FC<ITicketDetailSummaryProps> = ({ ticket, actions, onBack }) => {
  const isMobile = useIsMobile(768);
  const descriptionText = formatSupportText(ticket.description);
  const collaboratorEmails = (ticket.participants || [])
    .filter((participant) => participant.isActive && participant.role === "Collaborator")
    .map((participant) => participant.email);

  const statusInfo = getTicketStatusPresentation(ticket.status);

  return (
    <section className={styles.summary} aria-label="Tóm tắt phiếu yêu cầu">
      {((onBack && (!isMobile || !actions)) || actions) && (
        <div className={styles.navigationRow}>
          {onBack && (!isMobile || !actions) ? (
            <button
              type="button"
              className={styles.backButton}
              onClick={onBack}
              aria-label="Quay lại danh sách"
              title="Quay lại danh sách"
            >
              <span className={styles.iconBadge}>
                <Icon aria-hidden="true" iconName="Back" />
              </span>
              <span>Quay lại danh sách</span>
            </button>
          ) : (
            !actions && <div />
          )}
          {actions && <div className={styles.navigationActions}>{actions}</div>}
        </div>
      )}
      <header className={styles.header}>
        <div className={styles.headerContent}>
          <div className={styles.headerTopLine}>
            <span className={styles.eyebrow}>
              <Icon aria-hidden="true" iconName="Ticket" />
              PHIẾU YÊU CẦU
            </span>
            <h2 className={styles.ticketNumber}>{ticket.ticketNumber}</h2>
          </div>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.status} data-tone={statusInfo.tone}>
            <Icon aria-hidden="true" iconName="CircleFill" />
            {statusInfo.label}
          </span>
        </div>
      </header>

      <div className={styles.sectionsContainer}>
        {/* Nhóm 1: Bối cảnh khách hàng & Thiết bị */}
        <section className={styles.groupCard} aria-label="Bối cảnh khách hàng và thiết bị">
          <div className={styles.groupHeader}>
            <Icon aria-hidden="true" iconName="CityNext" />
            <span>Khách hàng & Thiết bị</span>
          </div>
          <dl className={styles.groupGrid}>
            <SummaryItem icon="CityNext" label="Khách hàng" value={getCustomerDisplay(ticket)} />
            <SummaryItem icon="ProjectDocument" label="Dự án HTKT" value={getProjectDisplay(ticket)} />
            <SummaryItem icon="Inbox" label="Kênh tiếp nhận" value={ticket.source || "Portal"} />
            <SummaryItem icon="Devices3" label="Tên thiết bị" value={getDeviceNameDisplay(ticket)} />
            <SummaryItem icon="NumberField" label="Số serial" value={getSerialDisplay(ticket)} />
          </dl>
        </section>

        {/* Nhóm 2: Phân loại & Mức độ ưu tiên */}
        <section className={styles.groupCard} aria-label="Phân loại và mức độ ưu tiên">
          <div className={styles.groupHeader}>
            <Icon aria-hidden="true" iconName="Tag" />
            <span>Phân loại & Mức độ</span>
          </div>
          <dl className={styles.groupGrid}>
            <SummaryItem icon="Tag" label="Loại yêu cầu" value={formatTicketTypeDisplay(ticket.ticketType) || "Chưa phân loại"} />
            <SummaryItem icon="Flag" label="Độ ưu tiên" value={ticket.priority || "Chưa thiết lập"} />
            <SummaryItem icon="Warning" label="Mức độ nghiêm trọng" value={getSeverityDisplay(ticket)} />
            <SummaryItem icon="Clock" label="SLA" value={getSlaDetail(ticket)} />
            <SummaryItem icon="FolderOpen" label="Danh mục hỗ trợ" value={ticket.categoryId === undefined ? "Chưa phân loại" : `Danh mục #${ticket.categoryId}`} />
          </dl>
        </section>

        {/* Nhóm 3: Nhân sự phụ trách */}
        <section className={styles.groupCard} aria-label="Nhân sự phụ trách">
          <div className={styles.groupHeader}>
            <Icon aria-hidden="true" iconName="People" />
            <span>Nhân sự phụ trách</span>
          </div>
          <dl className={styles.groupGrid}>
            <SummaryItem icon="Contact" label="Người yêu cầu" value={getRequesterDisplay(ticket)} />
            <SummaryItem icon="UserFollowed" label="Người xử lý" value={formatSupportContact(ticket.assigneeName, ticket.assigneeEmail, "Chưa gán chuyên viên")} />
            <SummaryItem
              icon="People"
              label="Người phối hợp"
              value={collaboratorEmails.length ? collaboratorEmails.join(", ") : "Chưa có người phối hợp"}
            />
          </dl>
        </section>
      </div>

      {descriptionText && (
        <section className={styles.descriptionBlock} aria-labelledby="ticket-detail-description">
          <h3 id="ticket-detail-description" className={styles.descriptionTitle}>
            <Icon aria-hidden="true" iconName="TextDocument" />
            Mô tả chi tiết
          </h3>
          <div className={styles.descriptionText}>{descriptionText}</div>
        </section>
      )}

      {(ticket.rootCause || ticket.workaround || ticket.resolution) && (
        <section className={styles.descriptionBlock} aria-labelledby="ticket-resolution-content">
          <h3 id="ticket-resolution-content" className={styles.descriptionTitle}>
            <Icon aria-hidden="true" iconName="Repair" />
            Nội dung xử lý
          </h3>
          <dl className={styles.resolutionGrid}>
            <SummaryItem icon="SearchIssue" label="Nguyên nhân gốc" value={ticket.rootCause || "Chưa cập nhật"} />
            <SummaryItem icon="Repair" label="Giải pháp tạm thời" value={ticket.workaround || "Chưa cập nhật"} />
            <SummaryItem icon="CompletedSolid" label="Giải pháp cuối cùng" value={ticket.resolution || "Chưa cập nhật"} />
          </dl>
        </section>
      )}

      {ticket.attachments && ticket.attachments.length > 0 && (
        <section aria-labelledby="ticket-attachments" className={styles.attachmentSection}>
          <h3 id="ticket-attachments" className={styles.attachmentTitle}>
            <Icon aria-hidden="true" iconName="Attach" />
            Tài liệu đính kèm ({ticket.attachments.length})
          </h3>
          <div className={styles.attachmentList}>
            {ticket.attachments.map((attachment) => (
              <a
                key={attachment.uniqueId || attachment.serverRelativeUrl}
                href={attachment.absoluteUrl}
                target="_blank"
                rel="noreferrer"
                className={styles.attachmentChip}
              >
                <Icon aria-hidden="true" iconName="Document" className={styles.attachmentIcon} />
                <span className={styles.attachmentName}>{attachment.fileName}</span>
                {attachment.length !== undefined && (
                  <span className={styles.attachmentSize}>
                    {attachment.length > 1024 * 1024
                      ? `${(attachment.length / (1024 * 1024)).toFixed(1)} MB`
                      : `${Math.round(attachment.length / 1024)} KB`}
                  </span>
                )}
              </a>
            ))}
          </div>
        </section>
      )}

      <SlaMilestoneSummary ticket={ticket} />
    </section>
  );
};

const SlaMilestoneSummary: React.FC<{ ticket: ITicket }> = ({ ticket }) => {
  const snapshot = ticket.slaSnapshot;
  if (!snapshot) return null;
  const rows: ISlaMilestoneRow[] = [
    { label: "Tiếp nhận ban đầu", dueAt: snapshot.responseDueAt, actualAt: ticket.firstResponseAt },
    { label: "Có mặt hiện trường", dueAt: snapshot.onsiteDueAt, actualAt: ticket.onsiteAt },
    { label: "Xử lý hoàn tất", dueAt: snapshot.resolutionDueAt, actualAt: ticket.resolvedAt },
    { label: "Đóng phiếu", actualAt: ticket.closedAt },
  ];
  const formatDate = (value?: Date): string => (value ? value.toLocaleString("vi-VN") : "—");
  const getStatus = (row: ISlaMilestoneRow): string => {
    if (!row.dueAt && !row.actualAt) return "Không áp dụng";
    if (row.actualAt && row.dueAt) return row.actualAt.getTime() <= row.dueAt.getTime() ? "Met" : "Breached";
    if (row.dueAt && row.dueAt.getTime() < Date.now()) return "Breached";
    return snapshot.state || "OnTrack";
  };

  const getSlaTone = (rawStatus: string): string => {
    if (rawStatus === "Met") return "success";
    if (rawStatus === "Breached") return "danger";
    if (rawStatus === "OnTrack") return "info";
    if (rawStatus === "Warning") return "warning";
    return "neutral";
  };

  return (
    <section aria-labelledby="ticket-sla-milestones" className={styles.slaSection}>
      <h3 id="ticket-sla-milestones" className={styles.slaTitle}>
        <Icon aria-hidden="true" iconName="Clock" />
        Các mốc SLA
      </h3>
      <div className={styles.tableCard}>
        <table className={styles.slaTable}>
          <thead>
            <tr>
              <th>Mốc SLA</th>
              <th>Mốc thời gian</th>
              <th>Thực tế</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const statusRaw = getStatus(row);
              const tone = getSlaTone(statusRaw);
              return (
                <tr key={row.label}>
                  <td className={styles.slaLabelCell}>{row.label}</td>
                  <td className={styles.slaTimeCell}>{formatDate(row.dueAt)}</td>
                  <td className={styles.slaTimeCell}>{formatDate(row.actualAt)}</td>
                  <td className={styles.slaStatusCell}>
                    <span className={styles.slaBadge} data-tone={tone}>
                      <span className={styles.slaDot} aria-hidden="true" />
                      {formatSlaStateDisplay(statusRaw)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};

const SummaryItem: React.FC<{
  icon: string;
  label: string;
  value: string;
  isWide?: boolean;
}> = ({ icon, label, value, isWide }) => {
  const badgeType = getBadgeType(label, value);
  return (
    <div className={styles.item} data-wide={isWide ? "true" : undefined}>
      <div className={styles.iconBox}>
        <Icon aria-hidden="true" iconName={icon} />
      </div>
      <div className={styles.itemContent}>
        <dt>{label}</dt>
        <dd data-badge={badgeType}>{value}</dd>
      </div>
    </div>
  );
};
