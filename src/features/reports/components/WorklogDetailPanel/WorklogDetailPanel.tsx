import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { SidePanel } from "@core/ui/SidePanel";
import { formatEffortWithDayUnitFromHours } from "@core/helper";
import { ACTIVITY_TYPE_LABELS } from "../../models/IWorklog";
import type { IWorklog } from "../../models/IWorklog";
import styles from "./WorklogDetailPanel.module.scss";

interface IWorklogDetailPanelProps {
  item: IWorklog | null;
  isOpen: boolean;
  onClose: () => void;
  canEdit: boolean;
  onEdit: (item: IWorklog) => void;
  onDelete: (item: IWorklog) => void;
}

const DetailField: React.FC<{ label: string; children: React.ReactNode; fullWidth?: boolean }> = ({
  label,
  children,
  fullWidth,
}) => (
  <div className={`${styles.field} ${fullWidth ? styles.fieldFull : ""}`}>
    <dt className={styles.fieldLabel}>{label}</dt>
    <dd className={styles.fieldValue}>{children || "—"}</dd>
  </div>
);

type WorklogBadgeTone = "neutral" | "info" | "success" | "warning" | "danger";

function getBadgeClass(tone: WorklogBadgeTone): string {
  switch (tone) {
    case "success":
      return styles.badgeSuccess;
    case "warning":
      return styles.badgeWarning;
    case "danger":
      return styles.badgeDanger;
    case "info":
      return styles.badgeInfo;
    default:
      return styles.badgeNeutral;
  }
}

function getStatusTone(value?: string): WorklogBadgeTone {
  const text = (value || "").trim().toLocaleLowerCase("vi-VN");

  if (!text) return "neutral";
  if (text.includes("khó") || text.includes("rủi ro") || text.includes("fail") || text.includes("lỗi")) return "danger";
  if (text.includes("chờ") || text.includes("tạm") || text.includes("pending")) return "warning";
  if (text.includes("hoàn thành") || text.includes("xong") || text.includes("đã")) return "success";
  if (text.includes("đang") || text.includes("thực hiện") || text.includes("triển khai")) return "info";

  return "neutral";
}

const DetailBadge: React.FC<{
  children: React.ReactNode;
  tone?: WorklogBadgeTone;
  iconName?: string;
}> = ({ children, tone = "neutral", iconName }) => (
  <span className={`${styles.detailBadge} ${getBadgeClass(tone)}`}>
    {iconName && <Icon iconName={iconName} className={styles.detailBadgeIcon} />}
    <span>{children}</span>
  </span>
);

const SummaryCard: React.FC<{
  label: string;
  value: React.ReactNode;
  iconName: string;
  emphasized?: boolean;
}> = ({ label, value, iconName, emphasized }) => (
  <div className={styles.summaryCard}>
    <Icon iconName={iconName} className={styles.summaryIcon} />
    <div className={styles.summaryText}>
      <span className={styles.summaryLabel}>{label}</span>
      <strong className={emphasized ? styles.summaryValueStrong : styles.summaryValue}>
        {value || "—"}
      </strong>
    </div>
  </div>
);

