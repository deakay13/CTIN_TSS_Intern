import * as React from "react";
import { Icon } from "@fluentui/react";
import { SidePanel } from "@core/ui/SidePanel";
import type { IMergedProjectItem } from "../../models/IMergedProjectItem";
import type { IApprovalFlowResult } from "../../viewmodels/form/useApprovalFlow";
import { ApprovalFlowStepper } from "../ApprovalFlowStepper";
import { StatusBadge } from "../StatusBadge";
import { formatCurrency, budgetToWords } from "@core/helper";
import type { IChangeLogEntry } from "../../config/constants";
import styles from "./DetailPanel.module.scss";

interface IAttachmentInfo {
  name: string;
  url: string;
}

interface IDetailPanelProps {
  item: IMergedProjectItem;
  isOpen: boolean;
  onClose: () => void;
  canEdit: boolean;
  isApprover: boolean;
  onEdit: () => void;
  onApprove: () => void | Promise<void>;
  onReject: (reason: string) => void | Promise<void>;
  flowResult: IApprovalFlowResult | null;
  loadingApprovers: boolean;
  submitting?: boolean;
  attachments?: IAttachmentInfo[];
}

const DetailField: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div className={styles.field}>
    <dt className={styles.fieldLabel}>{label}</dt>
    <dd className={styles.fieldValue}>{children || "—"}</dd>
  </div>
);

export const DetailPanel: React.FC<IDetailPanelProps> = ({
  item,
  isOpen,
  onClose,
  canEdit,
  isApprover,
  onEdit,
  onApprove,
  onReject,
  flowResult,
  loadingApprovers,
  submitting,
  attachments,
}) => {
  const [showRejectInput, setShowRejectInput] = React.useState(false);
  const [rejectReason, setRejectReason] = React.useState("");

  // Reset reject state when panel closes or item changes
  React.useEffect(() => {
    if (!isOpen) {
      setShowRejectInput(false);
      setRejectReason("");
    }
  }, [isOpen]);

  const handleRejectConfirm = async () => {
    if (rejectReason.trim() && !submitting) {
      await onReject(rejectReason.trim());
    }
  };

  // Build budget display
  const budgetWords = item.budget ? budgetToWords(item.budget) : null;

  // Build footer buttons — always show Close button
  const footerContent = (
    <div className={styles.footerActions}>
      <button
        type="button"
        className={styles.btnGhost}
        onClick={onClose}
        disabled={submitting}
        aria-label="Đóng chi tiết đơn mã dự án"
      >
        <Icon iconName="Dismiss" className={styles.btnIcon} />
        Đóng
      </button>
      {canEdit && (
        <button
          type="button"
          className={styles.btnOutlinePrimary}
          onClick={onEdit}
          disabled={submitting}
          aria-label="Chỉnh sửa đơn mã dự án"
        >
          <Icon iconName={submitting ? "Spinner" : "Edit"} className={submitting ? styles.spinner : ""} />
          {submitting ? "Đang xử lý..." : "Chỉnh sửa"}
        </button>
      )}
      {isApprover && (
        <>
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={onApprove}
            disabled={submitting}
            aria-label="Phê duyệt đơn mã dự án"
          >
            <Icon iconName={submitting ? "Spinner" : "CheckMark"} className={submitting ? styles.spinner : styles.btnIcon} />
            {submitting ? "Đang xử lý..." : "Phê duyệt"}
          </button>
          <button
            type="button"
            className={styles.btnDanger}
            onClick={() => !submitting && setShowRejectInput(!showRejectInput)}
            disabled={submitting}
            aria-label="Từ chối đơn mã dự án"
          >
            <Icon iconName="Cancel" className={styles.btnIcon} />
            Từ chối
          </button>
        </>
      )}
    </div>
  );

  return (
    <SidePanel
      isOpen={isOpen}
      onClose={onClose}
      title="Chi tiết mã dự án"
      headerIcon="ProjectDocument"
      width="wide"
      footer={footerContent}
    >
      {/* Status Badge */}
      {flowResult && item.status !== "Draft" && (
        <section className={styles.section}>
          <div className={styles.statusRow}>
            <StatusBadge
              label={flowResult.statusLabel}
              variant={flowResult.statusVariant}
            />
          </div>
          <ApprovalFlowStepper
            steps={flowResult.steps}
            loadingApprovers={loadingApprovers}
          />
        </section>
      )}

      {/* Detail Fields */}
      <section className={styles.section}>
        <dl className={styles.fieldList}>
          <DetailField label="Loại hình KD">
            {item.typeOfBusiness}
          </DetailField>

          <DetailField label="BU">
            {item.bu}
          </DetailField>

          <DetailField label="Tên dự án">
            {item.projectName}
          </DetailField>

          <DetailField label="Mã dự án">
            <span className={styles.codeValue}>{item.code || "Chưa cấp"}</span>
          </DetailField>

          <DetailField label="Chủ đầu tư">
            {item.investor}
          </DetailField>

          <DetailField label="Mô tả">
            {item.description}
          </DetailField>

          <DetailField label="Ngân sách dự kiến">
            {item.budget ? (
              <div className={styles.budgetValue}>
                <span className={styles.budgetAmount}>
                  {formatCurrency(item.budget)}
                </span>
                {budgetWords && (
                  <span className={styles.budgetWords}>{budgetWords}</span>
                )}
              </div>
            ) : null}
          </DetailField>

          <DetailField label="Hình thức mua sắm">
            {item.procurementMethod}
          </DetailField>

          <DetailField label="Tên AM">
            {item.am?.displayName || item.am?.email}
          </DetailField>

          <DetailField label="Người tạo">
            {item.authorName || item.authorEmail}
          </DetailField>
        </dl>
      </section>

      {/* Attachments */}
      {attachments && attachments.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Tệp đính kèm</h3>
          <ul className={styles.attachmentList}>
            {attachments.map((att, idx) => (
              <li key={idx} className={styles.attachmentItem}>
                <Icon iconName="Attach" className={styles.attachIcon} />
                <a
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.attachLink}
                >
                  {att.name}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Inline Reject Input */}
      {showRejectInput && (
        <section className={styles.rejectSection}>
          <label htmlFor="detail-panel-reject-reason" className={styles.rejectLabel}>
            Lý do từ chối
          </label>
          <textarea
            id="detail-panel-reject-reason"
            className={styles.rejectTextarea}
            placeholder="Nhập lý do từ chối..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
          />
          <button
            type="button"
            className={styles.btnDangerFilled}
            onClick={handleRejectConfirm}
            disabled={!rejectReason.trim() || submitting}
          >
            {submitting ? "Đang xử lý..." : "Xác nhận từ chối"}
          </button>
        </section>
      )}
    </SidePanel>
  );
};

export default DetailPanel;
