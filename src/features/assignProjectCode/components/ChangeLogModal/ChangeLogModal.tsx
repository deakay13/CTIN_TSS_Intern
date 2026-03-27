import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import styles from "./ChangeLogModal.module.scss";
import type { IChangeLogEntry } from "../../config/constants";
import { getInitials } from "@core/helper";
import { formatFullDateTime } from "../../utils/format";

export interface IChangeLogModalProps {
  isOpen: boolean;
  entries: IChangeLogEntry[];
  projectName: string;
  onClose: () => void;
}

const ChangeLogModal: React.FC<IChangeLogModalProps> = ({
  isOpen,
  entries,
  projectName,
  onClose,
}) => {
  if (!isOpen) return null;

  const sortedEntries = React.useMemo(() => {
    return [...entries].sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  }, [entries]);

  return (
    <div
      className={styles.overlay}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div className={styles.modal} role="dialog" aria-modal="true">
        <div className={styles.header}>
          <div className={styles.headerIcon}>
            <Icon iconName="History" />
          </div>
          <span className={styles.headerTitle}>
            Lịch sử thay đổi — {projectName}
          </span>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Đóng"
          >
            <Icon iconName="Cancel" />
          </button>
        </div>

        <div className={styles.body}>
          {sortedEntries.length === 0 ? (
            <div className={styles.emptyState}>
              <Icon
                iconName="History"
                style={{ fontSize: 32, marginBottom: 8, display: "block" }}
              />
              Chưa có thay đổi nào được ghi nhận.
            </div>
          ) : (
            <div className={styles.timeline}>
              {sortedEntries.map((entry, idx) => (
                <div key={idx} className={styles.entry}>
                  <div className={styles.entryHeader}>
                    <div className={styles.entryAvatar}>
                      {getInitials(entry.editorName)}
                    </div>
                    <div className={styles.entryEditor}>
                      <div className={styles.entryEditorName}>
                        {entry.editorName}
                      </div>
                      <div className={styles.entryEditorRole}>
                        {entry.editorRole}
                      </div>
                    </div>
                    <span className={styles.entryTime}>
                      {formatFullDateTime(entry.timestamp)}
                    </span>
                  </div>
                  <table className={styles.diffTable}>
                    <thead>
                      <tr>
                        <th>Trường</th>
                        <th>Giá trị cũ</th>
                        <th>Giá trị mới</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entry.changes.map((c, ci) => (
                        <tr key={ci}>
                          <td>{c.label}</td>
                          <td className={styles.oldValue}>
                            {c.oldValue || "—"}
                          </td>
                          <td className={styles.newValue}>
                            {c.newValue || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChangeLogModal;