export const WorklogDetailPanel: React.FC<IWorklogDetailPanelProps> = ({
  item,
  isOpen,
  onClose,
  canEdit,
  onEdit,
  onDelete,
}) => {
  if (!item) return null;

  const footerContent = (
    <div className={styles.footerActions}>
      <button
        type="button"
        className={styles.btnGhost}
        onClick={onClose}
        aria-label="Đóng chi tiết nhật ký"
      >
        <Icon iconName="Dismiss" className={styles.btnIcon} />
        Đóng
      </button>

      {canEdit && (
        <>
          <button
            type="button"
            className={styles.btnDanger}
            onClick={() => onDelete(item)}
            aria-label="Xóa nhật ký"
          >
            <Icon iconName="Delete" className={styles.btnIcon} />
            Xóa
          </button>
          <button
            type="button"
            className={styles.btnOutlinePrimary}
            onClick={() => onEdit(item)}
            aria-label="Sửa nhật ký"
          >
            <Icon iconName="Edit" className={styles.btnIcon} />
            Chỉnh sửa
          </button>
        </>
      )}
    </div>
  );

  return (
    <SidePanel
      isOpen={isOpen}
      onClose={onClose}
      title="Chi tiết Nhật ký công việc"
      headerIcon="TextDocument"
      width="wide"
      footer={footerContent}
    >
      <section className={styles.section}>
        <div className={styles.summaryGrid}>
          <SummaryCard
            label="Nhân viên"
            value={item.employeeName}
            iconName="Contact"
            emphasized
          />
          <SummaryCard
            label="Tuần báo cáo"
            value={`Tuần ${item.week} (${item.year})`}
            iconName="CalendarWeek"
          />
          <SummaryCard
            label="Thời lượng"
            value={formatEffortWithDayUnitFromHours(item.effort)}
            iconName="Timer"
            emphasized
          />
          <SummaryCard
            label={item.activityType === "Project" ? "Dự án" : "Kế hoạch"}
            value={item.activityType === "Project" ? item.projectTitle : item.planTitle}
            iconName={item.activityType === "Project" ? "ProjectCollection" : "TaskManager"}
          />
        </div>

        <dl className={styles.fieldList}>
          <DetailField label="Loại công việc">
            <DetailBadge tone="neutral" iconName="WorkItem">
              {ACTIVITY_TYPE_LABELS[item.activityType]}
            </DetailBadge>
          </DetailField>

          <DetailField label="Giai đoạn">
            <DetailBadge tone="neutral">{item.phaseTitle || "—"}</DetailBadge>
          </DetailField>

          {item.activityType === "Project" && (
            <DetailField label="Tiến độ hiện tại" fullWidth>
              <div className={styles.descriptionBox}>
                {item.currentProgress || "—"}
              </div>
            </DetailField>
          )}

          <DetailField label={item.activityType === "Project" ? "Kết quả dự án" : "Trạng thái"}>
            <DetailBadge tone={getStatusTone(item.statusTitle)}>
              {item.statusTitle || "—"}
            </DetailBadge>
          </DetailField>

          {item.activityType === "Project" && (
            <DetailField label="Phạm vi">
              <DetailBadge tone="info">{item.scope || "—"}</DetailBadge>
            </DetailField>
          )}

          {item.categoryTitle && (
            <DetailField label="Danh mục công nghệ">
              {item.categoryTitle}
            </DetailField>
          )}

          <DetailField label="Mô tả công việc" fullWidth>
            <div className={styles.descriptionBox}>
              {item.description}
            </div>
          </DetailField>

          {(item.risk || item.recommendation) && (
            <DetailField label="Cảnh báo rủi ro / Kiến nghị" fullWidth>
              <div className={styles.riskBox}>
                {item.risk && (
                  <>
                    <div className={styles.riskHeader}>
                      <Icon iconName="Warning12" /> Rủi ro / Khó khăn:
                    </div>
                    <p className={styles.riskText}>{item.risk}</p>
                    {item.recommendation && <div style={{ height: 8 }} />}
                  </>
                )}

                {item.recommendation && (
                  <>
                    <div className={styles.riskHeader}>
                      <Icon iconName="Lightbulb" /> Đề xuất / Kiến nghị:
                    </div>
                    <p className={styles.riskText} style={{ color: "var(--color-warning-dark)" }}>
                      {item.recommendation}
                    </p>
                  </>
                )}
              </div>
            </DetailField>
          )}

          {item.nextPlan && (
            <DetailField label="Kế hoạch tiếp theo" fullWidth>
              {item.nextPlan}
            </DetailField>
          )}

          <DetailField label="Ngày tạo">
            {new Date(item.createdAt).toLocaleString("vi-VN")}
          </DetailField>

          <DetailField label="Ngày cập nhật">
            {new Date(item.modifiedAt).toLocaleString("vi-VN")}
          </DetailField>
        </dl>
      </section>
    </SidePanel>
  );
};

export default WorklogDetailPanel;
