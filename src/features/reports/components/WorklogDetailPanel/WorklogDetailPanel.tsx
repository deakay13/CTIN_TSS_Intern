import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { SidePanel } from "@core/ui/SidePanel";
import { formatEffortDaysFromHours } from "@core/helper";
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
      footer={footerContent}
    >
      <section className={styles.section}>
        <dl className={styles.fieldList}>
          <DetailField label="Nhân viên">
            <strong>{item.employeeName}</strong>
          </DetailField>

          <DetailField label="Tuần báo cáo">
            Tuần {item.week} ({item.year})
          </DetailField>

          <DetailField label="Loại công việc">
            {ACTIVITY_TYPE_LABELS[item.activityType]}
          </DetailField>

          <DetailField label="Thời lượng (ngày)">
            <strong>{formatEffortDaysFromHours(item.effort)}</strong>
          </DetailField>

          {item.activityType === "Project" ? (
            <DetailField label="Dự án">
              {item.projectTitle}
            </DetailField>
          ) : (
            <DetailField label="Kế hoạch">
              {item.planTitle}
            </DetailField>
          )}

          <DetailField label="Giai đoạn">
            {item.phaseTitle}
          </DetailField>

          <DetailField label="Trạng thái">
            {item.statusTitle}
          </DetailField>

          {item.activityType === "Project" && (
            <DetailField label="Phạm vi">
              {item.scope || "—"}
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
