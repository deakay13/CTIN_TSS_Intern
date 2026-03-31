import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Spinner } from "@fluentui/react/lib/Spinner";
import { formControlStyles } from "@core/ui";
import type { IApcProjectCandidate } from "../../models/IApcProject";
import styles from "./SyncConfirmDialog.module.scss";

// ── Props ─────────────────────────────────────────────────────────────────────

interface ISyncConfirmDialogProps {
  isOpen: boolean;
  candidates: IApcProjectCandidate[];
  isSearching: boolean;
  isConfirming: boolean;
  /** Label nút mở dialog: để phân biệt bật lần đầu hay chọn lại */
  mode: "follow" | "reselect";
  onConfirm: (selectedProjectId: string) => void;
  onDismiss: () => void;
}

// ── Component ─────────────────────────────────────────────────────────────────

const SyncConfirmDialog: React.FC<ISyncConfirmDialogProps> = ({
  isOpen,
  candidates,
  isSearching,
  isConfirming,
  mode,
  onConfirm,
  onDismiss,
}) => {
  const [selected, setSelected] = React.useState<string>("");

  // Auto-select nếu chỉ có 1 candidate
  React.useEffect(() => {
    if (candidates.length === 1) {
      setSelected(candidates[0].projectId);
    } else {
      setSelected("");
    }
  }, [candidates]);

  if (!isOpen) return null;

  const title = mode === "follow"
    ? "Bật theo dõi dự án APC"
    : "Chọn lại dự án APC theo dõi";

  return (
    <div className={styles.overlay} onClick={onDismiss}>
      <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className={styles.dialogHeader}>
          <div className={styles.dialogTitle}>
            <Icon iconName="Sync" className={styles.titleIcon} />
            <span>{title}</span>
          </div>
          <button className={styles.closeBtn} onClick={onDismiss} disabled={isConfirming}>
            <Icon iconName="Cancel" />
          </button>
        </div>

        {/* Body */}
        <div className={styles.dialogBody}>
          {isSearching ? (
            <div className={styles.loadingWrap}>
              <Spinner label="Đang tìm kiếm dự án APC..." />
            </div>
          ) : candidates.length === 0 ? (
            <div className={styles.emptyWrap}>
              <Icon iconName="SearchIssue" className={styles.emptyIcon} />
              <p className={styles.emptyTitle}>Không tìm thấy dự án APC phù hợp</p>
              <p className={styles.emptyDesc}>
                Hệ thống không tìm được dự án APC khớp với BU, AM và khách hàng của dự án này.
                Vui lòng liên hệ bộ phận APC để được hỗ trợ tạo dự án trên hệ thống.
              </p>
            </div>
          ) : (
            <div>
              <p className={styles.listLabel}>
                Tìm thấy {candidates.length} dự án APC phù hợp. Chọn dự án để theo dõi:
              </p>
              <div className={styles.candidateList}>
                {candidates.map((c) => (
                  <label
                    key={c.projectId}
                    className={`${styles.candidateRow} ${selected === c.projectId ? styles.candidateRowSelected : ""}`}
                  >
                    <input
                      type="radio"
                      name="apc-candidate"
                      value={c.projectId}
                      checked={selected === c.projectId}
                      onChange={() => setSelected(c.projectId)}
                      className={styles.radioInput}
                    />
                    <div className={styles.candidateInfo}>
                      <span className={styles.candidateTitle}>{c.title || c.projectId}</span>
                      <span className={styles.candidateMeta}>
                        ID: {c.projectId} · BU: {c.bu} · Năm: {c.year}
                      </span>
                    </div>
                    {selected === c.projectId && (
                      <Icon iconName="CheckMark" className={styles.checkIcon} />
                    )}
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={styles.dialogFooter}>
          <button
            type="button"
            className={formControlStyles.buttonGhost}
            onClick={onDismiss}
            disabled={isConfirming}
          >
            Huỷ
          </button>
          {candidates.length > 0 && (
            <button
              type="button"
              className={formControlStyles.buttonPrimary}
              onClick={() => selected && onConfirm(selected)}
              disabled={!selected || isConfirming}
            >
              {isConfirming ? (
                <>
                  <Spinner size={1} />
                  <span style={{ marginLeft: 6 }}>Đang lưu...</span>
                </>
              ) : (
                <>
                  <Icon iconName="Save" style={{ marginRight: 6 }} />
                  Xác nhận theo dõi
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default SyncConfirmDialog;
