import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { ITicket } from "../../models/ITicket";
import styles from "./TicketActionPanel.module.scss";

export interface ITicketDataSummaryCardProps {
  ticket: ITicket;
  onEditTicket?(): void;
}

export const TicketDataSummaryCard: React.FC<ITicketDataSummaryCardProps> = ({
  ticket,
  onEditTicket,
}) => {
  const [isExpanded, setIsExpanded] = React.useState(false);

  const customerDisplay = (ticket as any).customerName || ticket.customerSnapshot?.name || ticket.customerSnapshot?.code || "Chưa xác định";
  const projectDisplay = (ticket as any).projectName || ticket.projectSnapshot?.name || ticket.projectSnapshot?.code || "Chưa xác định";
  const deviceDisplay = (ticket as any).deviceName || (ticket as any).serial || ticket.deviceSnapshot?.name || ticket.deviceSnapshot?.code || ticket.serialNumber || "Không có";

  return (
    <div className={styles.summaryCard}>
      <div className={styles.summaryCardHeader}>
        <div className={styles.summaryTitleBox}>
          <h5>1. Xác nhận Dữ liệu Ticket</h5>
          <span className={styles.ticketCodeBadge}>{ticket.ticketNumber || `#${ticket.id}`}</span>
        </div>
        <div className={styles.summaryActions}>
          <button
            type="button"
            className={styles.textBtn}
            onClick={() => setIsExpanded((prev) => !prev)}
          >
            <Icon iconName={isExpanded ? "ChevronUp" : "ChevronDown"} />
            {isExpanded ? "Thu gọn" : "Xem đầy đủ"}
          </button>
          {onEditTicket && (
            <button
              type="button"
              className={styles.textBtnPrimary}
              onClick={onEditTicket}
            >
              <Icon iconName="Edit" /> Chỉnh sửa
            </button>
          )}
        </div>
      </div>

      <dl className={styles.dataGrid}>
        <div>
          <dt>Khách hàng:</dt>
          <dd>{customerDisplay}</dd>
        </div>
        <div>
          <dt>Dự án hỗ trợ:</dt>
          <dd>{projectDisplay}</dd>
        </div>
        <div>
          <dt>Tài sản / Thiết bị:</dt>
          <dd>{deviceDisplay}</dd>
        </div>
        <div>
          <dt>Người yêu cầu:</dt>
          <dd>
            {ticket.requesterName || ticket.requesterEmail ? (
              <>
                {ticket.requesterName} {ticket.requesterEmail ? `(${ticket.requesterEmail})` : ""}
              </>
            ) : (
              "Chưa xác định"
            )}
          </dd>
        </div>
      </dl>

      {isExpanded && (
        <div className={styles.expandedDetails}>
          <div className={styles.detailRow}>
            <strong>Priority ban đầu:</strong> <span>{ticket.priority || "Chưa xác định"}</span>
          </div>
          <div className={styles.detailRow}>
            <strong>Kênh tiếp nhận:</strong> <span>{ticket.source || "Portal"}</span>
          </div>
          {ticket.description && (
            <div className={styles.detailBlock}>
              <strong>Mô tả chi tiết:</strong>
              <p>{ticket.description}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
