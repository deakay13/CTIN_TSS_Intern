import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IWorklog } from "../../models/IWorklog";
import { ACTIVITY_TYPE_LABELS } from "../../models/IWorklog";
import styles from "./WorklogMobileCard.module.scss";

interface IWorklogMobileCardProps {
  item: IWorklog;
  canEdit: boolean;
  onEdit: (item: IWorklog) => void;
  onDelete: (item: IWorklog) => void;
  onClick: (item: IWorklog) => void;
}

const WorklogMobileCard: React.FC<IWorklogMobileCardProps> = ({
  item,
  canEdit,
  onEdit,
  onDelete,
  onClick,
}) => {
  const hasRisk = !!item.risk && item.risk.trim().length > 0;
  
  return (
    <div 
      className={`${styles.card} ${hasRisk ? styles.hasRisk : ""}`}
      onClick={() => onClick(item)}
    >
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.typeBadge}>
            {item.activityType ? ACTIVITY_TYPE_LABELS[item.activityType] : "Khác"}
          </span>
          <h3 className={styles.title}>
            {item.projectTitle || item.planTitle || "Nhật ký công việc không tên"}
          </h3>
          <p className={`${styles.desc} ${hasRisk ? styles.riskText : ""}`}>
            {hasRisk && <Icon iconName="Warning" style={{ marginRight: 4, fontWeight: 'bold' }} />}
            {item.description || <i>Không có mô tả</i>}
          </p>
        </div>
      </div>

      <div className={styles.gridInfo}>
        <div className={styles.infoItem}>
          <span className={styles.label}>Giai đoạn</span>
          <span className={styles.value}>
            <Icon iconName="Timeline" />
            {item.phaseTitle || "—"}
          </span>
        </div>
        <div className={styles.infoItem}>
          <span className={styles.label}>Trạng thái</span>
          <span className={styles.value}>
            <Icon iconName="StatusCircleRing" />
            {item.statusTitle || "—"}
          </span>
        </div>
        <div className={styles.infoItem}>
          <span className={styles.label}>Thời lượng</span>
          <span className={styles.value}>
            <Icon iconName="Clock" />
            {item.effort} ngày
          </span>
        </div>
        <div className={styles.infoItem}>
          <span className={styles.label}>Cảnh báo</span>
          <span className={styles.value} style={{ color: hasRisk ? "#e3000f" : "#10b981" }}>
            <Icon iconName={hasRisk ? "Warning" : "CheckMark"} />
            {hasRisk ? "Có rủi ro" : "Bình thường"}
          </span>
        </div>
      </div>

      <div className={styles.footer}>
        <div className={styles.employeeInfo}>
          <Icon iconName="Contact" />
          <span>{item.employeeName}</span>
        </div>

        {canEdit && (
          <div className={styles.actions}>
            <div
              className={styles.actionBtn}
              onClick={(e) => {
                e.stopPropagation();
                onEdit(item);
              }}
            >
              <Icon iconName="Edit" />
            </div>
            <div
              className={`${styles.actionBtn} ${styles.deleteBtn}`}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(item);
              }}
            >
              <Icon iconName="Delete" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default WorklogMobileCard;
