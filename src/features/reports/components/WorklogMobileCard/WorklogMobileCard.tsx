import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { formatEffortDaysFromHours } from "@core/helper";
import type { IWorklog } from "../../models/IWorklog";
import { ACTIVITY_TYPE_LABELS } from "../../models/IWorklog";
import styles from "./WorklogMobileCard.module.scss";

interface IWorklogMobileCardProps {
  item: IWorklog;
  canEdit: boolean;
  showEmployee?: boolean;
  onEdit: (item: IWorklog) => void;
  onDelete: (item: IWorklog) => void;
  onClick: (item: IWorklog) => void;
}

const WorklogMobileCard: React.FC<IWorklogMobileCardProps> = ({
  item,
  canEdit,
  showEmployee = false,
  onEdit,
  onDelete,
  onClick,
}) => {
  const hasRisk = !!item.risk && item.risk.trim().length > 0;
  const label = item.projectTitle || item.planTitle || "Nhật ký công việc";

  return (
    <div
      className={`${styles.card} ${hasRisk ? styles.hasRisk : ""}`}
      onClick={() => onClick(item)}
    >
      {/* ── Dòng 1: Meta + Actions ── */}
      <div className={styles.topRow}>
        <div className={styles.metaGroup}>
          <span className={styles.typeBadge}>
            {item.activityType ? ACTIVITY_TYPE_LABELS[item.activityType] : "Khác"}
          </span>
          {item.phaseTitle && (
            <span className={styles.phaseTag}>{item.phaseTitle}</span>
          )}
          {item.statusTitle && (
            <span className={styles.statusTag}>{item.statusTitle}</span>
          )}
          {item.activityType === "Project" && item.scope && (
            <span className={styles.phaseTag}>{item.scope}</span>
          )}
        </div>

        <div className={styles.rightGroup}>
          <span className={styles.effortChip}>
            <Icon iconName="Clock" />
            {formatEffortDaysFromHours(item.effort)} ngày
          </span>
          {canEdit && (
            <>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={(e) => { e.stopPropagation(); onEdit(item); }}
                title="Sửa"
              >
                <Icon iconName="Edit" />
              </button>
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.deleteBtn}`}
                onClick={(e) => { e.stopPropagation(); onDelete(item); }}
                title="Xoá"
              >
                <Icon iconName="Delete" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Dòng 2: Tiêu đề ── */}
      <div className={styles.title}>{label}</div>

      {/* ── Dòng 3: Nhân viên / Mô tả / Rủi ro ── */}
      {(item.description || item.currentProgress || hasRisk || showEmployee) && (
        <div className={styles.bottomRow}>
          {showEmployee && (
            <span className={styles.employeeChip}>
              <Icon iconName="Contact" />
              {item.employeeName}
            </span>
          )}
          {hasRisk && (
            <span className={styles.riskChip}>
              <Icon iconName="Warning" />
              Có rủi ro
            </span>
          )}
          {item.currentProgress && (
            <span className={styles.desc}>{item.currentProgress}</span>
          )}
          {item.description && (
            <span className={styles.desc}>{item.description}</span>
          )}
        </div>
      )}
    </div>
  );
};

export default WorklogMobileCard;
