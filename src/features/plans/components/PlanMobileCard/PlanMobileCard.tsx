import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IPlan } from "../../models/IPlan";
import { ACTIVITY_TYPE_LABELS } from "../../models/IPlan";
import { convertToVietnameseFormat } from "@core/helper";
import { usePlanContext } from "../../context/PlanContext";
import { getCurrentWeek } from "@features/reports/services/WeekHelper";
import styles from "./PlanMobileCard.module.scss";

function getISOWeekInfo(d: Date): { week: number; year: number } {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return {
    week: Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7),
    year: date.getUTCFullYear(),
  };
}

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

  const currentWeekInfo = getCurrentWeek();
  const modifiedDate = plan.modifiedAt ? new Date(plan.modifiedAt) : null;
  const modifiedWeekInfo = modifiedDate ? getISOWeekInfo(modifiedDate) : null;
  const isCurrentWeek =
    modifiedWeekInfo?.week === currentWeekInfo.week &&
    modifiedWeekInfo?.year === currentWeekInfo.year;

  const ctx = usePlanContext();
  const currentStatus = React.useMemo(
    () => ctx.categories?.find((c) => c.id === plan.statusId),
    [ctx.categories, plan.statusId]
  );
  
  const isOverdue =
    !!plan.endDate &&
    ctx.categoryMetaLoaded &&
    !!currentStatus &&
    currentStatus.isFinish !== true &&
    new Date(plan.endDate).getTime() < new Date().getTime() - 86400000;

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
          <span className={styles.fieldLabel}>Công nghệ</span>
          <span className={styles.fieldValue}>{plan.categoryTitle || "—"}</span>
        </div>
        <div className={styles.cardField}>
          <span className={`${styles.fieldLabel} ${styles.fieldLabelMuted}`}>Hạn chót</span>
          <span className={styles.fieldValue}>
            {endDateDisplay || "—"}
            {isOverdue && <span className={styles.overdueBadge}>Trễ hạn</span>}
          </span>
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

      {/* ── Modified timestamp ── */}
      {modifiedDate && (
        <div className={styles.cardModified}>
          <span
            className={`${styles.weekBadge} ${isCurrentWeek ? styles.weekBadgeCurrent : styles.weekBadgeOld}`}
          >
            Tuần {modifiedWeekInfo?.week}
          </span>
          <span className={styles.modifiedTime}>
            {modifiedDate.toLocaleDateString("vi-VN", {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
            })}{" "}
            {modifiedDate.toLocaleTimeString("vi-VN", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        </div>
      )}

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
