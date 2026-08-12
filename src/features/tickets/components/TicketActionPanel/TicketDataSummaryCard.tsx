import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { ITicket } from "../../models/ITicket";
import styles from "./TicketActionPanel.module.scss";

export interface ITicketDataSummaryCardProps {
  ticket: ITicket;
}

export const TicketDataSummaryCard: React.FC<ITicketDataSummaryCardProps> = ({
  ticket,
}) => {
  const [isExpanded, setIsExpanded] = React.useState(false);

  const customerDisplay = ticket.customerSnapshot?.name || ticket.customerSnapshot?.code || "Chưa xác định";
  const projectDisplay = ticket.projectSnapshot?.name || ticket.projectSnapshot?.code || "Chưa xác định";
  const deviceDisplay = ticket.deviceSnapshot?.name || ticket.deviceSnapshot?.code || ticket.serialNumber || "Không có";

  return (
    <div className={styles.summaryCard}>
      <div className={styles.summaryCardHeader}>
        <div className={styles.summaryTitleBox}>
          <h5>1. Xác nhận dữ liệu phiếu</h5>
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
            <strong>Mức ưu tiên ban đầu:</strong> <span>{ticket.priority || "Chưa xác định"}</span>
          </div>
          <div className={styles.detailRow}>
            <strong>Kênh tiếp nhận:</strong> <span>{ticket.source || "Portal"}</span>
          </div>
          <div className={styles.detailRow}>
            <strong>Công nghệ:</strong> <span>{ticket.technologyKey || "Chưa phân loại"}</span>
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
