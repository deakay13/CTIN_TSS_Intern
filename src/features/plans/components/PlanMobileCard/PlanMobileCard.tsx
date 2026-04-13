import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IPlan } from "../../models/IPlan";
import { ACTIVITY_TYPE_LABELS } from "../../models/IPlan";
import { convertToVietnameseFormat } from "@core/helper";
import styles from "./PlanMobileCard.module.scss";

interface IPlanMobileCardProps {
  plan: IPlan;
  onEdit?: (plan: IPlan) => void;
  onDelete?: (plan: IPlan) => void;
  onClick?: (plan: IPlan) => void;
}

const PlanMobileCard: React.FC<IPlanMobileCardProps> = ({
  plan,
  onEdit,
  onDelete,
  onClick,
}) => {
  const activityLabel = ACTIVITY_TYPE_LABELS[plan.activityType] || plan.activityType;

  const endDateDisplay = plan.endDate
    ? (() => {
        try {
          return convertToVietnameseFormat(plan.endDate);
        } catch {
          return plan.endDate;
        }
      })()
    : null;

  return (
    <div
      className={styles.card}
      onClick={() => onClick?.(plan)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onClick?.(plan)}
    >
      {/* ── Top bar: Type & Status ── */}
      <div className={styles.cardTopBar}>
        <div className={styles.cardCodes}>
          <span className={`${styles.typeBadge} ${(styles as Record<string, string>)[`type${plan.activityType}`] ?? ""}`}>
            {activityLabel}
          </span>
        </div>
        {plan.statusTitle && (
          <span className={styles.statusBadge}>{plan.statusTitle}</span>
        )}
      </div>

      {/* ── Title ── */}
      <div className={styles.cardTitle}>{plan.title}</div>

      {/* ── Info grid (2 columns) ── */}
      <div className={styles.cardGrid}>
        <div className={styles.cardField}>
          <span className={styles.fieldLabel}>Danh mục</span>
          <span className={styles.fieldValue}>{plan.categoryTitle || "—"}</span>
        </div>
        <div className={styles.cardField}>
          <span className={`${styles.fieldLabel} ${styles.fieldLabelMuted}`}>Hạn chót</span>
          <span className={styles.fieldValue}>{endDateDisplay || "—"}</span>
        </div>

        {plan.content && (
          <div className={`${styles.cardField} ${styles.fieldFullWidth}`}>
            <span className={styles.fieldLabel}>Chi tiết công việc</span>
            <span className={styles.fieldValue} style={{ whiteSpace: "normal" }}>
              {plan.content.length > 80
                ? plan.content.substring(0, 80) + "..."
                : plan.content}
            </span>
          </div>
        )}
      </div>

      {/* ── Action buttons ── */}
      <div
        className={styles.cardActions}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className={styles.actionBtnView}
          onClick={() => onClick && onClick(plan)}
        >
          <Icon iconName="View" />
          <span>Xem</span>
        </button>

        {(onEdit || onDelete) && (
          <>
            <div className={styles.actionDivider} />
            {onEdit && (
              <button
                type="button"
                className={styles.actionBtnEdit}
                onClick={() => onEdit(plan)}
              >
                <Icon iconName="Edit" />
                <span>Sửa</span>
              </button>
            )}
            {onDelete && (
              <>
                <div className={styles.actionDivider} />
                <button
                  type="button"
                  className={styles.actionBtnDelete}
                  onClick={() => onDelete(plan)}
                >
                  <Icon iconName="Delete" />
                  <span>Xoá</span>
                </button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default PlanMobileCard;
